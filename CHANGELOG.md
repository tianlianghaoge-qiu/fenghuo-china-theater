# Changelog

All notable changes to this project are documented here.

## [0.1.4] - 2026-12-13

### Fixed

- Selected faction/ally/commander rows no longer translate, so their rectangular
  frames stay exactly aligned with the list container.
- Menu option entrance uses opacity instead of horizontal offset to avoid
  transient border misalignment.
- Selection remains animated via background, inset border and emblem pulse.

## [0.1.3] - 2026-12-13

### Added

- Animated main-menu faction/ally/commander selection with local subtree swaps.
- One-shot screen transition for menu → battle and battle → menu.
- Modal exit animation and local sound-toggle refresh.
- Project animation standard and reusable DeepSeek prompts.

### Fixed

- Faction selection no longer re-renders the whole menu, removing the flash.
- Menu helper panels no longer replay the full menu entrance animation.
- Toggling sound inside Settings no longer recreates the modal.

## [0.1.2] - 2026-12-13

### Added

- New battle-log entries slide/fade in with staggered timing.
- Log tail auto-scrolls smoothly when new steps arrive.

### Fixed

- Log collapse/expand no longer triggers a full battlefield render.
- Ready-unit glow keeps its animation phase across unavoidable board rerenders.
- Moved the log animation styles into `src/web/css/china.css` after the source-tree migration.

## [0.1.1] - 2026-12-13

### Fixed

- Selecting a hand card no longer rebuilds the board, removing the field-card flicker.
- Selection now updates hand state, valid deploy slots, target highlights and the action prompt in place.
- Card hover/selection radial motion remains smooth while board DOM is preserved.

## [0.1.0] - 2026-12-13

### Added

- China theater mode with 3 main nations, 6 ally pools, commanders and terrain.
- 48 original procedural card illustrations.
- Real card foley audio (CC0) and per-card dealing sounds.
- 60 FPS card motion, fan hand layout, radial hover/select animation.
- Text-only turn transition that preserves the battlefield.
- Scalable card pack registry, card/deck separation and 39-card deck recipes.
- Windows WinForms + WebView2 desktop shell and portable package.
- Node test suite covering west and China rules, AI and card packs.

### Changed

- Battle UI now uses a collapsible/resizable battle log and no fixed right rail.
- Player-visible interface text is Chinese only.
- Card information appears only in a floating hover panel.
- Card faces and HUD elements enlarged for readability.
