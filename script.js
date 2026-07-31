'use strict';

/* ---------------------------------------------------------------
 * Colour Guesser
 * A target RGB value is shown as text. One swatch matches it
 * exactly; the rest are near misses. Difficulty ramps by adding
 * swatches and shrinking the distance between the decoys and
 * the target.
 * --------------------------------------------------------------- */

/** Level table. Later entries = more swatches, tighter colour spread. */
const LEVELS = [
  { swatches: 4,  minDelta: 45, maxDelta: 80 },
  { swatches: 6,  minDelta: 34, maxDelta: 64 },
  { swatches: 6,  minDelta: 26, maxDelta: 50 },
  { swatches: 9,  minDelta: 20, maxDelta: 40 },
  { swatches: 9,  minDelta: 15, maxDelta: 30 },
  { swatches: 12, minDelta: 11, maxDelta: 24 },
  { swatches: 12, minDelta: 8,  maxDelta: 18 },
  { swatches: 16, minDelta: 6,  maxDelta: 14 },
  { swatches: 16, minDelta: 4,  maxDelta: 10 },
  { swatches: 20, minDelta: 3,  maxDelta: 7 },
];

const ROUNDS_PER_LEVEL = 4;
const START_LIVES = 3;
const REVEAL_MS = 850;
const BEST_KEY = 'colour-guesser-best';

const el = {
  score: document.getElementById('score'),
  level: document.getElementById('level'),
  streak: document.getElementById('streak'),
  best: document.getElementById('best'),
  lives: document.getElementById('lives'),
  target: document.getElementById('target'),
  grid: document.getElementById('grid'),
  message: document.getElementById('message'),
  overlay: document.getElementById('overlay'),
  finalScore: document.getElementById('final-score'),
  finalLevel: document.getElementById('final-level'),
  restart: document.getElementById('restart'),
};

const state = {
  score: 0,
  streak: 0,
  best: loadBest(),
  lives: START_LIVES,
  solved: 0,
  target: null,
  locked: false,
};

/* --- Colour helpers ------------------------------------------- */

