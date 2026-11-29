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

console.log('All parser tests passed.');
