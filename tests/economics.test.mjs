import assert from 'node:assert/strict';
import test from 'node:test';
import methods from '../src/data/methods.json' with { type: 'json' };
import { calculateMethod, getGpPerXp, hasConfirmedProfit } from '../src/calculations/profit.ts';
import { getAxisValue, getMetricValue } from '../src/components/graph/graphData.ts';
import { allGearIds, gearOptions, resolveMethod, resolveMethods } from '../src/calculations/gear.ts';

const cannonballs = methods.find(method => method.id === 'cannonballs');

test('missing steel bar quotes make cannonball profit unavailable across the table, filter and graph', () => {
  const result = calculateMethod(cannonballs, { 2: { high: 1000, low: 1000 } }, {});
  assert.equal(result.itemPrices.find(item => item.id === 2353).price, null);
  assert.equal(result.costPerHour, null);
  assert.equal(result.revenuePerHour, 2_116_800);
  assert.equal(result.profitPerHour, null);
  assert.equal(getGpPerXp(result), null);
  assert.equal(hasConfirmedProfit(result), false);
  assert.equal(getMetricValue(result, 'profit'), null);
  assert.match(getAxisValue(result, 'profit', false, 'Y axis').reason, /Missing GE price for Steel bar/);
  assert.equal(getMetricValue(result, 'xp'), cannonballs.xp.perHour);
});

test('known prices preserve input and output fallbacks and GE tax', () => {
  const result = calculateMethod(cannonballs, {
    2: { high: 1000, low: null },
    2353: { high: null, low: 500 },
  }, {});
  assert.equal(result.costPerHour, 270_000);
  assert.equal(result.revenuePerHour, 2_116_800);
  assert.equal(result.profitPerHour, 1_846_800);
  assert.equal(hasConfirmedProfit(result), true);
  assert.equal(getMetricValue(result, 'profit'), result.profitPerHour);
  assert.equal(getMetricValue(result, 'gpXp'), getGpPerXp(result));
});

test('fixed coin values and zero profit are known without a live price snapshot', () => {
  const result = calculateMethod({
    ...cannonballs,
    xp: { perHour: 0 },
    inputs: [{ id: 995, name: 'Coins', amountPerHour: 1000 }],
    outputs: [
      { id: 13204, name: 'Platinum token', amountPerHour: 1 },
      { id: 2, name: 'Cannonball', amountPerHour: 0 },
    ],
  }, {}, {});
  assert.equal(result.costPerHour, 1000);
  assert.equal(result.revenuePerHour, 1000);
  assert.equal(getMetricValue(result, 'profit'), 0);
  assert.equal(getGpPerXp(result), null);
  assert.equal(hasConfirmedProfit(result), false);
});

