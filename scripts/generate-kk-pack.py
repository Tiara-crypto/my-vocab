#!/usr/bin/env python3
"""
Generate kk-pack.js (window.KK_PACK) for my-vocab using open-dict-data/ipa-dict (en_US).

Usage:
  python3 scripts/generate-kk-pack.py [--dict /tmp/en_US.txt] [--keys /tmp/all_vocab_keys.json] [--out kk-pack.js]

If --keys is omitted, keys are extracted from index.html (BASE_VOCAB),
nv-polysemy-pack.js, ai-notes-pack.js, and (optionally) Google Sheets CSV.
"""

import argparse
import csv
import io
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request

DICT_URL = "https://raw.githubusercontent.com/open-dict-data/ipa-dict/master/data/en_US.txt"
SHEET_ID = "1cLVoptUMDxUN-j-rhHKIu8ccdQct3NDsXvx5frR58aE"

# Manual KK overrides / backfill for words or exam patterns not cleanly covered by ipa-dict.
# Values must NOT include surrounding [ ].
MANUAL_KK = {
    "be intended to vr": "bi ɪnˈtɛndɪd tu vi ɑr",
    "can't help v-ing / can't (help) but vr": "kænt hɛlp vi ɪŋ / kænt (hɛlp) bʌt vi ɑr",
    "go out of one's way to vr": "ɡo aʊt əv wʌnz we tu vi ɑr",
    "happen to vr": "ˈhæpən tu vi ɑr",
    "prize / prise": "praɪz",
    "détente": "deˈtɑnt",
    "dilettante": "ˌdɪləˈtɑnt",
    "abnegate": "ˈæbnəˌɡet",
    "abstemious": "æbˈstimiəs",
    "identically": "aɪˈdɛntɪkli",
    "proficiently": "prəˈfɪʃəntli",
    "sentimentally": "ˌsɛntəˈmɛntəli",
    "perceptibly": "pɚˈsɛptəbli",
    "phrasal": "ˈfrezəl",
    "mindfulness": "ˈmaɪndfəlnəs",
    "formless": "ˈfɔrmləs",
    "regionalism": "ˈridʒənəlˌɪzəm",
    "infrasound": "ˈɪnfrəˌsaʊnd",
    "omnivore": "ˈɑmnəˌvɔr",
    "stickman": "ˈstɪkmæn",
    "pimply": "ˈpɪmpli",
    "peckish": "ˈpɛkɪʃ",
    "dystopian": "dɪsˈtopiən",
    "onomatopoeia": "ˌɑnəmætəˈpiə",
    "sycophant": "ˈsɪkəfənt",
    "kaleidoscopic": "kəˌlaɪdəˈskɑpɪk",
    "kleptomania": "ˌklɛptəˈmeniə",
    "copacetic": "ˌkopəˈsɛtɪk",
    "defenestrate": "diˈfɛnəˌstret",
    "coruscate": "ˈkɔrəˌsket",
    "coruscating": "ˈkɔrəˌsketɪŋ",
    "mellifluous": "məˈlɪfluəs",
    "verbose": "vɝˈbos",
}

SPELLING_ALIASES = {
    "offence": "offense",
    "worshipper": "worshiper",
    "détente": "detente",
}

# Curated textbook KK choices for high-frequency heteronyms (max 2 readings).
HETERONYM_OVERRIDES = {
    "record": "ˈrɛkɚd / rɪˈkɔrd",
    "present": "ˈprɛzənt / prɪˈzɛnt",
    "object": "ˈɑbdʒɛkt / əbˈdʒɛkt",
    "produce": "ˈprodus / prəˈdus",
    "desert": "ˈdɛzɚt / dɪˈzɝt",
    "minute": "ˈmɪnɪt / maɪˈnut",
    "wound": "waʊnd / wund",
}

