/**
 * Abusive-language filter for text people type on Carping (chat messages, profile and vehicle fields).
 * Source: multilingual_profanity_moderation_starter.md (English, Hindi, Tamil, Malayalam).
 *
 * Matching works on whole words, so innocent words that merely contain a flagged one ("class", "Scunthorpe",
 * "assistant") pass. It also catches the usual dodges: capitals, l33t digits/symbols (sh!t, b1tch), stars
 * (f*ck), stretched letters (fuuuck), letters split by spaces or dots (f u c k, b.e.h.e.n.c.h.o.d) and invisible
 * Unicode characters.
 *
 * NOT BLOCKED on purpose (Roman spelling only; the native-script forms still are): words in the source list
 * that are also everyday words or names, and the ones it marks context-dependent. Blocking them would stop
 * ordinary messages: pool (swimming pool), sunni (religious group), kutti (child), chetta (elder brother),
 * mandi (market), patti (grandmother), trash, poda, pagal, horny, pimp.
 * Have native speakers review this list before relying on it; add words to the arrays below.
 */

import { ApiError } from '../utils/errors.js';

// Whole words / phrases, written plainly (variants such as stretched letters are handled by the matcher).
const LATIN = [
  // English: strong profanity / vulgarity
  'fuck', 'fucking', 'fucked', 'fucker', 'motherfucker', 'shit', 'bullshit', 'piss off', 'asshole', 'arsehole', 'bastard',
  'bitch', 'son of a bitch', 'dick', 'dickhead', 'prick', 'cunt', 'twat', 'wanker', 'shithead', 'dumbass', 'jackass',
  'douchebag', 'crap',
  // English: sexual or degrading insults
  'slut', 'whore', 'skank', 'hoe', 'pervert',
  // English: common insults
  'idiot', 'moron', 'stupid', 'dumb', 'loser', 'freak', 'creep', 'scumbag', 'shut up',
  // Hindi (Roman spellings)
  'madarchod', 'maadarchod', 'madharchod', 'behenchod', 'bhenchod', 'bhosdike', 'bhosadike', 'chutiya', 'chutia', 'gaandu',
  'gandu', 'lund', 'randi', 'harami', 'kamina', 'kameena', 'saala', 'kutta', 'gadha', 'ullu', 'nalayak',
  'bewakoof', 'bevakoof', 'ghatiya',
  // Tamil (Roman spellings)
  'thevidiya', 'thevdiya', 'pundai', 'pundamavane', 'ommaala', 'oombu', 'mayiru', 'naaye', 'loosu', 'muttal', 'paithiyam',
  'kevalam', 'porukki', 'arivillathavan',
  // Malayalam (Roman spellings)
  'myre', 'maire', 'poorimone', 'thayoli', 'thendi', 'kunna', 'koothi', 'panni', 'oombikko', 'mandan', 'pottan',
];

// Roots that are also blocked with common endings (fucks, fuckers, shitty, bitches, wanking, sluts...).
const ROOTS = ['fuck', 'shit', 'bitch', 'cunt', 'twat', 'wank', 'whore', 'slut', 'dick', 'bastard', 'asshole', 'idiot', 'moron', 'chutiya', 'randi'];
const ENDINGS = ['s', 'es', 'er', 'ers', 'ing', 'in', 'ed', 'y', 'ty', 'head', 'face'];

// Native scripts (Devanagari, Tamil, Malayalam). These languages attach endings to words, so a word that STARTS
// with a STRONG term is flagged too (தேவிடியாப்பையன்). Milder terms only match the whole word, because they begin
// ordinary words: साला / सालाना (annual), പട്ടി / പട്ടിക (list).
const NATIVE_STRONG = [
  // Hindi
  'मदरचोद', 'मादरचोद', 'बहनचोद', 'भोसड़ीके', 'भोसडीके', 'चूतिया', 'गांडू', 'लंड', 'रंडी', 'हरामी', 'कमीना',
  // Tamil
  'தேவிடியா', 'புண்டை', 'புண்டமாவனே', 'சுன்னி', 'பூல்', 'ஓம்மால', 'ஓம்பு', 'மயிரு',
  // Malayalam
  'മൈര്', 'പൂറിമോൻ', 'തായോളി', 'തേണ്ടി', 'കുണ്ണ', 'കൂതി', 'പന്നി', 'ഊമ്പ്', 'ഊമ്പിക്കോ',
];
const NATIVE_MILD = [
  // Hindi
  'साला', 'कुत्ता', 'कुत्ती', 'गधा', 'उल्लू', 'नालायक', 'बेवकूफ', 'पागल', 'घटिया',
  // Tamil
  'நாயே', 'லூசு', 'முட்டாள்', 'பைத்தியம்', 'கேவலம்', 'பொறுக்கி', 'அறிவில்லாதவன்',
  // Malayalam
  'പട്ടി', 'പോടാ', 'മണ്ടൻ', 'മണ്ടി', 'പൊട്ടൻ', 'ചെറ്റ',
];