test('herblore gear is calculated for every combination of amulet, goggles and pouch', () => {
  assert.equal(methods.some(m => m.id.includes('1-dose')), false, '1-dose decanting methods are removed');
  assert.equal(
    methods.some(m => m.skill === 'Herblore' && m.requirements.some(req => /decant|Bob Barter/i.test(req))),
    false,
    'Herblore methods do not assume decanting rules',
  );

  const prices = {
    99: { high: 5000, low: 5000 },
    231: { high: 1000, low: 1000 },
    2434: { high: 8000, low: 8000 },
    3004: { high: 7000, low: 7000 },
    223: { high: 500, low: 500 },
    3024: { high: 12000, low: 12000 },
    21163: { high: 1000, low: 1000 },
    12913: { high: 12000, low: 12000 },
    29784: { high: 1000, low: 1000 },
    29824: { high: 16000, low: 16000 },
    12625: { high: 8000, low: 8000 },
    32362: { high: 400, low: 400 },
    31638: { high: 13000, low: 13000 },
  };
  const C = 'amulet-of-chemistry';
  const A = 'alchemists-amulet';
  const G = 'prescription-goggles';
  const P = 'reagent-pouch';
  const resolve = (id, gear) => resolveMethod(methods.find(m => m.id === id), gear);
  const calculate = (id, gear) => calculateMethod(resolve(id, gear), prices, {});
  const amounts = method => Object.fromEntries(method.inputs.map(input => [input.id, input.amountPerHour]));

  // [gear, potions/hr, secondaries/hr, chemistry amulets/hr, Prayer potion(4)/hr]
  const prayerCases = [
    [[], 2500, 2500, 0, 1875],
    [[C], 2500, 2500, 25, 1906.25],
    [[A], 2500, 2500, 37.5, 1968.75],
    [[A, C], 2500, 2500, 37.5, 1968.75],
    [[G], 2500, 2250, 0, 1875],
    [[C, G], 2500, 2250, 25, 1906.25],
    [[A, G], 2500, 2250, 37.5, 1968.75],
    [[P], 2600, 2600, 0, 1950],
    [[C, P], 2600, 2600, 26, 1982.5],
    [[G, P], 2600, 2340, 0, 1950],
    [[C, G, P], 2600, 2340, 26, 1982.5],
    [[A, P], 2600, 2600, 39, 2047.5],
    [allGearIds, 2600, 2340, 39, 2047.5],
  ];
  for (const [gear, potions, snape, chemistry, output] of prayerCases) {
    const result = calculate('making-prayer-potions', gear);
    const label = gear.join(', ') || 'no gear';
    assert.deepEqual(amounts(result.method), { 99: potions, 231: snape, ...(chemistry ? { 21163: chemistry } : {}) }, label);
    assert.equal(result.method.outputs[0].amountPerHour, output, label);
    assert.equal(result.costPerHour, potions * 5000 + snape * 1000 + chemistry * 1000, label);
    assert.equal(result.revenuePerHour, output * 7840, label);
    assert.equal(result.method.xp.perHour, potions === 2600 ? 227_500 : 218_750, label);
    assert.equal(result.method.afk.typicalSeconds, potions === 2600 ? 31 : 17, label);
    assert.equal(result.method.level, 38, `${label}: owning Mixology gear already implies 60 Herblore`);
  }

  // Super restores use the same model with their own secondary.
  const restore = calculate('making-super-restores', allGearIds);
  assert.equal(restore.costPerHour, 2600 * 7000 + 2340 * 500 + 39 * 1000);
  assert.equal(restore.revenuePerHour, 2047.5 * 11760);
  assert.equal(restore.method.xp.perHour, 370_500);
  assert.equal(calculate('making-super-restores', [G]).costPerHour, 2500 * 7000 + 2250 * 500);

  // Every distinct setup is reachable: 3 amulet states x goggles x pouch.
  const subsets = [[]];
  for (const id of [C, A, G, P]) subsets.push(...subsets.map(subset => [...subset, id]));
  assert.equal(new Set(subsets.map(gear => String(resolve('making-prayer-potions', gear).gear))).size, 12);

  const full = resolve('making-prayer-potions', allGearIds);
  assert.equal(full.id, 'making-prayer-potions');
  assert.deepEqual(full.gear, ['alchemists-amulet', 'prescription-goggles', 'reagent-pouch']);
  assert.equal(full.name, 'Making Prayer Potions', 'The gear is shown in the Gear Owned list, not the name');
  assert.deepEqual(full.requirements, [], 'Gear is named in the setup, not repeated in the requirements');
  assert.equal(full.potionGear, undefined);
  assert.deepEqual(resolve('making-prayer-potions', [C, G]).gear, ['amulet-of-chemistry', 'prescription-goggles']);

  // 4-dose inputs ignore both amulets, and the pouch does not apply to stackable secondaries.
  const extAntiVenom = calculate('making-extended-anti-venom-plus', [A, C, P]);
  assert.equal(extAntiVenom.method.gear, undefined);
  assert.equal(extAntiVenom.method.xp.perHour, 146_640);
  assert.equal(extAntiVenom.costPerHour, 1833 * 12000 + 7332 * 1000);
  assert.equal(extAntiVenom.revenuePerHour, 1833 * (16000 - 320));
  const extAntiVenomGoggles = calculate('making-extended-anti-venom-plus', allGearIds);
  assert.deepEqual(extAntiVenomGoggles.method.gear, ['prescription-goggles']);
  assert.equal(extAntiVenomGoggles.costPerHour, 1833 * 12000 + 6598.8 * 1000);
  assert.equal(extAntiVenomGoggles.revenuePerHour, 1833 * (16000 - 320));

  const extStamina = calculate('making-extended-stamina-potions', [A, C, P]);
  assert.equal(extStamina.method.xp.perHour, 275_000);
  assert.equal(extStamina.costPerHour, 2500 * 8000 + 10000 * 400);
  assert.equal(extStamina.revenuePerHour, 2500 * (13000 - 260));
  const extStaminaGoggles = calculate('making-extended-stamina-potions', allGearIds);
  assert.equal(extStaminaGoggles.costPerHour, 2500 * 8000 + 9000 * 400);
  assert.equal(extStaminaGoggles.revenuePerHour, 2500 * (13000 - 260));

  const potionMethods = methods.filter(m => m.skill === 'Herblore' && m.id.startsWith('making-'));
  assert.equal(potionMethods.length, 8, 'One row per potion');
  for (const method of potionMethods.flatMap(m => subsets.map(gear => resolveMethod(m, gear)))) {
    assert.ok(method.afk.typicalSeconds > 0);
    assert.ok(method.afk.interactionsPerHour > 0);
    assert.ok(method.inputs.length >= 2);
    assert.equal(method.outputs.length, 1);
  }
});

