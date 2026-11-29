// Run with: node parser.test.js
const assert = require('assert');
const P = require('./parser.js');

const customers = [
  { id: 'c1', name: 'Sharma ji' },
  { id: 'c2', name: 'Verma ji' },
  { id: 'c3', name: 'Gupta aunty' },
  { id: 'c4', name: 'Ramesh' }
];

// Amounts, including the Hindi number words from the prompt.
assert.strictEqual(P.parseAmount('Sharma ji ne 350 ka saman liya, udhaar'), 350);
assert.strictEqual(P.parseAmount('Verma bhai ne do sau jama kiye'), 200);
assert.strictEqual(P.parseAmount('dedh sau'), 150);
assert.strictEqual(P.parseAmount('dhai sau'), 250);
assert.strictEqual(P.parseAmount('saadhe teen sau'), 350);
assert.strictEqual(P.parseAmount('paanch sau'), 500);
assert.strictEqual(P.parseAmount('ek sau das'), 110);
assert.strictEqual(P.parseAmount('Sharma ji ka kitna baaki hai'), null);

// Intents.
assert.strictEqual(P.detectIntent('Sharma ji ne 350 ka saman liya, udhaar'), 'udhaar');
assert.strictEqual(P.detectIntent('Sharma ne 200 jama kiye'), 'jama');
assert.strictEqual(P.detectIntent('Sharma ji ka kitna baaki hai?'), 'balance');
assert.strictEqual(P.detectIntent('galat ho gaya, undo'), 'undo');
assert.strictEqual(P.detectIntent('Kisi ne 150 liya'), 'udhaar');
assert.strictEqual(P.detectIntent('namaste'), null);

// Name matching, including fuzzy "Sarma" -> "Sharma".
assert.strictEqual(P.findCustomer('Sharma ji ne 350 udhaar', customers).id, 'c1');
assert.strictEqual(P.findCustomer('Sharma ne 200 jama', customers).id, 'c1');
assert.strictEqual(P.findCustomer('Sarma ji ka balance', customers).id, 'c1');
assert.strictEqual(P.findCustomer('Verma bhai ne do sau jama', customers).id, 'c2');
assert.strictEqual(P.findCustomer('Gupta aunty', customers).id, 'c3');
assert.strictEqual(P.findCustomer('Kisi ne 150 liya', customers), null);

// New customer names.
assert.strictEqual(P.extractNewName('Rahul'), 'Rahul');
assert.strictEqual(P.extractNewName('Rahul ne 350 udhaar'), 'Rahul');
assert.strictEqual(P.extractNewName('rahul kumar ji'), 'Rahul Kumar');
assert.strictEqual(P.extractNewName('Kisi ne 150 liya'), null);
assert.strictEqual(P.extractNewName('dedh sau udhaar'), null);
assert.strictEqual(P.extractNewName('haan'), null);

// Hindi script (what the Hindi recognizer returns).
assert.strictEqual(P.normalize('जमा'), 'jama');
assert.strictEqual(P.detectIntent('शर्मा ने दो सौ जमा किए'), 'jama');
assert.strictEqual(P.parseAmount('दो सौ'), 200);
assert.strictEqual(P.parseAmount('डेढ़ सौ'), 150);
assert.strictEqual(P.parseAmount('ढाई सौ'), 250);
assert.strictEqual(P.parseAmount('साढ़े तीन सौ'), 350);
assert.strictEqual(P.parseAmount('पांच सौ'), 500);
assert.strictEqual(P.parseAmount('३५०'), 350);
assert.strictEqual(P.detectIntent('शर्मा जी ने ३५० का सामान लिया उधार'), 'udhaar');
assert.strictEqual(P.detectIntent('शर्मा जी का कितना बाकी है'), 'balance');
assert.strictEqual(P.detectIntent('गलत हो गया, undo'), 'undo');
assert.strictEqual(P.findCustomer('शर्मा जी ने पैसे दिए', customers).id, 'c1');
assert.strictEqual(P.extractNewName('राहुल ने ३५० उधार'), 'Rahul');
assert.strictEqual(P.normalize('हाँ'), 'han');
assert.strictEqual(P.normalize('नहीं'), 'nahin');

console.log('All parser tests passed.');