# Common single-letter / placeholder / weak-form function tokens used in English exam phrases
TOKEN_KK = {
    "a": "ə",
    "an": "ən",
    "the": "ðə",
    "of": "əv",
    "to": "tu",
    "for": "fɔr",
    "and": "ænd",
    "or": "ɔr",
    "in": "ɪn",
    "on": "ɑn",
    "at": "æt",
    "as": "æz",
    "from": "frəm",
    "i": "aɪ",
    "sb": "ˈsʌmbɑdi",
    "sb.": "ˈsʌmbɑdi",
    "sth": "ˈsʌmθɪŋ",
    "sth.": "ˈsʌmθɪŋ",
    "v": "vi",
    "vr": "vi ɑr",
    "n": "ɛn",
    "adj": "ˈædʒɪktɪv",
    "adv": "ˈædvɝb",
    "b": "bi",
    "c": "si",
    "oneself": "wʌnˈsɛlf",
}

VOWEL_CHARS = set("ieɪɛæɑɔoʊuʌəɝɚ")


def count_syllables(kk: str) -> int:
    """Count vowel nuclei (treating diphthongs aɪ, aʊ, ɔɪ as single nuclei)."""
    s = kk.replace("aɪ", "V").replace("aʊ", "V").replace("ɔɪ", "V")
    return sum(1 for ch in s if ch in VOWEL_CHARS or ch == "V")


def ipa_to_kk(ipa_raw: str) -> str:
    """Convert a single open-dict-data/ipa-dict en_US IPA string (without slashes) to Taiwan KK."""
    s = ipa_raw.strip().strip("/")
    # Normalize unicode characters
    s = s.replace("\u0279", "r")   # ɹ -> r
    s = s.replace("\u026b", "l")   # ɫ (dark L) -> l
    s = s.replace("g", "\u0261")   # g -> ɡ (U+0261)
    s = s.replace("\u025c\u02de", "\u025d")  # ɜ˞ -> ɝ
    s = s.replace("\u025c\u0259", "\u025d")  # ɜə -> ɝ
    s = s.replace("\u025cr", "\u025d")       # ɜr -> ɝ
    s = s.replace("\u025c", "\u025d")        # ɜ -> ɝ
    s = s.replace("\u0259r", "\u025a")       # ər -> ɚ
    s = s.replace("'", "\u02c8")
    s = s.replace("\u02cc", "\u02cc")
    s = s.replace("\u02c8", "\u02c8")
    s = s.replace("ː", "")
    s = s.replace(".", "")

    # Diphthongs that collapse in KK
    s = s.replace("eɪ", "e")
    s = s.replace("oʊ", "o")
    s = s.replace("oː", "o")
    s = s.replace("eː", "e")

    # Distinguish stressed vs unstressed ɝ/ɚ and ʌ/ə within each syllable.
    # In open-dict-data/ipa-dict en_US, stress marks ˈ and ˌ appear at syllable onsets.
    out = []
    i = 0
    in_stressed = False
    has_seen_vowel_in_syl = False

    # First check if string has ANY stress mark at all
    while i < len(s):
        ch = s[i]
        # Diphthong lookahead (do not confuse aɪ/aʊ/ɔɪ with standalone vowels)
        two = s[i:i + 2]
        if ch in ("ˈ", "ˌ"):
            in_stressed = True
            has_seen_vowel_in_syl = False
            out.append(ch)
            i += 1
            continue
        if two in ("aɪ", "aʊ", "ɔɪ"):
            out.append(two)
            has_seen_vowel_in_syl = True
            in_stressed = False
            i += 2
            continue
        if ch == "ɝ":
            out.append("ɝ" if in_stressed else "ɚ")
            has_seen_vowel_in_syl = True
            in_stressed = False
            i += 1
            continue
        if ch == "ɚ":
            out.append("ɝ" if in_stressed else "ɚ")
            has_seen_vowel_in_syl = True
            in_stressed = False
            i += 1
            continue
        if ch == "ə":
            out.append("ʌ" if in_stressed else "ə")
            has_seen_vowel_in_syl = True
            in_stressed = False
            i += 1
            continue
        if ch in VOWEL_CHARS:
            out.append(ch)
            has_seen_vowel_in_syl = True
            in_stressed = False
            i += 1
            continue
        # Consonants: if we are currently in a stressed syllable before its vowel,
        # keep in_stressed=True (handles onset consonant clusters like ˈstɝ -> ˈstɝ, ˈmʌðɚ).
        # After a vowel has been seen, consonants belong to coda or next unstressed onset.
        if has_seen_vowel_in_syl:
            in_stressed = False
        out.append(ch)
        i += 1

    kk = "".join(out)
    # Remove any stray length marks or spaces
    kk = kk.replace("ː", "").replace(" ", "")
    # Standard Taiwan KK: omit ˈ on monosyllabic words (when no secondary stress ˌ)
    if "ˌ" not in kk and count_syllables(kk) == 1:
        kk = kk.replace("ˈ", "")
    # Normalize any residual ASCII 'g'
    kk = kk.replace("g", "ɡ")
    return kk