test('owned gear picks the strongest listed variant and falls back by gear and level', () => {
  const lobsters = methods.find(m => m.id === 'lobsters');
  assert.equal(resolveMethod(lobsters, []).gear, undefined);
  assert.equal(resolveMethod(lobsters, ['reagent-pouch']).gear, undefined);
  const barrel = resolveMethod(lobsters, ['fish-barrel']);
  assert.equal(barrel.id, 'lobsters');
  assert.deepEqual(barrel.gear, ['fish-barrel']);
  assert.equal(barrel.name, 'Lobsters');
  assert.equal(barrel.afk.typicalSeconds, 110);
  assert.equal(barrel.skill, 'Fishing', 'Omitted variant fields inherit from the base');
  assert.equal(barrel.variants, undefined);

  assert.deepEqual(barrel.requirements, [], 'Gear is named in the setup, and basic tools are not listed');

  const definition = {
    ...lobsters,
    id: 'test',
    variants: [
      { gear: ['fish-barrel'] },
      { gear: ['fish-barrel', 'reagent-pouch'], level: 60 },
    ],
  };
  const used = (gear, levels) => {
    const method = resolveMethod(definition, gear, levels);
    return method ? (method.gear ?? []).join(' + ') : null;
  };
  const both = ['fish-barrel', 'reagent-pouch'];
  assert.equal(used(['reagent-pouch']), '', 'A variant needs all of its gear');
  assert.equal(used(both), 'fish-barrel + reagent-pouch');
  assert.equal(used(both, { Fishing: 59 }), 'fish-barrel', 'A variant above the player level falls back');
  assert.equal(used(both, {}), 'fish-barrel + reagent-pouch', 'Unknown levels do not block a variant');
  assert.equal(used(both, { Fishing: 39 }), null);
  assert.equal(used(allGearIds, { Fishing: 59 }), 'fish-barrel + anglers-outfit', 'Calculated gear stacks on a variant');

  // Methods that previously assumed a barrel now have a no-barrel base.
  for (const id of ['karambwans', 'dark-crabs', 'cave-eels']) {
    const method = methods.find(m => m.id === id);
    assert.equal(resolveMethod(method, []).gear, undefined);
    assert.deepEqual(resolveMethod(method, ['fish-barrel']).gear, ['fish-barrel']);
    assert.ok(!method.requirements.includes('Fish barrel'));
  }
  const darkCrabs = calculateMethod(resolveMethod(methods.find(m => m.id === 'dark-crabs'), []), { 11940: { high: 100, low: 100 } }, {});
  assert.equal(darkCrabs.costPerHour, 308 * 100 + 308 * 50, 'Noting at Piles costs 50 coins per crab');

  assert.equal(resolveMethods(methods, []).length, methods.length, 'Gear never adds or removes rows');
  assert.equal(resolveMethods(methods, allGearIds).length, methods.length);
});


