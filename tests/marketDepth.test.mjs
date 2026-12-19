import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateMethod } from '../src/calculations/profit.ts';
import { formatDepthShare, getDepthBand } from '../src/components/methodPresentation.ts';

const method = outputs => ({
  id: 'test', name: 'Test', skill: 'Smithing', level: 1,
  afk: { typicalSeconds: 60, interactionsPerHour: 1, bankingComplexity: 'Low' },
  xp: { perHour: 1 }, inputs: [], outputs, requirements: [],
});
const output = (id, amountPerHour) => ({ id, name: `Item ${id}`, amountPerHour });
const quotes = prices => Object.fromEntries(Object.entries(prices).map(([id, price]) => [id, { high: price, low: price }]));

test('market depth is one hour of output over daily volume', () => {
  const result = calculateMethod(method([output(2, 500)]), quotes({ 2: 100 }), {}, { 2: 10_000 });
  assert.equal(result.marketDepth.share, 0.05);
  assert.equal(result.marketDepth.limitingItemId, 2);
});

test('market depth waits for volumes and skips currency and untradeable outputs', () => {
  const coinsAndTokkul = method([output(995, 1000), output(6529, 4000)]);
  assert.equal(calculateMethod(method([output(2, 500)]), {}, {}).marketDepth, null);
  assert.equal(calculateMethod(coinsAndTokkul, {}, { 2: 1 }, { 2: 1 }).marketDepth, null);
});

test('a tradeable item missing from the volume feed had no trades', () => {
  const result = calculateMethod(method([output(2, 500)]), {}, { 2: { id: 2, name: 'Item 2' } }, { 4: 1 });
  assert.equal(result.marketDepth.share, Infinity);
  assert.equal(formatDepthShare(result.marketDepth.share), 'No trades');
  assert.equal(getDepthBand(result.marketDepth.share).label, 'Thin market');
});

test('a low-value drop does not set the depth of a multi-output method', () => {
  // Item 2 carries most of the value; item 3 is a rare drop in a thin market.
  const result = calculateMethod(method([output(2, 1000), output(3, 1)]), quotes({ 2: 1000, 3: 100 }), {}, { 2: 100_000, 3: 2 });
  assert.equal(result.marketDepth.share, 0.01);
  assert.equal(result.marketDepth.limitingItemId, 2);
  assert.deepEqual(result.marketDepth.outputs.map(o => o.id), [3, 2], 'Breakdown lists every output, worst first');
  // Once the drop is worth at least 10% of the output value, its thin market sets the figure.
  const valuable = calculateMethod(method([output(2, 1000), output(3, 1)]), quotes({ 2: 1000, 3: 200_000 }), {}, { 2: 100_000, 3: 2 });
  assert.equal(valuable.marketDepth.limitingItemId, 3);
  assert.equal(valuable.marketDepth.share, 0.5);
});

test('without prices every output can set the depth', () => {
  const result = calculateMethod(method([output(2, 1000), output(3, 1)]), {}, {}, { 2: 100_000, 3: 2 });
  assert.equal(result.marketDepth.limitingItemId, 3);
});

test('depth shares format and band at 1% and 10%', () => {
  assert.equal(formatDepthShare(0.0004), '<0.1%');
  assert.equal(formatDepthShare(0.043), '4.3%');
  assert.equal(formatDepthShare(12.857), '1,286%');
  assert.deepEqual([0.0099, 0.01, 0.0999, 0.1].map(share => getDepthBand(share).label),
    ['Deep market', 'Moderate', 'Moderate', 'Thin market']);
});
