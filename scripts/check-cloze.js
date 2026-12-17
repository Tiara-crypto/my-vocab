#!/usr/bin/env node
/**
 * Validates that every vocabulary item in index.html (and optional Google Sheets
 * CSVs or live fetch) has a usable English example sentence that passes buildCloze().
 */
const fs = require('fs');
const path = require('path');

const REPO_DIR = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(REPO_DIR, 'index.html');
const PATCH_PATH = path.join(REPO_DIR, 'examples-patch.js');
const NV_PACK_PATH = path.join(REPO_DIR, 'nv-polysemy-pack.js');

function loadRuntime() {
  const html = fs.readFileSync(INDEX_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)];
  const mainScript = scriptMatches.map(m => m[1]).find(s => s.includes('const BASE_VOCAB'));
  if (!mainScript) throw new Error('Could not locate main inline <script> in index.html');

  const baseLine = mainScript.split('\n').find(l => l.trim().startsWith('const BASE_VOCAB'));
  if (!baseLine) throw new Error('Could not locate BASE_VOCAB in index.html');
  const BASE_VOCAB = JSON.parse(baseLine.trim().replace(/^const BASE_VOCAB = /, '').replace(/;\s*$/, ''));

  const sheetMatch = mainScript.match(/const SHEET_ID\s*=\s*'([^']+)'/);
  const SHEET_ID = sheetMatch ? sheetMatch[1] : '';

  const parseCsvMatch = mainScript.match(/function parseCSV\([\s\S]*?\n    \}\n/);
  const catMergeMatch = mainScript.match(/const CAT_MERGE_MAP[\s\S]*?function normalizeCategory\([\s\S]*?\n    \}\n/);
  const autoGuessMatch = mainScript.match(/function autoGuessCat\([\s\S]*?\n    \}\n/);
  const clozeStart = mainScript.indexOf('function escapeRegex(');
  const clozeEnd = mainScript.indexOf('function applyCloudState(');
  if (!parseCsvMatch || !catMergeMatch || !autoGuessMatch || clozeStart === -1 || clozeEnd === -1) {
    throw new Error('Could not extract helper functions from index.html');
  }
  const clozeCode = mainScript.slice(clozeStart, clozeEnd);

  const escapeHtml = (s) => String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const fn = new Function(
    'escapeHtml',
    `${parseCsvMatch[0]}\n${catMergeMatch[0]}\n${autoGuessMatch[0]}\n${clozeCode}\nreturn { parseCSV, normalizeCategory, autoGuessCat, buildCloze, getClozeCached, clozeCache };`
  );
  const helpers = fn(escapeHtml);

  let EX_PATCH = {};
  if (fs.existsSync(PATCH_PATH)) {
    const sandboxWin = {};
    const patchCode = fs.readFileSync(PATCH_PATH, 'utf8');
    new Function('window', patchCode)(sandboxWin);
    if (sandboxWin.EX_PATCH && typeof sandboxWin.EX_PATCH === 'object') {
      EX_PATCH = sandboxWin.EX_PATCH;
    }
  }

  let NV_POLYSEMY_PACK = [];
  if (fs.existsSync(NV_PACK_PATH)) {
    const sandboxWin = {};
    const nvCode = fs.readFileSync(NV_PACK_PATH, 'utf8');
    new Function('window', nvCode)(sandboxWin);
    if (Array.isArray(sandboxWin.NV_POLYSEMY_PACK)) {
      NV_POLYSEMY_PACK = sandboxWin.NV_POLYSEMY_PACK;
    }
  }

  return { BASE_VOCAB, SHEET_ID, EX_PATCH, NV_POLYSEMY_PACK, ...helpers };
}

function normalizeVocabItem(v, normalizeCategory) {
  const origCat = v.cat;
  const rawTags = Array.isArray(v.tags) ? [...v.tags] : [];
  let cat = normalizeCategory(origCat);
  const normTags = [];
  for (const t of rawTags) {
    const nt = normalizeCategory(t);
    if (nt && !normTags.includes(nt)) normTags.push(nt);
  }
  if (origCat === '🆕 最新新增' && (normTags.includes('🎯 歷次小考專區') || rawTags.some(t => /12\/12|12\/5/.test(String(t))))) {
    cat = '🎯 歷次小考專區';
  }
  return { ...v, cat, tags: normTags };
}