def select_variants(raw_variants: list[str]) -> str:
    """Convert raw IPA variants to up to 2 distinct KK readings separated by ' / '."""
    kks = []
    for rv in raw_variants:
        k = ipa_to_kk(rv)
        if k and k not in kks:
            kks.append(k)
    if not kks:
        return ""
    if len(kks) == 1:
        return kks[0]

    # Prefer variants with distinct stress positions (e.g., noun vs verb heteronyms)
    first = kks[0]
    first_stress = first.find("ˈ")
    chosen = [first]

    def stress_differs(cand: str) -> bool:
        return (cand.find("ˈ") >= 0) != (first_stress >= 0) or abs(cand.find("ˈ") - first_stress) >= 2

    # First look for a stress-shifted variant; if multiple, prefer non-schwa reduction (ɪ over ə)
    stress_shifted = [c for c in kks[1:] if stress_differs(c)]
    if stress_shifted:
        # Prefer rɪˈ... over rəˈ...
        stress_shifted.sort(key=lambda x: (1 if "ə" in x[:3] else 0))
        chosen.append(stress_shifted[0])
    else:
        chosen.append(kks[1])

    return " / ".join(chosen[:2])


def load_ipa_dict(path: str) -> dict[str, list[str]]:
    if not os.path.exists(path):
        print(f"Downloading {DICT_URL} -> {path} ...")
        urllib.request.urlretrieve(DICT_URL, path)
    d: dict[str, list[str]] = {}
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or "\t" not in line:
                continue
            word, ipa_part = line.split("\t", 1)
            key = word.strip().lower()
            variants = [v.strip() for v in ipa_part.split(",") if v.strip()]
            if variants:
                d[key] = variants
    return d


def lookup_single_token(tok: str, ipa_dict: dict[str, list[str]], primary_only: bool = True) -> str | None:
    """Look up a single word/token (lowercase). Returns KK string or None."""
    clean = tok.strip().lower()
    if not clean:
        return None
    if clean in MANUAL_KK:
        v = MANUAL_KK[clean]
        return v.split(" / ")[0] if primary_only else v
    if clean in TOKEN_KK:
        return TOKEN_KK[clean]
    if clean in HETERONYM_OVERRIDES:
        v = HETERONYM_OVERRIDES[clean]
        return v.split(" / ")[0] if primary_only else v
    if clean in ipa_dict:
        v = select_variants(ipa_dict[clean])
        return v.split(" / ")[0] if primary_only else v
    # Try stripping trailing apostrophe/punctuation
    stripped = clean.strip(".,;:!?\"'()[]")
    if stripped and stripped != clean:
        return lookup_single_token(stripped, ipa_dict, primary_only=primary_only)
    # Try hyphenated split
    if "-" in clean:
        parts = [p for p in clean.split("-") if p]
        sub = []
        for p in parts:
            pk = lookup_single_token(p, ipa_dict, primary_only=True)
            if not pk:
                return None
            sub.append(pk)
        return " ".join(sub)
    # Try simple plural / -s / -ed / -ing fallback only if base is in dict? No, avoid bad guesses; return None.
    # Try possessive 's
    if clean.endswith("'s") and clean[:-2] in ipa_dict:
        base = ipa_to_kk(ipa_dict[clean[:-2]][0])
        return base + "z"
    return None


