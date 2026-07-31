# Colour Guesser💫

A browser game that trains your eye for RGB. The game names a colour in text — `rgb(142, 63, 201)` — and shows a grid of swatches. Exactly one is that colour. The rest are deliberate near misses. Pick the right one before you run out of lives.

No build step, no dependencies, no network. Three files and a browser.

```
┌─────────────────────────────────────────┐
│            Colour Guesser               │
│   Find the swatch that matches the value│
├───────┬───────┬───────┬───────┬─────────┤
│ SCORE │ LEVEL │STREAK │ BEST  │  LIVES  │
│  138  │   3   │   5   │  402  │   ♥♥♥   │
├───────┴───────┴───────┴───────┴─────────┤
│                TARGET                   │
│           rgb(142, 63, 201)             │
├─────────────────────────────────────────┤
│  ┌───────┐ ┌───────┐ ┌───────┐          │
│  │       │ │   ✓   │ │       │          │
│  └───────┘ └───────┘ └───────┘          │
│  ┌───────┐ ┌───────┐ ┌───────┐          │
│  │       │ │       │ │       │          │
│  └───────┘ └───────┘ └───────┘          │
│                                         │
│         Correct! +40 points             │
└─────────────────────────────────────────┘
```

## Play▶️

Open [index.html](index.html) in any modern browser. That's it.

```sh
# Windows
start index.html

# macOS
open index.html

# or serve it, if you prefer a real origin
npx serve .
```

Opening straight from `file://` works fine. Some browsers restrict `localStorage` on `file://` origins; if yours does, the best score simply won't persist between sessions — the game handles it and carries on.🟣

## Rules🪅

- Read the target `rgb()` value, click the swatch that matches it **exactly**.
- Correct: you score, your streak grows, and the next round loads after a brief flash.
- Wrong: you lose a life, your streak resets to zero, and the real answer is revealed with a ✓ so you can see what you missed.
- Three lives. At zero, the game-over card shows your final score and level, with a **Play again** button.
- Every 4 correct answers promotes you one level, up to level 10.

Swatches are real buttons, so <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> to move and <kbd>Space</kbd> / <kbd>Enter</kbd> to pick works without a mouse.

### Scoring

```
points = 10 × level + 2 × streak      (streak counted after this answer, capped at 10)
```

A first correct answer on level 1 is worth 12. A level-10 answer on a 10-round streak is worth 120. Your best score is saved to `localStorage` under the key `colour-guesser-best` and updates live as you beat it.

## Difficulty

Two dials tighten together as you level up: **more swatches** to scan, and a **smaller colour gap** between the decoys and the answer. Level 1 asks you to spot an obvious odd-one-out among four; level 10 asks you to find one shade among twenty that differ by as little as 3/255 on a single channel.

| Level | Swatches | Grid | Decoy distance per channel | Reached at |
|------:|---------:|:-----|:---------------------------|-----------:|
| 1  | 4  | 2×2 | 45–80 | start |
| 2  | 6  | 3×2 | 34–64 | 4 correct |
| 3  | 6  | 3×2 | 26–50 | 8 |
| 4  | 9  | 3×3 | 20–40 | 12 |
| 5  | 9  | 3×3 | 15–30 | 16 |
| 6  | 12 | 4×3 | 11–24 | 20 |
| 7  | 12 | 4×3 | 8–18  | 24 |
| 8  | 16 | 4×4 | 6–14  | 28 |
| 9  | 16 | 4×4 | 4–10  | 32 |
| 10 | 20 | 5×4 | 3–7   | 36 |

Level 10 is the ceiling and repeats indefinitely.

## How it works

### Building a round

`buildRound()` picks a random target, then generates decoys until the grid is full, keeping a `Set` of colour keys so no two swatches are ever identical. Grid columns are derived as `ceil(sqrt(n))` and passed to CSS as a `--cols` custom property, which keeps the layout square-ish at every size without hard-coded breakpoints per level.

### Making a decoy that's close but never a duplicate

