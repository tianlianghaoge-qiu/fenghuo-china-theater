# Contributing

## Before you start

- Read `docs/UI_ARCHITECTURE.md` and `docs/CARD_PACKS.md`.
- Player-visible UI text must be **Chinese only**.
- Do not add KARDS official art, audio, card text, or other proprietary assets.
- Keep game rules in `src/web/js/china/engine.js` / `src/web/js/west/engine.js`;
  do not put rule logic in the UI.

## Development

```bash
# Node 20+
npm test

# local web preview
python -m http.server 8000 --directory src/web
# http://127.0.0.1:8000/china.html
```

Windows desktop build:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File src\desktop\build.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\package-portable.ps1
```

## Pull requests

- Keep changes focused; one feature or fix per PR.
- Add or update tests for engine/data changes.
- Run `npm test`.
- For UI changes, include a screenshot in the PR.
- Do not commit generated files: `dist/`, `src/desktop/game/`, executables or
  runtime DLL copies (see `.gitignore`).

## Card packs

Add packs under `src/web/js/china/cards/`, register the filename in
`manifest.js`, and follow `src/web/js/china/cards/README.md`.

## Commit style

Use short imperative subjects, for example:

```text
fix: remove reveal flash when a card is deployed
feat: add radial fan-card hover animation
docs: document card pack architecture
```