def move_stress_to_onset(kk: str) -> str:
    """Move misplaced stress markers (right before a vowel) back to syllable onset."""
    # Simple maximal-onset heuristic for single-word KK strings produced by espeak-ng
    # E.g. kˈɔrəsket -> ˈkɔrəsket, sˈɪkəfənt -> ˈsɪkəfənt, dɪfˈɛn -> dɪˈfɛn
    valid_onsets = {
        "str", "spr", "spl", "skr", "skw", "θr", "ʃr",
        "bl", "br", "cl", "cr", "dr", "fl", "fr", "ɡl", "ɡr", "kl", "kr",
        "pl", "pr", "sk", "sl", "sm", "sn", "sp", "st", "sw", "tr", "tw",
        "θw", "kw", "dʒ", "tʃ", "dw", "hw", "fj", "vj", "mj", "nj", "kj", "hj",
    }
    def is_cons(ch):
        return ch not in VOWEL_CHARS and ch not in ("ˈ", "ˌ", " ", "/", "-", "(", ")", ".")
    s = list(kk)
    idx = 0
    while idx < len(s):
        if s[idx] in ("ˈ", "ˌ") and idx > 0 and is_cons(s[idx - 1]):
            # Collect contiguous consonants immediately before stress mark
            j = idx - 1
            while j >= 0 and is_cons(s[j]):
                j -= 1
            cluster = "".join(s[j + 1:idx])
            # Take longest valid onset suffix
            move = 1
            if len(cluster) >= 3 and cluster[-3:] in valid_onsets:
                move = 3
            elif len(cluster) >= 2 and cluster[-2:] in valid_onsets:
                move = 2
            elif len(cluster) >= 2 and cluster[-2:] in ("tʃ", "dʒ"):
                move = 2
            # Do not pull the ONLY preceding consonant if it starts the word: move it all
            if j == -1:
                move = len(cluster) if cluster in valid_onsets or len(cluster) == 1 else min(move, len(cluster))
            mark = s[idx]
            del s[idx]
            insert_at = idx - move
            s.insert(insert_at, mark)
            idx = insert_at + 1
        idx += 1
    return "".join(s)


def espeak_word_to_kk(word: str) -> str | None:
    """Fallback US IPA generation via espeak-ng for rare literary/GRE words not in ipa-dict."""
    try:
        raw = subprocess.check_output(
            ["espeak-ng", "-q", "--ipa=1", "-v", "en-us", word],
            text=True, timeout=5
        ).strip()
    except Exception:
        return None
    if not raw or " " in raw:
        return None
    s = raw.replace("_", "")
    # Map espeak-ng symbols to standard IPA/KK
    s = s.replace("ɜː", "ɝ").replace("ɚ", "ɚ").replace("ɐ", "ə").replace("ᵻ", "ɪ")
    s = s.replace("ɾ", "t").replace("ʔ", "").replace("ː", "")
    s = s.replace("ɹ", "r").replace("ɫ", "l").replace("g", "ɡ")
    s = s.replace("eɪ", "e").replace("oʊ", "o")
    s = s.replace("ɑ", "ɑ").replace("ɔ", "ɔ").replace("i", "i").replace("u", "u")
    s = s.replace("ˈ", "ˈ").replace("ˌ", "ˌ")
    # Convert stressed ə -> ʌ, stressed ɚ -> ɝ
    s = ipa_to_kk(s)
    s = move_stress_to_onset(s)
    if "ˌ" not in s and count_syllables(s) == 1:
        s = s.replace("ˈ", "")
    return s if s else None


