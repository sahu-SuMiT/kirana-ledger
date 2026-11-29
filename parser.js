// Parsing helpers for Hindi/Hinglish voice input.
// Pure functions, no browser APIs, so they can be tested with Node.

(function (root) {
  const HONORIFICS = ['ji', 'bhai', 'bhaiya', 'bhaiyya', 'aunty', 'chacha', 'didi'];

  const NUMBER_WORDS = {
    ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
    chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10,
    gyarah: 11, barah: 12, pachaas: 50, pachas: 50,
    sau: 100, hazar: 1000,
    dedh: 1.5, dhai: 2.5, saadhe: 0.5
  };

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9ऀ-ॿ\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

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
      else if (tok === 'hazar') cur = (cur === null ? 1 : cur) * 1000;
      else if (tok === 'dedh' || tok === 'dhai') cur = v;          // 150, 250
      else if (tok === 'saadhe') cur = (cur === null ? 0 : cur) + 0.5; // saadhe teen = 3.5
      else cur = (cur === null ? 0 : cur) + v;
    }
    return cur === null ? null : Math.round(cur);
  }

  // Returns 'undo', 'balance', 'jama', 'udhaar' or null.
  function detectIntent(text) {
    const t = normalize(text);
    if (/\bundo\b|galat ho gaya|wapas lo/.test(t)) return 'undo';
    if (/\bkitna\b|\bhisaab\b|\bbalance\b/.test(t) && !/\b(udhaar|jama)\b/.test(t)) return 'balance';
    if (/\bjama\b|wapas diye|de diye|\bpaid\b/.test(t)) return 'jama';
    if (/\budhaar\b|\budhar\b|\bbaaki\b|saman liya|\bkhata\b|\bliya\b/.test(t)) return 'udhaar';
    return null;
  }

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
      .filter((w) => w && !HONORIFICS.includes(w))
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

  const api = { normalize, parseAmount, detectIntent, findCustomer, baseName, levenshtein, HONORIFICS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KiranaParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
