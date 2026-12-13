# Agent Instructions

## Read first

- `docs/ANIMATION_STANDARD.md` — hard rules for transitions and motion.
- `docs/DEEPSEEK_PROMPTS.md` — reusable prompts for UI/animation work.
- `docs/UI_ARCHITECTURE.md` — module boundaries.

## Non-negotiables

1. No abrupt player-visible transitions.
2. Never use a full `render()` for local state such as selection, hover, filter,
   expansion, sound toggle, or log growth.
3. New content needs an entrance; removed content needs an exit.
4. Animate only `transform` and `opacity` for continuous motion.
5. Respect `html.reduce-motion`.
6. Run `npm test` and verify the change in the Windows desktop shell.
7. Keep player-visible text Chinese-only.

## UI change workflow

1. Identify the smallest DOM subtree that must change.
2. State updates first, then patch that subtree.
3. Set the animation start state before the first paint.
4. Add entrance/exit and interruption handling.
5. Verify DOM identity of unchanged screens (no full rebuilds).
6. Verify rapid repeated interactions.