def uk_ipa_to_kk(ipa_raw: str) -> str:
    """Convert open-dict-data/ipa-dict en_UK IPA string to approximate US KK (with onset stress)."""
    s = ipa_raw.strip().strip("/")
    s = s.replace("əʊ", "o").replace("eɪ", "e")
    s = s.replace("ɒ", "ɑ").replace("ɜː", "ɝ").replace("ɜ", "ɝ")
    s = s.replace("ɪə", "ɪr").replace("ɛə", "ɛr").replace("eə", "ɛr").replace("ʊə", "ʊr")
    s = s.replace("ɑː", "ɑ").replace("ɔː", "ɔ").replace("iː", "i").replace("uː", "u")
    s = s.replace("ɹ", "r").replace("ɫ", "l").replace("g", "ɡ")
    # Distinguish stressed/unstressed using ipa_to_kk
    return ipa_to_kk(s)


def lookup_entry(
    entry: str,
    ipa_dict: dict[str, list[str]],
    uk_dict: dict[str, list[str]] | None = None,
    use_espeak: bool = True,
) -> tuple[str | None, str]:
    """
    Look up a vocab entry (word or phrase).
    Returns (kk_string_or_None, status) where status is 'direct' | 'manual' | 'composed' | 'fallback' | 'miss'.
    """
    key = entry.strip().lower()
    if not key:
        return None, "miss"
    if key in MANUAL_KK:
        return MANUAL_KK[key], "manual"
    if key in HETERONYM_OVERRIDES:
        return HETERONYM_OVERRIDES[key], "direct"
    if key in ipa_dict:
        return select_variants(ipa_dict[key]), "direct"
    if key in SPELLING_ALIASES and SPELLING_ALIASES[key] in ipa_dict:
        return select_variants(ipa_dict[SPELLING_ALIASES[key]]), "direct"

    # Phrase / hyphenated / punctuation-containing entry: tokenize and compose
    norm = key.replace("…", "...").replace("\u2019", "'").replace("\u2018", "'")
    raw_tokens = re.findall(r"\.\.\.|[a-z0-9]+(?:'[a-z0-9]+)*(?:-[a-z0-9]+)*|[()/]", norm)
    if not raw_tokens:
        return None, "miss"

    # Single word fallback chain: en_UK -> espeak-ng
    if len(raw_tokens) == 1 and raw_tokens[0].isalpha():
        tok = raw_tokens[0]
        if uk_dict and tok in uk_dict:
            return uk_ipa_to_kk(uk_dict[tok][0]), "fallback"
        if use_espeak:
            ek = espeak_word_to_kk(tok)
            if ek:
                return ek, "fallback"
        return None, "miss"

    out_parts = []
    saw_word = False
    for idx, tok in enumerate(raw_tokens):
        if tok in ("...", "(", ")", "/"):
            out_parts.append(tok)
            continue
        saw_word = True
        tk = lookup_single_token(tok, ipa_dict, primary_only=True)
        if not tk and tok in SPELLING_ALIASES and SPELLING_ALIASES[tok] in ipa_dict:
            tk = ipa_to_kk(ipa_dict[SPELLING_ALIASES[tok]][0])
        if not tk and uk_dict and tok in uk_dict:
            tk = uk_ipa_to_kk(uk_dict[tok][0])
        if not tk and use_espeak and tok.isalpha():
            tk = espeak_word_to_kk(tok)
        if not tk:
            return None, "miss"
        # Phrase letters: "a" in "attribute a to b" should be /e/, otherwise "a" as article /ə/
        if tok == "a" and len(raw_tokens) > 1 and idx + 1 < len(raw_tokens) and raw_tokens[idx + 1] == "to":
            tk = "e"
        out_parts.append(tk)

    if not saw_word:
        return None, "miss"

    joined = " ".join(out_parts)
    joined = re.sub(r"\(\s+", "(", joined)
    joined = re.sub(r"\s+\)", ")", joined)
    joined = re.sub(r"\s+/\s+", " / ", joined)
    return joined, "composed"