function mergeRows(BASE_VOCAB, NV_POLYSEMY_PACK, coreTabRows, dynTabsRows, EX_PATCH, helpers) {
  const { autoGuessCat, normalizeCategory, buildCloze } = helpers;
  const map = new Map();
  const merged = BASE_VOCAB.map(v => {
    const c = normalizeVocabItem(v, normalizeCategory);
    map.set(c.word.trim().toLowerCase(), c);
    return c;
  });

  if (Array.isArray(NV_POLYSEMY_PACK)) {
    for (const nv of NV_POLYSEMY_PACK) {
      const key = (nv.word || '').trim().toLowerCase();
      if (!key || map.has(key)) continue;
      const c = normalizeVocabItem(nv, normalizeCategory);
      map.set(key, c);
      merged.push(c);
    }
  }

  const extras = [];
  const tagMap = {};

  for (const t of coreTabRows) {
    for (let i = 1; i < t.rows.length; i++) {
      const r = t.rows[i];
      const w = (r[0] || '').trim();
      if (!w) continue;
      const pos = t.name === '常考片語補充' ? 'phr.' : (r[1] || '').trim();
      const zh = (r[2] || '').trim();
      const ex = (r[3] || '').trim();
      const note = (r[4] || '').trim();
      const pg = (r[5] || '').trim() || '雲端';
      const cat = autoGuessCat(w, t.defaultCat);
      extras.push({
        id: `${t.prefix}${w.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        word: w, pos, zh, ex, note, pages: pg, cat, tags: []
      });
    }
  }

  for (const dt of dynTabsRows) {
    const normLabel = normalizeCategory(dt.label);
    for (let i = 1; i < dt.rows.length; i++) {
      const r = dt.rows[i];
      const w = (r[0] || '').trim();
      if (!w) continue;
      const key = w.toLowerCase();
      if (!tagMap[key]) tagMap[key] = [];
      if (!tagMap[key].includes(normLabel)) tagMap[key].push(normLabel);
      extras.push({
        id: `cd_${key.replace(/[^a-z0-9]+/g, '_')}`,
        word: w,
        pos: (r[1] || 'n.').trim(),
        zh: (r[2] || '').trim(),
        ex: (r[3] || '').trim(),
        note: (r[4] || '').trim(),
        pages: (r[5] || dt.name).trim(),
        cat: normLabel,
        tags: [normLabel]
      });
    }
  }

  for (const ex of extras) {
    const key = (ex.word || '').trim().toLowerCase();
    if (!key) continue;
    if (map.has(key)) {
      const existing = map.get(key);
      if (ex.pos && ex.pos !== existing.pos) existing.pos = ex.pos;
      if (ex.zh && ex.zh !== existing.zh) {
        if (ex.zh.includes('【一字多義】') || !(existing.zh || '').includes('【一字多義】')) existing.zh = ex.zh;
      }
      if (ex.ex && ex.ex !== existing.ex) {
        if (!existing.ex || ex.ex.length >= existing.ex.length) existing.ex = ex.ex;
      }
      if (ex.note && ex.note !== existing.note) {
        const exPoly = ex.note.includes('【多義考點】') || ex.note.includes('【大考陷阱】');
        const curPoly = (existing.note || '').includes('【多義考點】') || (existing.note || '').includes('【大考陷阱】');
        if (exPoly || !curPoly || ex.note.length >= (existing.note || '').length) existing.note = ex.note;
      }
    } else {
      const clone = normalizeVocabItem(ex, normalizeCategory);
      map.set(key, clone);
      merged.push(clone);
    }
  }

  for (const [wordKey, tagList] of Object.entries(tagMap)) {
    const target = map.get(wordKey);
    if (target && Array.isArray(tagList)) {
      for (const t of tagList) {
        const nt = normalizeCategory(t);
        if (nt && !target.tags.includes(nt)) target.tags.push(nt);
      }
    }
  }

  for (const item of merged) {
    if (buildCloze(item)) continue;
    const key = (item.word || '').trim().toLowerCase();
    const patched = EX_PATCH[key];
    if (patched && buildCloze({ ...item, ex: patched })) {
      item.ex = patched;
    }
  }

  return merged;
}

async function fetchSheetCSV(sheetId, tabName, parseCSV) {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching sheet tab "${tabName}"`);
  const text = await resp.text();
  if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
    throw new Error(`Sheet tab "${tabName}" returned HTML instead of CSV`);
  }
  return parseCSV(text);
}

function findDynCsvFile(dir, tabName) {
  const expected = path.join(dir, `dyn_${tabName.replace(/[\/ ]/g, '_')}.csv`);
  if (fs.existsSync(expected)) return expected;
  const files = fs.readdirSync(dir).filter(f => f.startsWith('dyn_') && f.endsWith('.csv'));
  const norm = tabName.replace(/[\/ _]/g, '');
  const found = files.find(f => f.slice(4, -4).replace(/[\/ _]/g, '') === norm);
  return found ? path.join(dir, found) : null;
}

function hasAdjacentDoubleBlank(cloze) {
  return /<span class="cloze-blank">&nbsp;<\/span>\s*<span class="cloze-blank">&nbsp;<\/span>/.test(cloze.maskedHtml);
}

function verifyPatchChunk(jsonFile, chunkFile, buildCloze) {
  const patchObj = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  const chunk = JSON.parse(fs.readFileSync(chunkFile, 'utf8'));
  const errors = [];
  for (const item of chunk) {
    const key = (item.word || '').trim().toLowerCase();
    const ex = patchObj[key];
    if (typeof ex !== 'string' || !ex.trim()) {
      errors.push(`${item.word}: missing or empty sentence for key "${key}"`);
      continue;
    }
    const clean = ex.trim();
    if (clean.length < 25 || clean.length > 160) {
      errors.push(`${item.word}: length ${clean.length} outside [25, 160] -> "${clean}"`);
      continue;
    }
    if (!/[.!?]["']?$/.test(clean)) {
      errors.push(`${item.word}: sentence does not end with .!? -> "${clean}"`);
      continue;
    }
    if (/^\.\.\.|^=/.test(clean) || /[\u4e00-\u9fff]/.test(clean)) {
      errors.push(`${item.word}: invalid fragment or CJK chars -> "${clean}"`);
      continue;
    }
    const res = buildCloze({ ...item, ex: clean });
    if (!res) {
      errors.push(`${item.word}: buildCloze() failed -> "${clean}"`);
      continue;
    }
    if (hasAdjacentDoubleBlank(res)) {
      errors.push(`${item.word}: adjacent double blanks in maskedHtml -> ${res.maskedHtml}`);
    }
  }
  if (errors.length) {
    console.error(`Patch verification FAILED (${errors.length}/${chunk.length} errors):`);
    for (const e of errors.slice(0, 50)) console.error('  -', e);
    if (errors.length > 50) console.error(`  ... and ${errors.length - 50} more`);
    process.exit(1);
  }
  console.log(`Patch verification PASSED: ${chunk.length}/${chunk.length} valid cloze sentences in ${path.basename(jsonFile)}.`);
}

async function main() {
  const args = process.argv.slice(2);
  let csvDir = null;
  let fetchSheet = false;
  let emitMissing = null;
  let auditPhrases = false;
  let allowMissing = false;
  let verifyPair = null;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--csv-dir') csvDir = args[++i];
    else if (a === '--fetch-sheet') fetchSheet = true;
    else if (a === '--emit-missing') emitMissing = args[++i];
    else if (a === '--audit-phrases') auditPhrases = true;
    else if (a === '--allow-missing') allowMissing = true;
    else if (a === '--verify-patch') verifyPair = [args[++i], args[++i]];
  }

  const rt = loadRuntime();

  if (verifyPair) {
    verifyPatchChunk(verifyPair[0], verifyPair[1], rt.buildCloze);
    return;
  }

  let items;
  if (csvDir) {
    const coreDefs = [
      { name: '單字清單', defaultCat: '📘 高頻核心單字', prefix: 'cw_', file: 'sheet_單字清單.csv' },
      { name: '片語清單', defaultCat: '⭐ 片語與慣用語', prefix: 'cp_', file: 'sheet_片語清單.csv' },
      { name: '常考片語補充', defaultCat: '⭐ 片語與慣用語', prefix: 'ce_', file: 'sheet_常考片語補充.csv' },
    ];
    const coreTabRows = coreDefs.map(d => ({
      ...d,
      rows: rt.parseCSV(fs.readFileSync(path.join(csvDir, d.file), 'utf8'))
    }));
    const regRows = rt.parseCSV(fs.readFileSync(path.join(csvDir, 'sheet_專區目錄.csv'), 'utf8'));
    const dynTabsRows = [];
    for (let i = 1; i < regRows.length; i++) {
      const tabName = (regRows[i][0] || '').trim();
      const label = (regRows[i][1] || tabName).trim();
      if (!tabName) continue;
      const dynFile = findDynCsvFile(csvDir, tabName);
      if (!dynFile) throw new Error(`Missing CSV in ${csvDir} for dynamic tab "${tabName}"`);
      dynTabsRows.push({ name: tabName, label, rows: rt.parseCSV(fs.readFileSync(dynFile, 'utf8')) });
    }
    items = mergeRows(rt.BASE_VOCAB, rt.NV_POLYSEMY_PACK, coreTabRows, dynTabsRows, rt.EX_PATCH, rt);
  } else if (fetchSheet) {
    const coreDefs = [
      { name: '單字清單', defaultCat: '📘 高頻核心單字', prefix: 'cw_' },
      { name: '片語清單', defaultCat: '⭐ 片語與慣用語', prefix: 'cp_' },
      { name: '常考片語補充', defaultCat: '⭐ 片語與慣用語', prefix: 'ce_' },
    ];
    const coreTabRows = [];
    for (const d of coreDefs) {
      coreTabRows.push({ ...d, rows: await fetchSheetCSV(rt.SHEET_ID, d.name, rt.parseCSV) });
    }
    const regRows = await fetchSheetCSV(rt.SHEET_ID, '專區目錄', rt.parseCSV);
    const dynTabsRows = [];
    for (let i = 1; i < regRows.length; i++) {
      const tabName = (regRows[i][0] || '').trim();
      const label = (regRows[i][1] || tabName).trim();
      if (!tabName) continue;
      dynTabsRows.push({ name: tabName, label, rows: await fetchSheetCSV(rt.SHEET_ID, tabName, rt.parseCSV) });
    }
    items = mergeRows(rt.BASE_VOCAB, rt.NV_POLYSEMY_PACK, coreTabRows, dynTabsRows, rt.EX_PATCH, rt);
  } else {
    items = mergeRows(rt.BASE_VOCAB, rt.NV_POLYSEMY_PACK, [], [], rt.EX_PATCH, rt);
  }

  const stats = {};
  const missing = [];
  const doubleBlanks = [];
  const phraseAudits = [];

  for (const item of items) {
    const cat = item.cat || '(未分類)';
    if (!stats[cat]) stats[cat] = { total: 0, ok: 0, missing: 0 };
    stats[cat].total++;
    const res = rt.buildCloze(item);
    if (res) {
      stats[cat].ok++;
      if (hasAdjacentDoubleBlank(res)) {
        doubleBlanks.push({ word: item.word, maskedHtml: res.maskedHtml });
      }
      if (/[\s/()]|\.\.\./.test(item.word)) {
        phraseAudits.push({
          word: item.word,
          matched: res.matched,
          preview: res.maskedHtml.replace(/<span class="cloze-blank">&nbsp;<\/span>/g, '___')
        });
      }
    } else {
      stats[cat].missing++;
      missing.push(item);
    }
  }

  console.log(`Checked ${items.length} items: ${items.length - missing.length} cloze-ready, ${missing.length} missing.`);
  for (const [cat, s] of Object.entries(stats)) {
    console.log(`  ${cat}: ${s.ok}/${s.total} ok (missing=${s.missing})`);
  }

  if (auditPhrases) {
    console.log(`\nPhrase/multi-word audit: ${phraseAudits.length} matched, ${doubleBlanks.length} adjacent-double-blanks.`);
    if (doubleBlanks.length) {
      console.error('DOUBLE BLANKS DETECTED:', doubleBlanks);
    }
    const interesting = phraseAudits.filter(p => /sb\.?|sth\.?|\/|\.\.\.|\(|\bA\b|\bB\b|\bN\b|\bV\b|be |…/i.test(p.word) || p.matched.includes('…'));
    for (const p of interesting) {
      console.log(`  ${p.word} => [${p.matched}] | ${p.preview}`);
    }
  }

  if (emitMissing) {
    fs.writeFileSync(
      emitMissing,
      JSON.stringify(missing.map(m => ({ word: m.word, pos: m.pos, zh: m.zh, ex: m.ex || '', cat: m.cat })))
    );
    console.log(`Wrote ${missing.length} missing items to ${emitMissing}`);
  }

  if (doubleBlanks.length > 0 || (missing.length > 0 && !allowMissing)) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
