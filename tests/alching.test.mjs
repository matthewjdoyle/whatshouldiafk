import assert from 'node:assert/strict';
import test from 'node:test';
import methods from '../src/data/methods.json' with { type: 'json' };
import { calculateMethod, geTax } from '../src/calculations/profit.ts';
import { alchItems, canHighAlch, getAlchItem, highAlchemyLevel, natureRune } from '../src/calculations/alching.ts';
import { allGearIds, resolveMethod, resolveMethods } from '../src/calculations/gear.ts';

const find = id => methods.find(method => method.id === id);
const outputsOf = definition => [definition.outputs, ...(definition.variants ?? []).map(variant => variant.outputs ?? [])].flat();
const quote = price => ({ high: price, low: price });
// Every input and output of every method at 1,000 gp, plus a 150 gp nature rune.
const allPrices = Object.fromEntries(methods.flatMap(method =>
  [...method.inputs, ...outputsOf(method), ...(method.variants ?? []).flatMap(variant => variant.inputs ?? [])].map(item => [item.id, quote(1000)]),
));
allPrices[natureRune.id] = quote(150);

test('the toggle leaves methods without listed outputs untouched', () => {
  for (const method of resolveMethods(methods, allGearIds)) {
    const off = calculateMethod(method, allPrices, {});
    assert.ok(off.itemPrices.every(item => item.alch === undefined), `${method.id} has no alch rows when off`);
    if (method.outputs.some(output => getAlchItem(output.id, method))) continue;
    assert.deepEqual(calculateMethod(method, allPrices, {}, null, { highAlch: true }), off, `${method.id} is unchanged`);
  }
});

test('alched outputs use the alch value with no tax and pay one nature rune per cast', () => {
  const method = find('stringing-magic-longbows');
  const prices = { 70: quote(700), 1777: quote(150), 859: quote(1200), [natureRune.id]: { high: 140, low: 130 } };
  const mapping = { [natureRune.id]: { id: natureRune.id, name: 'Nature rune', limit: 18000 }, 70: { id: 70, name: 'Magic longbow (u)', limit: 18000 } };
  const off = calculateMethod(method, prices, mapping);
  const on = calculateMethod(method, prices, mapping, null, { highAlch: true });

  assert.equal(off.revenuePerHour, 1650 * (1200 - geTax(1200)));
  assert.equal(on.revenuePerHour, 1650 * 1536);
  assert.equal(on.costPerHour, off.costPerHour + 1650 * 140, 'Nature runes are bought at the instant-buy price');
  assert.equal(on.profitPerHour, on.revenuePerHour - on.costPerHour);
  assert.equal(on.itemPrices.find(item => item.id === natureRune.id).amountPerHour, 1650, 'One nature rune per alched bow');

  assert.deepEqual(on.itemPrices.map(item => [item.name, item.isInput, item.alch ?? false]), [
    ['Magic longbow (u)', true, false],
    ['Bow string', true, false],
    ['Nature rune', true, true],
    ['Magic longbow', false, true],
  ], 'The rune row follows the method inputs');
  const bow = on.itemPrices.find(item => item.id === 859);
  assert.equal(bow.price, 1536);
  assert.equal(bow.tax, 0);
  assert.equal(bow.geNetPrice, 1200 - geTax(1200));
  assert.equal(on.itemPrices.find(item => item.id === natureRune.id).limit, 18000);
  assert.equal(on.inputVolumeSustain, 18000 / 1650);
});

test('missing prices: no nature rune price hides profit, but alching covers a missing GE price', () => {
  const method = find('stringing-magic-longbows');
  const noRune = calculateMethod(method, { 70: quote(700), 1777: quote(150), 859: quote(1200) }, {}, null, { highAlch: true });
  assert.equal(noRune.costPerHour, null);
  assert.equal(noRune.profitPerHour, null);

  const noBowQuote = calculateMethod(method, { 70: quote(700), 1777: quote(150), [natureRune.id]: quote(100) }, {}, null, { highAlch: true });
  assert.equal(noBowQuote.revenuePerHour, 1650 * 1536);
  assert.equal(noBowQuote.itemPrices.find(item => item.id === 859).geNetPrice, null);
  assert.notEqual(noBowQuote.profitPerHour, null);
});

