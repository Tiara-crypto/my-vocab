# Progress Sync (Antigravity ↔ Gemini)

> **Shared Progress Doc (Google Docs):** [專案進度同步 (Antigravity ↔ Gemini)](https://docs.google.com/document/d/1Ug5XzYiesX9QNOZdJ-Tu_pOX1SNjqEMTAW__HASKt1c/edit)  
> **Task Tracker (Google Sheets):** [專案任務追蹤表 (Antigravity ↔ Gemini)](https://docs.google.com/spreadsheets/d/1Oi76T9gByzHrx6ySD_jzkb2lMhscseAXjMHsTffZth0/edit)

## Current Status
- **Latest commit:** Add `12/25 小考專區` (82 words) & `隨手補充區` (5 words) to Google Sheets + `專區目錄` (`🎯 12/25 小考專區`, `📌 隨手補充區`), add 83 offline KK entries (68 new + 15 legacy backfill, 3,245/3,245 = 100% live coverage), add 75 new AI notes (12 reused, 2,798 total), add 86 curated cloze distractor sets (1 reused, 148 total), wire `CAT_MERGE_MAP` + `ripple` slot guard in `index.html`, and bump `sw.js` to `my-vocab-shell-v23`
- **Recent milestones:**
  - `2026-12-24` Add `12/25 小考專區` (82 words, 7 columns incl. `KK音標`) and `隨手補充區` (5 words, 7 columns) to Google Sheets + `專區目錄` (`🎯 12/25 小考專區`, `📌 隨手補充區`); add 83 offline KK entries to `kk-pack.js` (68 new + 15 legacy `單字清單` backfill, 3,245/3,245 = 100% live coverage, 0 brackets); append 75 new AI study notes to `ai-notes-pack.js` (12 reused, 2,798 total); append 86 curated cloze distractor sets to `cloze-distractors-pack.js` (1 reused, 148 total, 87/87 verified with `ripple` slot guard); normalize `12/25 小考專區` / `隨手補充區` in `CAT_MERGE_MAP`; bump `sw.js` to `my-vocab-shell-v23`
  - `2026-12-21` Add `114學測單字` (62 words, 7 columns incl. `KK音標`) to Google Sheets + `專區目錄` (`📘 114學測單字`); add 54 new AI notes to `ai-notes-pack.js` (8 reused, 2,723 total); add 46 new KK entries to `kk-pack.js` (3,162 total); create `cloze-distractors-pack.js` (62 sets / 186 GSAT distractors) wired into `index.html` with slot guards for `trimming`, `grace`, and `operate`; normalize raw `114學測單字` in `CAT_MERGE_MAP`; precache `cloze-distractors-pack.js` and bump `sw.js` to `my-vocab-shell-v22`
  - `2026-12-19` Revert v19 (`8dd40ca`) & v20 (`bb78c4b`) audio changes in `index.html` and `sw.js` back to `c39c23b` pure `window.speechSynthesis` behavior (removed `<audio>` playback, Oxford/Youdao US URLs, `requestId`/`AbortController`, `AUDIO_SESSION_MODE`/`navigator.audioSession`, `my-vocab-audio-v1` caching & `activate` exemption, and card-switch `stopActiveAudio()`); bump `sw.js` to `my-vocab-shell-v21`
  - `2026-12-19` (`bb78c4b`) Upgrade `speakWord()` (`index.html`) to Plan B: tested public sources (Free Dict MP3 returned 403/404; Oxford US `ssl.gstatic.com` & Youdao US `dict.youdao.com` returned HTTP 200 `audio/mpeg` without `Access-Control-Allow-Origin`), so implemented shared `<audio playsinline preload="none">` with `AUDIO_SESSION_MODE = 'transient'`, `AUDIO_CACHE_NAME = 'my-vocab-audio-v1'` (cap `300`), `AUDIO_FETCH_TIMEOUT_MS = 2800`, `requestId`/`AbortController` cancellation, card-switch stop, query normalization, and silent `speechSynthesis` fallback (sentences go direct to TTS); preserve `my-vocab-audio-v1` in `sw.js` `activate` and bump shell cache to v20
  - `2026-12-19` (`8dd40ca`) Add `AUDIO_SESSION_MODE = 'transient'` wrapper around `window.speechSynthesis` in `index.html` (`setAudioSessionType` / `releaseAudioSession`, stale-utterance guard, `onend`/`onerror`/timeout reset to `'auto'`); precache unchanged, bump `sw.js` to v19
  - `2026-12-19` (`c39c23b`) Add `kk-pack.js` (`window.KK_PACK`, 3,116/3,116 entries, 0 miss, 89.8 KB) generated via `scripts/generate-kk-pack.py` from `open-dict-data/ipa-dict` (`en_US`) + `en_UK` & `espeak-ng` US fallbacks + 33 manual entries; render `[KK]` in flashcards (anti-spoiler for `zh2en`/`cloze`), word list, and quiz feedback only; support future optional `KK音標`/`音標` Google Sheets column; precache `kk-pack.js` and bump `sw.js` to v18
  - `2026-12-19` (`b773fd6`) Upgrade flashcard mobile touch swipe logic (`index.html`): 12px deadzone, 1.8x axis-ratio intent lock (`'swipe'`/`'scroll'`), min distance `max(75px, 22% width)`, max vertical drift `45px`, `touch-action: pan-y`, 250ms scroll cooldown, 20px edge guard, interactive/h-scroll exclusion, `touchcancel` reset, click suppression after drag/swipe; bump `sw.js` to v17
  - `2026-12-18` Add `12/19 小考專區` (81 words) to Google Sheets + `專區目錄`, add 74 new AI notes (7 reused, 2669 total), support `【熟詞僻義】` in polysemy filter/merge, backfill 2 legacy cloze items (`grazing`, `shrink back`), bump `sw.js` to v16
  - `2026-12-17` Convert cards/list category selector to collapsible flex-wrap panel (`sw.js` v15)
  - `ced27cd` Add one-tap AI recommended study notes for all 2595 words
  - `b95c0ce` Upgrade cloze quiz distractors with grammar, phrase-slot, and casing matching
  - `30c2109` Add 130 sneaky GSAT N/V polysemy trap words and consolidate overlapping categories
  - `d4c99d7` Add Plan B memory system: spaced repetition, boomerang re-tests, 10-card sprints, phrase family comparisons, and streamlined mobile layout

## Next Steps / Notes
- Keep `PROGRESS.md` updated alongside the shared Google Doc & Sheet when switching between Antigravity and Gemini.
- Before committing code changes, remember to run:
  - `node scripts/check-cloze.js`
  - `node scripts/check-cloze.js --fetch-sheet --audit-phrases`