def load_all_keys(keys_path: str | None) -> list[str]:
    if keys_path and os.path.exists(keys_path):
        with open(keys_path, "r", encoding="utf-8") as f:
            return json.load(f)

    # Extract via node without printing pack contents
    node_code = r"""
const fs = require("fs");
const vm = require("vm");
const html = fs.readFileSync("index.html", "utf8");
const m = html.match(/const BASE_VOCAB = (\[.*?\]);\s*\n/);
const base = JSON.parse(m[1]).map(x => (x.word || "").trim().toLowerCase()).filter(Boolean);
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync("nv-polysemy-pack.js", "utf8"), ctx);
const nv = (ctx.window.NV_POLYSEMY_PACK || []).map(x => (x.word || "").trim().toLowerCase()).filter(Boolean);
vm.runInNewContext(fs.readFileSync("ai-notes-pack.js", "utf8"), ctx);
const ai = Object.keys(ctx.window.AI_NOTES || {}).map(k => k.trim().toLowerCase()).filter(Boolean);
process.stdout.write(JSON.stringify([...new Set([...base, ...nv, ...ai])]));
"""
    raw = subprocess.check_output(["node", "-e", node_code], text=True)
    all_keys = set(json.loads(raw))

    # Optionally pull live Google Sheets keys (read-only)
    def fetch_tab(tab):
        url = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/gviz/tq?tqx=out:csv&sheet={urllib.parse.quote(tab)}"
        try:
            with urllib.request.urlopen(url, timeout=10) as r:
                txt = r.read().decode("utf-8", errors="replace")
                if txt.lstrip().startswith("<"):
                    return []
                return list(csv.reader(io.StringIO(txt)))
        except Exception:
            return []

    tabs = ["單字清單", "片語清單", "常考片語補充"]
    reg = fetch_tab("專區目錄")
    if len(reg) > 1:
        for row in reg[1:]:
            if row and row[0].strip() and row[0].strip() not in tabs:
                tabs.append(row[0].strip())
    for t in tabs:
        for row in fetch_tab(t)[1:]:
            if row and row[0].strip():
                all_keys.add(row[0].strip().lower())

    return sorted(all_keys)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dict", default="/tmp/en_US.txt")
    parser.add_argument("--uk-dict", default="/tmp/en_UK.txt")
    parser.add_argument("--keys", default="/tmp/all_vocab_keys.json")
    parser.add_argument("--out", default="kk-pack.js")
    args = parser.parse_args()

    ipa_dict = load_ipa_dict(args.dict)
    uk_dict = load_ipa_dict(args.uk_dict) if os.path.exists(args.uk_dict) else {}
    keys = load_all_keys(args.keys if os.path.exists(args.keys) else None)

    result = {}
    stats = {"total": len(keys), "direct": 0, "composed": 0, "manual": 0, "fallback": 0, "miss": 0}
    misses = []

    for k in keys:
        kk, status = lookup_entry(k, ipa_dict, uk_dict=uk_dict, use_espeak=True)
        if kk:
            result[k] = kk
            stats[status] += 1
        else:
            stats["miss"] += 1
            misses.append(k)

    # Write compact JS file
    header = (
        "// Auto-generated by scripts/generate-kk-pack.py using open-dict-data/ipa-dict (en_US).\n"
        "// Keys: normalized lowercase trimmed word/phrase. Values: pure Unicode KK (no brackets).\n"
        "window.KK_PACK = "
    )
    body = json.dumps(result, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    with open(args.out, "w", encoding="utf-8") as f:
        f.write(header + body + ";\n")

    print(f"DICT SOURCE: open-dict-data/ipa-dict en_US ({len(ipa_dict)} entries) + en_UK fallback ({len(uk_dict)}) + espeak-ng US fallback")
    print(f"TOTAL: {stats['total']}")
    print(f"DIRECT HIT (en_US): {stats['direct']}")
    print(f"COMPOSED (phrase/hyphen): {stats['composed']}")
    print(f"FALLBACK (en_UK / espeak-ng): {stats['fallback']}")
    print(f"MANUAL BACKFILL: {stats['manual']}")
    print(f"MISS: {stats['miss']}")
    if misses:
        print("MISSING KEYS:", json.dumps(misses, ensure_ascii=False))
    print(f"OUTPUT: {args.out} ({os.path.getsize(args.out)} bytes)")


if __name__ == "__main__":
    main()