// ---- normalisation -------------------------------------------------------------------------------------------

const INVISIBLE = /[­​-‏⁠-⁤﻿]/g; // soft hyphen, zero-width chars, BOM
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i' };
const base = (s) => s.normalize('NFKC').replace(INVISIBLE, '').toLowerCase();
const collapse = (w) => w.replace(/(.)\1+/g, '$1'); // fuuuck -> fuck

// Latin forms -> for each, the shortest plain spelling (a token must be at least that long to match by its
// collapsed form, so a stretched "fuuuck" matches but the everyday "naye" does not match "naaye").
const latinForms = new Map(); // collapsed form -> min plain length
const addForm = (w) => {
  const c = collapse(w);
  latinForms.set(c, Math.min(latinForms.get(c) ?? Infinity, w.length));
};
const phrases = [];
for (const t of LATIN) (t.includes(' ') ? phrases.push(t.split(' ')) : addForm(t));
for (const r of ROOTS) for (const e of ENDINGS) addForm(r + e);
const plainLatin = [...new Set([...LATIN.filter((t) => !t.includes(' ')), ...ROOTS.flatMap((r) => ENDINGS.map((e) => r + e))])];
const nativeStrong = NATIVE_STRONG.map(base);
const nativeMild = new Set(NATIVE_MILD.map(base));
const LEET_CHARS = /[0134578@$!|]/g;
const unLeet = (w) => w.replace(LEET_CHARS, (ch) => LEET[ch] ?? ch);

const isLatinWord = (w) => latinForms.has(collapse(w)) && w.length >= latinForms.get(collapse(w));

/** f*ck / sh*t: each star stands for one letter. */
function starMatch(token) {
  if (!token.includes('*') || !/[a-z]/.test(token)) return false;
  const re = new RegExp(`^${token.replace(/\*/g, '[a-z]')}$`);
  return plainLatin.some((w) => w.length === token.length && re.test(w));
}

/**
 * Returns the flagged words found in `text` (lower-case, as matched), or an empty array when it is clean.
 */
export function findBlockedWords(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const t = base(text);
  const found = new Set();

  // Latin words (l33t undone). Words without a Latin letter (numbers, plates' digits) are skipped.
  const latin = (t.match(/[\p{L}\p{N}*@$!|]+/gu) ?? []).filter((w) => /[a-z]/.test(w)).map(unLeet);
  for (const w of latin) if (isLatinWord(w) || starMatch(w)) found.add(w);

  // Letters typed one by one: "f u c k", "b.e.h.e.n.c.h.o.d", "s-h-i-t"
  const pieces = t.split(/[\s.\-_,]+/).filter(Boolean);
  for (let i = 0; i < pieces.length; i++) {
    let j = i;
    while (j < pieces.length && pieces[j].length === 1) j++;
    if (j - i >= 3) {
      const joined = unLeet(pieces.slice(i, j).join(''));
      if (isLatinWord(joined) || starMatch(joined)) found.add(joined);
    }
    i = Math.max(i, j - 1);
  }

  // Phrases: consecutive words
  for (const p of phrases) {
    for (let i = 0; i + p.length <= latin.length; i++) {
      if (p.every((w, k) => collapse(latin[i + k]) === collapse(w))) found.add(p.join(' '));
    }
  }

  // Native scripts
  for (const w of t.split(/[^\p{L}\p{M}]+/u)) {
    if (!w || /^[\x00-\x7F]+$/.test(w)) continue;
    if (nativeMild.has(w)) found.add(w);
    for (const term of nativeStrong) if (w.startsWith(term)) found.add(term);
  }
  return [...found];
}

export const containsBlockedWords = (text) => findBlockedWords(text).length > 0;

/** "fuck" -> "f**k": shown back to the person so they know which word to change, without repeating it in full. */
export const maskWord = (w) => {
  const chars = [...w];
  return chars.length <= 2 ? `${chars[0]}*` : chars[0] + '*'.repeat(chars.length - 2) + chars[chars.length - 1];
};

/**
 * Throws a 422 (code BLOCKED_WORDS) when `text` uses an abusive word, so nothing is saved or sent. `what` names the
 * field in the message ("Your message", "Your name"...). The app shows the message and keeps what was typed.
 */
export function assertClean(text, what = 'Your message') {
  const words = findBlockedWords(text);
  if (!words.length) return;
  throw new ApiError(422, `${what} contains words that aren't allowed on Carping (${words.slice(0, 3).map(maskWord).join(', ')}). Please keep it respectful and try again.`,
    { code: 'BLOCKED_WORDS' });
}
