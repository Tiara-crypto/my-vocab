# Progress Sync (Antigravity ↔ Gemini)

> **Shared Progress Doc (Google Docs):** [專案進度同步 (Antigravity ↔ Gemini)](https://docs.google.com/document/d/1Ug5XzYiesX9QNOZdJ-Tu_pOX1SNjqEMTAW__HASKt1c/edit)  
> **Task Tracker (Google Sheets):** [專案任務追蹤表 (Antigravity ↔ Gemini)](https://docs.google.com/spreadsheets/d/1Oi76T9gByzHrx6ySD_jzkb2lMhscseAXjMHsTffZth0/edit)

## Current Status
- **Latest commit:** Plan B online US MP3 pronunciation (`<audio playsinline>`, Oxford US + Youdao US + `my-vocab-audio-v1` cache) with `speechSynthesis` fallback (`sw.js` v20)
- **Recent milestones:**
  - `2026-12-19` Upgrade `speakWord()` (`index.html`) to Plan B: tested public sources (Free Dict MP3 returned 403/404; Oxford US `ssl.gstatic.com` & Youdao US `dict.youdao.com` returned HTTP 200 `audio/mpeg` without `Access-Control-Allow-Origin`), so implemented shared `<audio playsinline preload="none">` with `AUDIO_SESSION_MODE = 'transient'`, `AUDIO_CACHE_NAME = 'my-vocab-audio-v1'` (cap `300`), `AUDIO_FETCH_TIMEOUT_MS = 2800`, `requestId`/`AbortController` cancellation, card-switch stop, query normalization, and silent `speechSynthesis` fallback (sentences go direct to TTS); preserve `my-vocab-audio-v1` in `sw.js` `activate` and bump shell cache to v20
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