test('method variants and potion gear are well formed', () => {
  const ids = new Set();
  const gearIds = new Set(gearOptions.map(option => option.id));
  for (const method of methods) {
    assert.ok(!ids.has(method.id), `Duplicate method id ${method.id}`);
    ids.add(method.id);
    for (const [index, variant] of (method.variants ?? []).entries()) {
      const label = `${method.id} variant ${index + 1}`;
      assert.equal(variant.id, undefined, `${label}: setups keep the row's ID`);
      assert.ok(variant.gear.length > 0, `${label} needs gear`);
      for (const gear of variant.gear) assert.ok(gearIds.has(gear), `${label} uses unknown gear ${gear}`);
      assert.ok((variant.level ?? method.level) >= method.level, `${label} cannot need a lower level than its base`);
    }
    assert.ok(method.skill !== 'Herblore' || !method.requirements.includes('Druidic Ritual'), `${method.id}: training Herblore already needs Druidic Ritual`);
    for (const variant of method.variants ?? []) {
      const names = variant.gear.map(gear => gearOptions.find(option => option.id === gear).name.toLowerCase());
      assert.ok(!(variant.requirements ?? []).some(req => names.some(name => req.toLowerCase().includes(name))), `${method.id} variant repeats its gear in requirements`);
    }
    if (method.potionGear) {
      const { doses, secondaryId } = method.potionGear;
      assert.equal(method.variants, undefined, `${method.id} uses either variants or potionGear`);
      assert.equal(method.skill, 'Herblore');
      assert.ok(Number.isInteger(doses) && doses >= 1 && doses <= 4, `${method.id} doses`);
      assert.ok(method.inputs.slice(1).some(input => input.id === secondaryId), `${method.id} secondary must be a non-base input`);
    }
  }
});

