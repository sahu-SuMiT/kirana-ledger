// Kirana Ledger: voice-first udhaar and jama tracking.
// State machine: IDLE -> CLARIFYING -> CONFIRMING -> EDITING -> SAVED.
// "Listening" is shown with the mic button; it is not a separate state, so a
// reply during CONFIRMING or CLARIFYING is handled in that state.
(() => {
  const P = window.KiranaParser;
  const STORE_KEY = 'kirana-ledger-v1';
  const UPI_KEY = 'kirana-upi-id';
  const SENT_KEY = 'kirana-reminders-sent';
  const SHOP_NAME = 'Kirana Store';

  const SEED = {
    customers: [
      { id: 'c1', name: 'Sharma ji', balance: 850 },
      { id: 'c2', name: 'Verma ji', balance: 200 },
      { id: 'c3', name: 'Gupta aunty', balance: 0 },
      { id: 'c4', name: 'Ramesh', balance: 150 }
    ],
    history: []
  };

  const STATUS_TEXT = {
    IDLE: 'Mic dabaiye aur boliye',
    CLARIFYING: 'Ek sawaal ka jawab dijiye',
    CONFIRMING: 'Haan ya Nahi boliye',
    EDITING: 'Kya badalna hai?',
    SAVED: 'Save ho gaya'
  };

  let db = loadDb();
  let state = 'IDLE';
  let listening = false;
  let pending = null;   // { action: 'entry' | 'undo', customerId, amount, type, entryId }
  let failures = 0;
  let rec = null;
  const $ = (id) => document.getElementById(id);

  // ---------- Storage ----------
  function loadDb() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s && Array.isArray(s.customers)) return s;
    } catch (e) { /* fall through to seed data */ }
    return JSON.parse(JSON.stringify(SEED));
  }
  function saveDb() { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
  function getCustomer(id) { return db.customers.find((c) => c.id === id); }

  // ---------- Status and speech output ----------
  function setState(s) { state = s; renderStatus(); }
  function renderStatus() {
    $('status').textContent = listening ? 'Sun raha hoon...' : STATUS_TEXT[state];
    $('mic').classList.toggle('listening', listening);
  }

  function say(text) {
    $('said').textContent = text;
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voices = speechSynthesis.getVoices();
    const v = voices.find((x) => /hi-IN/i.test(x.lang)) || voices.find((x) => /en-IN/i.test(x.lang));
    if (v) u.voice = v;
    u.lang = v ? v.lang : 'hi-IN';
    u.rate = 0.95;
    speechSynthesis.speak(u);
  }

  function ask(question) { setState('CLARIFYING'); say(question); }

  function showConfirm(text) {
    $('confirm-text').textContent = text;
    $('confirm').hidden = false;
  }
  function hideConfirm() { $('confirm').hidden = true; }

  function showFallback(message) {
    $('fallback').querySelector('p').textContent = message;
    $('fallback').hidden = false;
  }
  function hideFallback() { $('fallback').hidden = true; }

  // ---------- Conversation logic ----------
  function handleUtterance(raw) {
    const text = P.normalize(raw);
    if (!text) return;

    if (state === 'CONFIRMING') {
      if (/\b(haan|han|ha|yes|theek hai|thik hai|theek|thik|save karo|ok)\b/.test(text)) return confirmYes();
      if (/\b(nahi|nahin|galat|no)\b/.test(text)) return confirmNo();
      return say('Haan ya nahi boliye.');
    }
    if (state === 'EDITING') return applyEdit(text);
    if (state === 'CLARIFYING') return fillClarification(text);

    const intent = P.detectIntent(text);
    if (intent === 'undo') return askUndo();
    if (intent === 'balance') return answerBalance(text);

    const customer = P.findCustomer(text, db.customers);
    const amount = P.parseAmount(text);
    // A new name counts only with an amount or a type, so noise like "kuch nahin" is not a customer.
    const newName = customer || (!intent && amount === null) ? null : P.extractNewName(text);
    if (!intent && !customer && amount === null) return say('Samajh nahi aaya. Dobara boliye.');

    pending = {
      action: 'entry',
      customerId: customer ? customer.id : null,
      newName,                 // a customer not yet in the ledger; created when saved
      amount: amount || null,
      type: intent === 'udhaar' || intent === 'jama' ? intent : null,
      awaiting: null
    };
    return resolvePending();
  }

  // Asks for whatever is missing, one question at a time. Never guesses.
  function resolvePending() {
    if (!pending.customerId && !pending.newName) { pending.awaiting = 'name'; return ask('Kiska naam likhna hai?'); }
    if (!pending.amount) { pending.awaiting = 'amount'; return ask('Kitne rupaye?'); }
    if (!pending.type) { pending.awaiting = 'type'; return ask('Udhaar hai ya jama?'); }
    return askConfirm();
  }

  // The reply fills what was missing and overrides anything it states again,
  // so a fresh full command ("Sharma ne 200 jama kiye") is not merged with an old one.
  function fillClarification(text) {
    const customer = P.findCustomer(text, db.customers);
    const amount = P.parseAmount(text);
    const intent = P.detectIntent(text);
    if (customer) {
      pending.customerId = customer.id;
      pending.newName = null;
    } else if (pending.awaiting === 'name') {
      const newName = P.extractNewName(text);
      if (newName) pending.newName = newName;
    }
    if (amount) pending.amount = amount;
    if (intent === 'udhaar' || intent === 'jama') pending.type = intent;
    resolvePending();
  }

  function pendingName() {
    return pending.customerId ? getCustomer(pending.customerId).name : pending.newName;
  }

  function askConfirm() {
    const word = pending.type === 'udhaar' ? 'udhaar' : 'jama';
    const line = `${pendingName()}, ${pending.amount} rupaye ${word}, theek hai?`;
    setState('CONFIRMING');
    showConfirm(line);
    say(line);
  }

  function confirmYes() {
    hideConfirm();
    if (pending.action === 'undo') {
      const idx = db.history.findIndex((e) => e.id === pending.entryId);
      if (idx >= 0) {
        const e = db.history[idx];
        const c = getCustomer(e.customerId);
        if (c) c.balance -= e.applied;
        db.history.splice(idx, 1);
      }
      saveDb();
      render();
      return finish('Undo ho gaya.');
    }

    let c = pending.customerId ? getCustomer(pending.customerId) : null;
    if (!c) {
      c = { id: 'c' + Date.now().toString(36), name: pending.newName, balance: 0 };
      db.customers.push(c);
    }
    const before = c.balance;
    const delta = pending.type === 'udhaar' ? pending.amount : -pending.amount;
    c.balance = Math.max(0, before + delta);
    db.history.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      customerId: c.id,
      type: pending.type,
      amount: pending.amount,
      applied: c.balance - before,
      at: Date.now()
    });
    saveDb();
    render();
    highlight(c.id);
    finish(`${c.name} ka ${pending.amount} rupaye ${pending.type} save ho gaya.`);
  }

  function confirmNo() {
    hideConfirm();
    if (pending.action === 'undo') {
      pending = null;
      setState('IDLE');
      return say('Theek hai, undo nahi kiya.');
    }
    setState('EDITING');
    say('Kya badalna hai? Naam ya rakam?');
  }

  function applyEdit(text) {
    const customer = P.findCustomer(text, db.customers);
    const amount = P.parseAmount(text);
    const newName = customer ? null : P.extractNewName(text);
    if (!customer && !amount && !newName) return say('Naam ya rakam boliye.');
    if (customer) { pending.customerId = customer.id; pending.newName = null; }
    if (newName) { pending.customerId = null; pending.newName = newName; }
    if (amount) pending.amount = amount;
    askConfirm();
  }

  function finish(message) {
    pending = null;
    failures = 0;
    setState('SAVED');
    say(message);
    setTimeout(() => { if (state === 'SAVED') setState('IDLE'); }, 1500);
  }

  function askUndo() {
    const last = db.history[db.history.length - 1];
    if (!last) return say('Koi entry nahi hai jo undo ho sake.');
    const c = getCustomer(last.customerId);
    pending = {
      action: 'undo',
      customerId: last.customerId,
      amount: last.amount,
      type: last.type,
      entryId: last.id
    };
    const line = `Last entry: ${c ? c.name : ''}, ${last.amount} rupaye ${last.type}. Undo karein?`;
    setState('CONFIRMING');
    showConfirm(line);
    say(line);
  }

  function answerBalance(text) {
    const c = P.findCustomer(text, db.customers);
    if (!c) return say('Kiska balance chahiye? Naam boliye.');
    highlight(c.id);
    say(c.balance > 0
      ? `${c.name} ka kul ${c.balance} rupaye baaki hai.`
      : `${c.name} ka kuch baaki nahi hai.`);
  }

  // ---------- Voice input ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function startListening() {
    if (!SR) {
      showFallback('Ye browser voice support nahi karta. Chrome ya Edge use kariye, ya yahan likh dijiye:');
      return;
    }
    if (!rec) {
      rec = new SR();
      rec.lang = 'hi-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        failures = 0;
        hideFallback();
        const heard = e.results[0][0].transcript;
        $('heard').textContent = `Suna: "${heard}"`;   // shows exactly what the recognizer returned
        handleUtterance(heard);
      };
      rec.onerror = () => onFailure();
      rec.onend = () => { listening = false; renderStatus(); };
    }
    if (listening) { rec.stop(); return; }
    listening = true;
    renderStatus();
    try { rec.start(); } catch (e) { listening = false; renderStatus(); }
  }

  function onFailure() {
    listening = false;
    failures++;
    renderStatus();
    if (failures >= 2) showFallback('Voice do baar nahi chala. Yahan likh dijiye:');
  }

  // ---------- Ledger view ----------
  function highlight(id) {
    document.querySelectorAll('.card').forEach((el) => el.classList.toggle('highlight', el.dataset.id === id));
    setTimeout(() => document.querySelectorAll('.card.highlight').forEach((el) => el.classList.remove('highlight')), 4000);
  }

  function render() {
    const cards = $('customers');
    cards.innerHTML = '';
    db.customers.forEach((c) => {
      const div = document.createElement('div');
      div.className = 'card ' + (c.balance > 0 ? 'owed' : 'clear');
      div.dataset.id = c.id;
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = c.name;
      const amt = document.createElement('span');
      amt.className = 'amount';
      amt.textContent = c.balance > 0 ? `₹${c.balance} baaki` : 'Clear';
      div.append(name, amt);
      cards.appendChild(div);
    });

    const recent = $('recent');
    recent.innerHTML = '';
    db.history.slice(-5).reverse().forEach((e) => {
      const c = getCustomer(e.customerId);
      const li = document.createElement('li');
      li.className = e.type;
      li.textContent = `${c ? c.name : ''}: ₹${e.amount} ${e.type}`;
      recent.appendChild(li);
    });

    renderReminders();
  }

  // ---------- Month-end reminders ----------
  function upiLink(upi, amount, note) {
    return `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(SHOP_NAME)}` +
      `&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`;
  }

  function renderReminders() {
    const upi = localStorage.getItem(UPI_KEY) || '';
    const upiStatus = $('upi-status');
    upiStatus.textContent = upi ? '' : 'UPI ID save karein taaki payment link ban sake.';
    if (document.activeElement !== $('upi-input')) $('upi-input').value = upi;

    const list = $('reminder-list');
    list.innerHTML = '';
    const owing = db.customers.filter((c) => c.balance > 0);
    if (!owing.length) {
      list.textContent = 'Koi baaki balance nahi hai.';
      return;
    }

    const sent = JSON.parse(localStorage.getItem(SENT_KEY) || '{}');
    owing.forEach((c) => {
      const box = document.createElement('div');
      box.className = 'reminder';

      const title = document.createElement('p');
      const strong = document.createElement('strong');
      strong.textContent = `${c.name}: ₹${c.balance} baaki`;
      title.appendChild(strong);

      const msg = `Namaste ${c.name}, aapka is mahine ka ${c.balance} rupaye baaki hai. ` +
        'Kripya neeche diye gaye UPI link se bhej dein.';

      const voiceBtn = document.createElement('button');
      voiceBtn.className = 'btn small';
      voiceBtn.textContent = 'Voice note sunein';
      voiceBtn.onclick = () => say(msg);

      const qr = document.createElement('div');
      qr.className = 'qr';
      if (upi) {
        const link = upiLink(upi, c.balance, 'Udhaar balance');
        if (window.QRCode) {
          new window.QRCode(qr, { text: link, width: 140, height: 140 });
        } else {
          qr.textContent = link;
        }
      } else {
        qr.textContent = 'UPI ID save karne par QR yahan dikhega.';
      }

      const wa = document.createElement('a');
      wa.className = 'btn small';
      wa.target = '_blank';
      wa.rel = 'noopener';
      const waText = upi ? `${msg}\n${upiLink(upi, c.balance, 'Udhaar balance')}` : msg;
      wa.href = `https://wa.me/?text=${encodeURIComponent(waText)}`;
      wa.textContent = 'WhatsApp par bhejein';

      const sentBtn = document.createElement('button');
      sentBtn.className = 'btn small';
      sentBtn.textContent = sent[c.id] ? 'Bheja gaya ✓' : 'Bheja gaya dabaiye';
      sentBtn.onclick = () => {
        const s = JSON.parse(localStorage.getItem(SENT_KEY) || '{}');
        s[c.id] = true;
        localStorage.setItem(SENT_KEY, JSON.stringify(s));
        renderReminders();
      };

      box.append(title, voiceBtn, qr, wa, document.createTextNode(' '), sentBtn);
      list.appendChild(box);
    });
  }

  // ---------- Wiring ----------
  function bind() {
    $('mic').addEventListener('click', startListening);
    $('btn-yes').addEventListener('click', () => handleUtterance('haan'));
    $('btn-no').addEventListener('click', () => handleUtterance('nahi'));
    $('fallback-send').addEventListener('click', () => {
      const v = $('fallback-input').value;
      $('fallback-input').value = '';
      if (v.trim()) handleUtterance(v);
    });
    $('fallback-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('fallback-send').click();
    });

    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b === btn));
        $('ledger').hidden = btn.dataset.tab !== 'ledger';
        $('reminders').hidden = btn.dataset.tab !== 'reminders';
        if (btn.dataset.tab === 'reminders') renderReminders();
      });
    });

    $('upi-save').addEventListener('click', () => {
      localStorage.setItem(UPI_KEY, $('upi-input').value.trim());
      renderReminders();
      $('upi-status').textContent = 'UPI ID save ho gaya.';
    });

    document.querySelectorAll('[data-utt]').forEach((btn) => {
      btn.addEventListener('click', () => handleUtterance(btn.dataset.utt));
    });
    $('sim-fail').addEventListener('click', () => { onFailure(); onFailure(); });
    $('reset-data').addEventListener('click', () => {
      localStorage.removeItem(STORE_KEY);
      localStorage.removeItem(SENT_KEY);
      db = JSON.parse(JSON.stringify(SEED));
      pending = null;
      hideConfirm();
      hideFallback();
      setState('IDLE');
      render();
    });
  }

  bind();
  render();
  renderStatus();
})();
