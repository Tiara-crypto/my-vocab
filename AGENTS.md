# Repository Guidelines for `my-vocab`

## Mandatory Vocabulary & Cloze Rules
1. **Every word or phrase must have a cloze-compatible example sentence.**
   - Whenever adding words to `BASE_VOCAB`, `examples-patch.js`, or syncing/backfilling from Google Sheets, ensure every entry has a complete, natural English sentence in `ex` (accurate to its `pos` and `zh`) that passes `buildCloze(item)`.
   - Never leave `ex` empty or use short non-sentence fragments (`<= 17` chars, `= ...`, bare collocations) that fail `buildCloze`.
2. **Validate before every commit:**
   - Run both offline and live sheet checks and verify **0 missing** and **0 double blanks** before committing:
     ```bash
     node scripts/check-cloze.js
     node scripts/check-cloze.js --fetch-sheet --audit-phrases
     ```
3. **File editing discipline:**
   - Never rewrite `index.html` wholesale; keep the single-line `const BASE_VOCAB = [...]` intact and make targeted edits only.
   - Store static example-sentence backfills (for Google Sheet words or `BASE_VOCAB` overrides without touching `BASE_VOCAB`) in `examples-patch.js` (`window.EX_PATCH`, lowercase trimmed word keys).
4. **Service Worker cache busting:**
   - Whenever modifying `index.html`, `examples-patch.js`, `nv-polysemy-pack.js`, or `ai-notes-pack.js`, bump `CACHE_NAME` in `sw.js`.
