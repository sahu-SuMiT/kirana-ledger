// Parsing helpers for Hindi/Hinglish voice input.
// Pure functions, no browser APIs, so they can be tested with Node.
//
// Speech recognition may return Hindi script (Devanagari), e.g. "जमा", or Roman
// Hinglish, e.g. "jama". Both are converted to one canonical Roman form before
// matching, so keywords, number words and names work either way.

(function (root) {
  const HONORIFICS = ['ji', 'bhai', 'bhaiya', 'bhaiyya', 'aunty', 'chacha', 'didi'];

  // ---------- Devanagari to Roman ----------
  const INDEP_VOWELS = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au' };
  const MATRAS = { 'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au' };
  const CONSONANTS = {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
    'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h'
  };
  const SIGNS = { 'ं': 'n', 'ँ': 'n', 'ः': 'h' };
  const DEVA_DIGITS = '०१२३४५६७८९';

  // Writes each consonant with its inherent "a", except where a vowel sign
  // replaces it, a virama removes it, or the word ends (schwa deletion).
  function transliterate(s) {
    let out = '';
    let inherent = false;
    for (const ch of s) {
      if (ch in CONSONANTS) {
        if (inherent) out += 'a';
        out += CONSONANTS[ch];
        inherent = true;
      } else if (ch in MATRAS) {
        out += MATRAS[ch];
        inherent = false;
      } else if (ch === '्') {        // virama
        inherent = false;
      } else if (ch === '़') {       // nukta: ignored
        // no output
      } else if (ch in INDEP_VOWELS) {
        if (inherent) out += 'a';
        out += INDEP_VOWELS[ch];
        inherent = false;
      } else if (ch in SIGNS) {
        if (inherent) out += 'a';
        out += SIGNS[ch];
        inherent = false;
      } else {
        inherent = false;            // word or punctuation boundary
        out += ch;
      }
    }
    return out;
  }

  // Collapses spelling variants so that "jamaa", "jama" and "jamaa" all match.
  function canon(s) {
    return s
      .replace(/aa/g, 'a')
      .replace(/ee|ii/g, 'i')
      .replace(/oo|uu/g, 'u');
  }

  function normalize(text) {
    let s = String(text || '').replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)));
    s = transliterate(s)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return canon(s);
  }

  // ---------- Numbers ----------
  const NUMBER_WORDS_RAW = {
    ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
    chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10,
    gyarah: 11, barah: 12, pachaas: 50, pachas: 50,
    sau: 100, hazar: 1000, hajar: 1000,
    dedh: 1.5, dhai: 2.5, saadhe: 0.5, sadhe: 0.5
  };
  const NUMBER_WORDS = {};
  for (const [k, v] of Object.entries(NUMBER_WORDS_RAW)) NUMBER_WORDS[canon(k)] = v;

  // Returns a number such as 350, or null if no amount is found.
  function parseAmount(text) {
    const t = normalize(text);
    const digits = t.match(/\d+/);
    if (digits) return Number(digits[0]);

    let cur = null;
    for (const tok of t.split(' ')) {
      if (!(tok in NUMBER_WORDS)) continue;
      const v = NUMBER_WORDS[tok];
      if (tok === 'sau') cur = (cur === null ? 1 : cur) * 100;
      else if (tok === 'hazar' || tok === 'hajar') cur = (cur === null ? 1 : cur) * 1000;
      else if (tok === 'dedh' || tok === 'dhai') cur = v;               // 150, 250
      else if (tok === 'saadhe' || tok === 'sadhe') cur = (cur === null ? 0 : cur) + 0.5; // saadhe teen = 3.5
      else cur = (cur === null ? 0 : cur) + v;
    }
    return cur === null ? null : Math.round(cur);
  }

  // ---------- Intent ----------
  // Returns 'undo', 'balance', 'jama', 'udhaar' or null.
  function detectIntent(text) {
    const t = normalize(text);
    if (/\bundo\b|galat ho gaya|wapas lo|vapas lo/.test(t)) return 'undo';
    // "kitna" and "kitana" are the same word; the transliterator can produce either.
    if (/\bkit(a)?n[aei]\b|\bhisab\b|\bbalance\b/.test(t) && !/\b(udhar|jama)\b/.test(t)) return 'balance';
    if (/\bjama\b|\bwapas\b|\bvapas\b|\bdiye\b|\bdie\b|\bpaid\b/.test(t)) return 'jama';
    if (/\budhar\b|\bbaki\b|saman liya|\bkhata\b|\bliya\b|\blia\b/.test(t)) return 'udhaar';
    return null;
  }

  // ---------- Names ----------
  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    const d = [];
    for (let i = 0; i <= m; i++) {
      d.push(new Array(n + 1).fill(0));
      d[i][0] = i;
    }
    for (let j = 0; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      }
    }
    return d[m][n];
  }

  // Base name is the customer name without honorifics, lowercased: "Sharma ji" -> "sharma".
  function baseName(name) {
    return normalize(name)
      .split(' ')
      .filter((w) => w && !HONORIFICS.map(canon).includes(w))
      .join(' ');
  }

  // Finds the customer whose name appears in the text. Allows one letter of
  // difference for names of 4+ letters, so "Sarma" matches "Sharma".
  function findCustomer(text, customers) {
    const tokens = normalize(text).split(' ').filter((w) => w.length >= 3);
    for (const c of customers) {
      const base = baseName(c.name);
      if (!base) continue;
      for (const tok of tokens) {
        if (tok === base) return c;
        if (base.length >= 4 && levenshtein(tok, base) <= 1) return c;
      }
    }
    return null;
  }

  // Words that are never a customer name (canonical forms).
  const STOP_WORDS = new Set([
    'ne', 'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mein', 'par', 'pe', 'hai', 'hain', 'ho', 'gaya',
    'kya', 'kitna', 'kitana', 'kitne', 'kitni', 'rupaye', 'rupya', 'rupees', 'ji', 'bhai', 'bhaiya',
    'bhaiyya', 'aunty', 'chacha', 'didi', 'udhaar', 'udhar', 'jama', 'baaki', 'baki', 'bakaya',
    'saman', 'liya', 'lia', 'diye', 'die', 'de', 'wapas', 'vapas', 'kiye', 'kisi', 'khata', 'likh',
    'paid', 'haan', 'han', 'nahi', 'nahin', 'galat', 'theek', 'thik', 'save', 'karo', 'undo', 'yes',
    'hisab', 'batao', 'balance', 'kul', 'naam', 'rakam', 'badalna', 'ye', 'woh', 'kiska', 'kiske',
    'dobara', 'lo', 'karein', 'aur', 'namaste', 'the', 'tha', 'hum', 'mujhe', 'humein', 'aap', 'bhi',
    'sirf'
  ].map(canon));

  // Returns a new customer name from the text, e.g. "Rahul" -> "Rahul", or null.
  // Only used when no existing customer matched.
  function extractNewName(text) {
    const tokens = normalize(text).split(' ').filter((w) =>
      w.length >= 3 && !/\d/.test(w) && !STOP_WORDS.has(w) && !(w in NUMBER_WORDS));
    if (!tokens.length) return null;
    return tokens.slice(0, 3).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  }

  const api = {
    normalize, transliterate, parseAmount, detectIntent,
    findCustomer, extractNewName, baseName, levenshtein, HONORIFICS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KiranaParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