Each decoy forces one randomly chosen channel to move by **at least** the level's `minDelta`, then lets the other two channels drift by any amount up to `maxDelta`. The forced channel is what guarantees a decoy is always visibly distinguishable from the target under scrutiny — without it, a decoy could land within a rounding error of the answer and the round would be unfair rather than hard.

Two subtleties worth knowing if you tune this:

- **Offsets fold, they don't clamp.** An offset that would push a channel past 0 or 255 is applied in the opposite direction instead. Clamping would flatten many different offsets onto the same boundary value, piling decoys on top of each other exactly where the target is most extreme.
- **Targets are padded off the extremes** by `min(maxDelta + 5, 30)`, so decoys have room to move both ways. The cap matters: padding by the full spread at low levels (80 on level 1) would confine every early target to a narrow mid-grey band and drain the colour variety out of the game.

### Input locking

A `state.locked` flag plus disabling every button on click means the reveal animation can't be interrupted by a second click, and you can't bank two answers for one round.

## Verification

The round-construction logic is pure — no DOM — so it can be exercised directly. I ran 3,000 rounds per level (30,000 total) under Node and asserted:

- the grid always fills to the level's swatch count,
- no duplicate swatches within a grid,
- exactly one exact match per round,
- every channel a valid integer in 0–255,
- every decoy at least `minDelta` from the target on some channel.

All passed. At each level the closest decoy observed equals that level's `minDelta` exactly, so the bound is tight rather than loosely satisfied.

That harness was an ad-hoc script and isn't checked in. Worth adding as a real test file if this grows.

## Files

| File | What's in it |
|:-----|:-------------|
| [index.html](index.html) | Markup: stats bar, target readout, swatch grid container, game-over dialog. |
| [style.css](style.css) | Dark theme, responsive grid driven by `--cols`, correct/wrong animations. |
| [script.js](script.js) | Level table, colour generation, round construction, game loop, persistence. |

## Tuning

All the knobs sit at the top of [script.js](script.js):

| Constant | Default | Effect |
|:---------|:--------|:-------|
| `LEVELS` | 10 entries | Swatch count and decoy spread per level. Add entries to extend the ramp. |
| `ROUNDS_PER_LEVEL` | `4` | Correct answers needed per promotion. |
| `START_LIVES` | `3` | Wrong answers allowed. |
| `REVEAL_MS` | `850` | How long the answer stays lit before the next round (a wrong answer gets `+400`). |
| `BEST_KEY` | `colour-guesser-best` | `localStorage` key for the high score. |

Making the game harder is mostly a matter of shrinking `minDelta`/`maxDelta`; making it longer means adding `LEVELS` rows. Nothing else needs to change — the grid layout, level cap, and progression all read off the table.

## Accessibility

- Swatches are `<button>` elements: keyboard-operable and focusable by default, with a visible `:focus-visible` ring.
- The result message is a `role="status"` live region, so outcomes are announced.
- All animation is disabled under `prefers-reduced-motion: reduce`.
- Swatches are labelled `Colour option 1…N` rather than by their RGB value. Exposing the value would hand the answer to anyone reading the accessibility tree. To be clear, this doesn't make the game screen-reader-playable — distinguishing shades is irreducibly visual — it just avoids a trivial spoiler.

## Browser support

Needs a current evergreen browser: Chrome/Edge 88+, Firefox 89+, Safari 15+. The modern bits are `replaceChildren`, CSS `aspect-ratio`, custom properties, `:focus-visible`, and optional catch binding. `backdrop-filter` on the game-over overlay degrades to a plain dim without it.

## Ideas worth adding

- A per-round countdown, so difficulty scales in time pressure as well as colour distance.
- Hex mode (`#8e3fc9`) and HSL mode, toggleable.
- Reverse mode: show a swatch, pick its value from a list.
- Colour-distance scoring — partial credit for a near miss instead of a flat life lost.
- Persist a round history to show which hues you consistently misjudge.

## License

No license file yet. Add one before publishing.