const randInt = (max) => Math.floor(Math.random() * (max + 1));
const clamp = (n) => Math.max(0, Math.min(255, n));
const key = (rgb) => rgb.join(',');
const css = (rgb) => `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;

/**
 * Keep the target off the extremes so decoys have some headroom in both
 * directions, but cap the padding — a wide pad at low levels would drag
 * every target toward mid-grey and kill the colour variety.
 */
function randomTarget(maxDelta) {
  const pad = Math.min(maxDelta + 5, 30);
  return [0, 0, 0].map(() => pad + randInt(255 - pad * 2));
}

/** Offset a channel, folding back inward instead of clamping flat. */
function nudge(value, offset) {
  let out = value + offset;
  if (out > 255 || out < 0) out = value - offset;
  return clamp(out);
}

function randomOffset(minDelta, maxDelta) {
  const magnitude = minDelta + randInt(maxDelta - minDelta);
  return Math.random() < 0.5 ? -magnitude : magnitude;
}

/**
 * Build one decoy: at least one channel moves by minDelta or more so
 * it is never a visual duplicate of the target, while the remaining
 * channels drift by an arbitrary amount within the level's spread.
 */
function makeDecoy(target, minDelta, maxDelta) {
  const forced = randInt(2);
  return target.map((channel, i) => {
    if (i === forced) return nudge(channel, randomOffset(minDelta, maxDelta));
    const drift = randInt(maxDelta);
    return nudge(channel, Math.random() < 0.5 ? -drift : drift);
  });
}

/* --- Round construction --------------------------------------- */

function levelConfig(level) {
  return LEVELS[Math.min(level, LEVELS.length) - 1];
}

function currentLevel() {
  return Math.min(
    Math.floor(state.solved / ROUNDS_PER_LEVEL) + 1,
    LEVELS.length
  );
}

function buildRound(config) {
  const target = randomTarget(config.maxDelta);
  const seen = new Set([key(target)]);
  const swatches = [target];

  // Cap the attempts: at very tight spreads the pool of distinct
  // decoys is small, so give up on uniqueness rather than spin.
  let attempts = 0;
  while (swatches.length < config.swatches && attempts < 500) {
    attempts++;
    const decoy = makeDecoy(target, config.minDelta, config.maxDelta);
    const id = key(decoy);
    if (seen.has(id)) continue;
    seen.add(id);
    swatches.push(decoy);
  }

  return { target, swatches: shuffle(swatches) };
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randInt(i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/* --- Rendering ------------------------------------------------ */

function render() {
  const level = currentLevel();
  const config = levelConfig(level);
  const round = buildRound(config);

  state.target = round.target;
  state.locked = false;

  el.target.textContent = css(round.target);
  el.grid.style.setProperty('--cols', Math.ceil(Math.sqrt(round.swatches.length)));
  el.grid.replaceChildren(
    ...round.swatches.map((rgb, i) => createSwatch(rgb, i))
  );

  updateStats(level);
}

function createSwatch(rgb, index) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'swatch';
  button.style.background = css(rgb);
  // Deliberately not exposing the value here — it would give the
  // answer away to anyone reading the accessibility tree.
  button.setAttribute('aria-label', `Colour option ${index + 1}`);
  button.dataset.rgb = key(rgb);
  button.addEventListener('click', () => guess(button, rgb));
  return button;
}

function updateStats(level = currentLevel()) {
  el.score.textContent = state.score;
  el.level.textContent = level;
  el.streak.textContent = state.streak;
  el.best.textContent = state.best;
  el.lives.textContent = '♥'.repeat(state.lives) || '—';
}

function setMessage(text, tone) {
  el.message.textContent = text;
  el.message.className = tone ? `message message--${tone}` : 'message';
}

/* --- Game loop ------------------------------------------------ */

function guess(button, rgb) {
  if (state.locked) return;
  state.locked = true;

  const correct = key(rgb) === key(state.target);
  const buttons = [...el.grid.querySelectorAll('.swatch')];
  buttons.forEach((b) => { b.disabled = true; });

  if (correct) {
    button.classList.add('swatch--correct', 'swatch--reveal');
    // Score the round that was just played, before the counters move on
    // to the next level.
    const points = 10 * currentLevel() + Math.min(state.streak + 1, 10) * 2;
    state.streak++;
    state.solved++;
    state.score += points;
    if (state.score > state.best) {
      state.best = state.score;
      saveBest(state.best);
    }
    setMessage(`Correct! +${points} points`, 'good');
    updateStats();
    setTimeout(render, REVEAL_MS);
    return;
  }

  button.classList.add('swatch--wrong');
  const answer = buttons.find((b) => b.dataset.rgb === key(state.target));
  if (answer) answer.classList.add('swatch--correct', 'swatch--reveal');

  state.streak = 0;
  state.lives--;
  setMessage(`Not quite — that was ${css(rgb)}.`, 'bad');
  updateStats();

  if (state.lives <= 0) {
    setTimeout(gameOver, REVEAL_MS);
  } else {
    setTimeout(render, REVEAL_MS + 400);
  }
}

function gameOver() {
  el.finalScore.textContent = state.score;
  el.finalLevel.textContent = currentLevel();
  el.overlay.hidden = false;
  el.restart.focus();
}

function startGame() {
  state.score = 0;
  state.streak = 0;
  state.lives = START_LIVES;
  state.solved = 0;
  el.overlay.hidden = true;
  setMessage('Pick the matching colour.');
  render();
}

/* --- Persistence ---------------------------------------------- */

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    /* storage blocked — best score just won't persist */
  }
}

/* --- Boot ----------------------------------------------------- */

el.restart.addEventListener('click', startGame);
startGame();