test('method notes and sources are well formed and preserved by gear resolution', () => {
  const noted = methods.filter(method => method.notes !== undefined || method.source !== undefined);
  assert.ok(noted.length >= 21, 'Moved method notes live on their methods');
  for (const method of methods) {
    if (method.notes !== undefined) {
      assert.ok(typeof method.notes === 'string' && method.notes.trim().length > 0, `${method.id} notes must be a non-empty string`);
    }
    if (method.source !== undefined) {
      assert.ok(typeof method.source.label === 'string' && method.source.label.trim().length > 0, `${method.id} source label`);
      assert.ok(typeof method.source.url === 'string' && /^https:\/\//.test(method.source.url), `${method.id} source url`);
    }
  }
  const prayer = resolveMethod(methods.find(m => m.id === 'making-prayer-potions'), allGearIds);
  assert.ok(prayer.notes?.includes('Reagent pouch'));
  assert.equal(prayer.source?.url, 'https://oldschool.runescape.wiki/w/Herblore_training');
  const mlm = resolveMethod(methods.find(m => m.id === 'motherlode-mine-upper'), allGearIds);
  assert.ok(mlm.notes?.includes('600 pay-dirt'));
  // Hourly loot agrees with the drop rates that the notes give.
  const perHour = (id, itemId) => methods.find(m => m.id === id).outputs.find(output => output.id === itemId).amountPerHour;
  assert.equal(perHour('motherlode-mine-upper', mlm.outputs.at(-1).id), 600 * 0.03125);
  assert.equal(perHour('infernal-eels', 6529), 315 * 29 / 35 * 17);
  assert.equal(perHour('infernal-eels', 11994), 315 * 4 / 35 * 3);
  assert.equal(perHour('infernal-eels', 9194), 315 * 2 / 35);
  assert.equal(mlm.source?.url, 'https://oldschool.runescape.wiki/w/Motherlode_Mine');
});

test('untradeable items are valued through the GE items they exchange for', async () => {
  const { untradeableItems, valueUntradeable } = await import('../src/calculations/conversions.ts');
  const quote = price => ({ high: price, low: price });
  const net = price => price - Math.min(Math.floor(price * 0.02), 5_000_000);
  const gems = { 1623: 200, 1621: 400, 1619: 1000, 1617: 2000, 1631: 13000, 6571: 2_000_000 };
  const prices = { ...Object.fromEntries(Object.entries(gems).map(([id, price]) => [id, quote(price)])), 1761: quote(80) };
  const priceOf = id => prices[id] ? net(prices[id].low) : null;

  // A bag full of gems holds 40 gems on average, so it is worth its expected contents.
  const bag = untradeableItems.get(12012).exchanges.find(exchange => exchange.label === 'Bag full of gems');
  assert.ok(Math.abs(bag.items.reduce((sum, item) => sum + item.amount, 0) - 40) < 1e-6);
  const bagValue = 20 * net(200) + 13.8 * net(400) + 4.8 * net(1000) + 1.2 * net(2000) + 0.2 * net(13000) + 40 / 1e8 * net(2_000_000);
  const clayValue = 100 * net(80);

  // Outputs take the best exchange: soft clay for nuggets, the gem bag for stardust at these prices.
  const nugget = valueUntradeable(12012, false, priceOf);
  assert.equal(nugget.exchange.label, 'Soft clay pack');
  assert.equal(nugget.price, Math.max(clayValue / 10, bagValue / 40));
  const stardust = valueUntradeable(25527, false, priceOf);
  assert.equal(stardust.exchange.label, 'Bag full of gems');
  assert.ok(Math.abs(stardust.price - bagValue / 300) < 1e-9);
  // An exchange with an unpriced item is skipped, and with none left the item stays unpriced.
  assert.equal(valueUntradeable(12012, false, id => id === 1761 ? null : priceOf(id)).exchange.label, 'Bag full of gems');
  assert.equal(valueUntradeable(25527, false, () => null), null);
  assert.equal(valueUntradeable(1761, false, priceOf), null, 'Tradeable items have no exchange');

  // Inputs take the cheapest source.
  const seeds = { 4207: quote(300_000), 23959: quote(2_600_000), 23956: quote(4_500_000) };
  const shard = valueUntradeable(23962, true, id => seeds[id]?.high ?? null);
  assert.equal(shard.exchange.label, 'Enhanced crystal teleport seed');
  assert.equal(shard.price, 2_600_000 / 150);

  // The rows that earn these items now have a profit.
  const mlm = methods.find(method => method.id === 'motherlode-mine-upper');
  assert.ok(mlm.outputs.some(output => output.id === 12012 && output.name === 'Golden nugget'));
  const mlmPrices = { ...prices, ...Object.fromEntries(mlm.outputs.filter(output => output.id !== 12012).map(output => [output.id, quote(100)])) };
  const result = calculateMethod(mlm, mlmPrices, {});
  const nuggets = result.itemPrices.find(item => item.id === 12012);
  assert.equal(nuggets.price, clayValue / 10);
  assert.equal(nuggets.tax, 0, 'The exchange value is already after tax');
  assert.match(nuggets.exchange, /Soft clay pack \(100 soft clay\) per 10/);
  assert.notEqual(result.profitPerHour, null);
  for (const id of ['infernal-eels', 'shooting-stars']) {
    const method = methods.find(m => m.id === id);
    const untradeable = method.outputs.filter(output => untradeableItems.has(output.id));
    assert.equal(untradeable.length, 1, `${id} earns one untradeable currency`);
  }

  // The Crystal harpoon's shards are an input bought through seeds.
  const sharks = resolveMethod(methods.find(m => m.id === 'sharks'), ['crystal-harpoon']);
  const sharkResult = calculateMethod(sharks, { ...seeds, 383: quote(600) }, {});
  const shards = sharkResult.itemPrices.find(item => item.id === 23962);
  assert.equal(shards.price, 2_600_000 / 150);
  assert.ok(Math.abs(sharkResult.costPerHour - shards.amountPerHour * 2_600_000 / 150) < 1e-6);
});