test('location entries apply only to their methods, including resolved variants', () => {
  const cannonball = 31914;
  assert.equal(getAlchItem(cannonball, { id: 'merchant-shipwrecks' })?.reason, 'location');
  assert.equal(getAlchItem(cannonball, { id: 'rune-cannonballs' }), undefined);
  assert.equal(getAlchItem(cannonball, { id: 'merchant-shipwrecks-upgraded', baseId: 'merchant-shipwrecks' })?.reason, 'location');
  assert.equal(getAlchItem(cannonball, { id: 'merchant-shipwrecks', baseId: 'rune-cannonballs' }), undefined, 'The base row decides');
  // Below-GE items apply wherever they appear.
  assert.ok(getAlchItem(31979, { id: 'ironwood-repair-kits' }));
  assert.ok(getAlchItem(31979, { id: 'merchant-shipwrecks' }));

  const salvage = calculateMethod(find('merchant-shipwrecks'), allPrices, {}, null, { highAlch: true });
  const alched = salvage.itemPrices.filter(item => !item.isInput && item.alch).map(item => item.id).sort((a, b) => a - b);
  assert.deepEqual(alched, [1247, 1249, 2366, 31914, 31979]);
  assert.ok(salvage.itemPrices.some(item => item.id === 31916 && !item.alch), 'Dragon cannonballs are still sold');
  assert.equal(salvage.itemPrices.find(item => item.id === natureRune.id).amountPerHour, find('merchant-shipwrecks').outputs.filter(output => alched.includes(output.id)).reduce((sum, output) => sum + output.amountPerHour, 0));

  // Gear setups keep pointing at their row so scoped entries still match.
  const lobsters = find('lobsters');
  assert.equal(resolveMethod(lobsters, ['fish-barrel']).baseId, 'lobsters');
  assert.equal(resolveMethod(find('making-prayer-potions'), allGearIds).baseId, 'making-prayer-potions');
  assert.equal(resolveMethod(lobsters, []).baseId, undefined);
});

test('market depth leaves out alched outputs', () => {
  const volumes = Object.fromEntries(Object.keys(allPrices).map(id => [id, 1_000_000]));
  const mapping = Object.fromEntries(Object.keys(allPrices).map(id => [id, { id: Number(id), name: String(id) }]));
  const bows = calculateMethod(find('stringing-magic-longbows'), allPrices, mapping, volumes, { highAlch: true });
  assert.equal(bows.marketDepth, null, 'A method whose only output is alched has no GE depth');
  assert.notEqual(calculateMethod(find('stringing-magic-longbows'), allPrices, mapping, volumes).marketDepth, null);

  const salvage = calculateMethod(find('mercenary-shipwrecks'), allPrices, mapping, volumes, { highAlch: true });
  const depthIds = salvage.marketDepth.outputs.map(output => output.id);
  assert.ok(depthIds.length > 0);
  assert.ok(depthIds.every(id => !getAlchItem(id, find('mercenary-shipwrecks'))), 'Only sold outputs count toward depth');
});

test('the alch list is well formed', () => {
  const methodIds = new Set(methods.map(method => method.id));
  for (const [id, item] of alchItems) {
    assert.ok(Number.isSafeInteger(item.highAlch) && item.highAlch > 0, `${item.name} needs a whole alch value`);
    const producers = methods.filter(method => outputsOf(method).some(output => output.id === id));
    assert.ok(producers.length > 0, `${item.name} (${id}) is not an output of any method`);
    for (const output of producers.flatMap(outputsOf).filter(output => output.id === id)) {
      assert.equal(output.name, item.name, `${id} is named the same in methods.json`);
    }
    if (item.reason === 'location') assert.ok(item.methods?.length, `${item.name}: location entries name their methods`);
    for (const methodId of item.methods ?? []) {
      assert.ok(methodIds.has(methodId), `${item.name} names unknown method ${methodId}`);
      assert.ok(producers.some(method => method.id === methodId), `${methodId} does not produce ${item.name}`);
    }
  }
});

test('High Level Alchemy needs 55 Magic, and unknown levels do not block it', () => {
  assert.equal(highAlchemyLevel, 55);
  assert.equal(canHighAlch(), true);
  assert.equal(canHighAlch({}), true);
  assert.equal(canHighAlch({ Magic: 54 }), false);
  assert.equal(canHighAlch({ Magic: 55 }), true);
});
