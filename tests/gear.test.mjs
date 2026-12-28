import assert from 'node:assert/strict';
import test from 'node:test';
import methods from '../src/data/methods.json' with { type: 'json' };
import {
  allGearIds, defaultGearIds, gearGroups, gearOptions, readOwnedGear, resolveMethod, resolveMethods,
  skillOutfits, stopLevel, storeOwnedGear, successChance,
} from '../src/calculations/gear.ts';
import { calculateMethod } from '../src/calculations/profit.ts';

const find = id => {
  const method = methods.find(m => m.id === id);
  assert.ok(method, `missing ${id}`);
  return method;
};
const resolve = (id, gear, levels) => resolveMethod(find(id), gear, levels);
const amount = (method, itemId) => [...method.inputs, ...method.outputs].find(item => item.id === itemId)?.amountPerHour;
const close = (actual, expected, message, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${message}: ${actual} != ${expected}`);
const without = (...ids) => allGearIds.filter(id => !ids.includes(id));
// Items per hour for a banked trip of `capacity` items, a gather rate and a bank trip in seconds.
const tripRate = (capacity, gatherPerHour, bankSeconds) => capacity / (capacity / gatherPerHour + bankSeconds / 3600);
const gatherFromBank = (capacity, baseRate, bankSeconds) => capacity / (capacity / baseRate - bankSeconds / 3600);

test('every gear option has a checked icon and a group', () => {
  // Item IDs checked against each item's OSRS Wiki infobox.
  const icons = {
    'fish-barrel': 25582, 'dragon-harpoon': 21028, 'crystal-harpoon': 23762, 'anglers-outfit': 13258,
    'log-basket': 28140, 'lumberjack-outfit': 10941, 'varrock-armour-4': 13107, 'expert-mining-gloves': 21392,
    'prospector-kit': 12013, 'double-ammo-mould': 27012, 'smiths-uniform': 27023, 'goldsmith-gauntlets': 776,
    'cooking-gauntlets': 775, 'pyromancer-outfit': 20708, 'carpenters-outfit': 24872, 'amulet-of-chemistry': 21163,
    'alchemists-amulet': 29990, 'prescription-goggles': 29974, 'reagent-pouch': 29996, 'bryophytas-staff': 22370,
    'tome-of-earth': 30064,
  };
  assert.deepEqual(Object.fromEntries(gearOptions.map(option => [option.id, option.itemId])), icons);
  assert.equal(new Set(allGearIds).size, allGearIds.length);
  for (const option of gearOptions) {
    assert.ok(gearGroups.includes(option.group), `${option.id} group`);
  }
  for (const group of gearGroups) assert.ok(gearOptions.some(option => option.group === group), `${group} has gear`);
});

test("setups keep their row's ID and name, and list the gear they use", () => {
  // The ID stays the row's, so selections, special cases and alch entries survive gear changes.
  for (const definition of methods) {
    for (const gear of [allGearIds, ['fish-barrel'], ['crystal-harpoon'], ['double-ammo-mould']]) {
      const method = resolveMethod(definition, gear);
      const label = `${definition.id} with ${gear.length} gear items`;
      assert.equal(method.id, definition.id, label);
      assert.equal(method.name, definition.name, label);
      assert.ok(method.gear === undefined || (method.gear.length > 0 && method.gear.every(id => gear.includes(id))), label);
    }
  }
  assert.deepEqual(resolve('lobsters', ['fish-barrel']).gear, ['fish-barrel']);
  assert.deepEqual(resolve('fly-fishing', ['fish-barrel']).gear, ['fish-barrel']);
  assert.deepEqual(resolve('sharks', ['fish-barrel']).gear, ['fish-barrel']);
  assert.deepEqual(resolve('tuna-swordfish', ['fish-barrel']).gear, ['fish-barrel']);
  assert.deepEqual(resolve('cannonballs', ['double-ammo-mould']).gear, ['double-ammo-mould']);
  assert.equal(resolve('lobsters', []).gear, undefined);
});

test('base rows without gear keep their methods.json values', () => {
  for (const definition of methods) {
    const { variants: _variants, potionGear: _potionGear, gearModel, ...base } = definition;
    const method = resolveMethod(definition, []);
    if (gearModel?.burn) {
      // At the default level of 99, the base is the row less what burns.
      const chance = successChance(gearModel.burn.chart, 99);
      assert.equal(method.xp.perHour, Math.round(base.xp.perHour * chance), definition.id);
      assert.deepEqual(method.inputs, base.inputs, definition.id);
      continue;
    }
    assert.deepEqual(method, base, definition.id);
  }
  assert.equal(resolveMethods(methods, []).length, methods.length, 'Gear never adds or removes rows');
  assert.equal(resolveMethods(methods, allGearIds).length, methods.length);
});

test("gear's quests and diaries stay in the Gear Owned list, not in the rows that use it", () => {
  const needs = Object.fromEntries(gearOptions.filter(option => option.requirements).map(option => [option.id, option.requirements]));
  assert.deepEqual(needs, {
    'crystal-harpoon': ['Song of the Elves'], 'varrock-armour-4': ['Varrock Elite Diary'], 'double-ammo-mould': ['Sleeping Giants'],
    'goldsmith-gauntlets': ['Family Crest'], 'cooking-gauntlets': ['Family Crest'],
  });
  for (const definition of methods) {
    for (const gear of [[], allGearIds, without('crystal-harpoon')]) {
      const method = resolveMethod(definition, gear);
      // A hand-written variant may set its own requirements, such as Barbarian Fishing's CoX bank.
      const variant = definition.variants?.findLast(v => v.gear.every((id, index) => method.gear?.[index] === id));
      assert.deepEqual(method.requirements, variant?.requirements ?? definition.requirements, `${definition.id}: ${method.gear}`);
    }
  }
  assert.deepEqual(resolve('sharks', ['crystal-harpoon']).requirements, []);
  assert.deepEqual(resolve('cannonballs', ['double-ammo-mould']).requirements, ['Dwarf Cannon']);
  assert.deepEqual(resolve('amethyst', ['varrock-armour-4']).requirements, []);
  const gearNames = gearOptions.map(option => option.name.toLowerCase());
  for (const method of resolveMethods(methods, allGearIds)) {
    assert.ok(!method.requirements.some(req => gearNames.some(name => req.toLowerCase().includes(name) && !/^full angler's outfit$/i.test(req))),
      `${method.id} lists gear as a requirement`);
  }
  for (const id of ['cooking-sharks', 'cooking-anglerfish', 'cooking-manta-rays', 'smelting-gold-bars']) {
    assert.ok(!find(id).requirements.some(req => /gauntlets/i.test(req)), `${id} no longer requires gauntlets`);
  }
});

test('Log basket adds 27 logs to each bank trip on the rows that bank', () => {
  const rows = { redwoods: [19669, 16.2], 'magic-trees': [1513, 10.6], 'yew-trees': [1515, 10.6], 'camphor-trees': [32904, 10.7] };
  for (const [id, [logId, bankSeconds]] of Object.entries(rows)) {
    const base = find(id);
    const baseLogs = amount(base, logId);
    const gather = gatherFromBank(28, baseLogs, bankSeconds);
    const logs = tripRate(55, gather, bankSeconds);
    const method = resolve(id, ['log-basket']);
    assert.deepEqual(method.gear, ['log-basket']);
    close(amount(method, logId), logs, `${id} logs`);
    assert.equal(method.xp.perHour, Math.round(base.xp.perHour * logs / baseLogs), `${id} XP`);
    const steady = base.afk.interactionsPerHour - baseLogs / 28;
    const interactions = steady + logs / 55;
    assert.equal(method.afk.interactionsPerHour, Math.round(interactions), `${id} interactions`);
    assert.equal(method.afk.typicalSeconds, Math.round(base.afk.typicalSeconds * base.afk.interactionsPerHour / interactions), `${id} AFK`);
    assert.ok(method.afk.typicalSeconds > base.afk.typicalSeconds && amount(method, logId) > baseLogs);
  }
  close(amount(resolve('redwoods', ['log-basket']), 19669), 172.31, 'redwoods', 1e-4);
  // No bank on the wiki for these rows, and the engorged tree gives sap, not logs.
  for (const id of ['ironwood-trees', 'rosewood-trees', 'seeking-dragon-arrows-engorged']) {
    assert.equal(resolve(id, ['log-basket']).gear, undefined);
  }
});

test('Double ammo mould is a variant of cannonballs', () => {
  assert.equal(methods.some(m => m.id === 'cannonballs-double'), false, 'No separate row');
  const base = resolve('cannonballs', without('double-ammo-mould'));
  assert.equal(base.id, 'cannonballs');
  assert.equal(base.gear, undefined);
  assert.equal(base.name, 'Cannonballs');
  const double = resolve('cannonballs', ['double-ammo-mould']);
  assert.equal(double.name, 'Cannonballs');
  assert.equal(double.id, 'cannonballs');
  assert.deepEqual(double.gear, ['double-ammo-mould']);
  assert.deepEqual([amount(double, 2353), amount(double, 2), double.xp.perHour, double.afk.typicalSeconds, double.afk.interactionsPerHour],
    [1080, 4320, 27648, 80, 44]);
});

test("Smiths' uniform speeds up dart tips at the anvil and keeps the bank trip", () => {
  for (const [id, bar, tip] of [['steel-dart-tips', 2353, 821], ['mithril-dart-tips', 2359, 822], ['adamant-dart-tips', 2361, 823], ['rune-dart-tips', 2363, 824]]) {
    const base = find(id);
    const bankSeconds = (27 / 1060 - 27 / 1200) * 3600;
    const bars = tripRate(27, 1500, bankSeconds);
    const method = resolve(id, ['smiths-uniform']);
    assert.deepEqual(method.gear, ['smiths-uniform']);
    close(amount(method, bar), bars, `${id} bars`);
    close(amount(method, tip), bars * 10, `${id} tips`);
    assert.equal(method.xp.perHour, Math.round(base.xp.perHour * bars / 1060));
    assert.ok(bars < 1060 * 1.25, 'The bank trip is kept, so the gain is under 25%');
    assert.ok(method.afk.typicalSeconds < base.afk.typicalSeconds);
  }
  close((27 / 1060 - 27 / 1200) * 3600, 10.7, 'bank trip', 0.01);
  // Furnace methods are not anvil actions.
  for (const id of ['cannonballs', 'smelting-gold-bars']) assert.equal(resolve(id, ['smiths-uniform']).gear, undefined);
});

test('harpoons raise the catch chance, and the extra fish still go through bank trips', () => {
  const sharkGather = gatherFromBank(27, 130, 55.4);
  close(sharkGather, 140.4, 'shark catch rate', 1e-3);
  const cases = [
    [['fish-barrel'], 54, 1, ['fish-barrel']],
    [['dragon-harpoon'], 27, 1.2, ['dragon-harpoon']],
    [['crystal-harpoon'], 27, 1.35, ['crystal-harpoon']],
    [['fish-barrel', 'dragon-harpoon'], 54, 1.2, ['fish-barrel', 'dragon-harpoon']],
    [['fish-barrel', 'crystal-harpoon'], 54, 1.35, ['fish-barrel', 'crystal-harpoon']],
    [['fish-barrel', 'dragon-harpoon', 'crystal-harpoon'], 54, 1.35, ['fish-barrel', 'crystal-harpoon']],
  ];
  for (const [gear, capacity, multiplier, used] of cases) {
    const method = resolve('sharks', gear);
    const sharks = tripRate(capacity, sharkGather * multiplier, 55.4);
    const id = `sharks with ${used.join(' + ')}`;
    assert.deepEqual(method.gear, used);
    close(amount(method, 383), sharks, id);
    assert.equal(method.xp.perHour, Math.round(sharks * 110), `${id} XP`);
    if (multiplier > 1) assert.ok(sharks / tripRate(capacity, sharkGather, 55.4) < multiplier, 'Bank trips dilute the catch rate');
    assert.equal(amount(method, 23962), gear.includes('crystal-harpoon') ? sharks / 100 : undefined, `${id} crystal shards`);
  }
  // The calculated barrel matches the hand-written barrel rates it replaced.
  const barrel = resolve('sharks', ['fish-barrel']);
  close(amount(barrel, 383), 135, 'barrel sharks', 1e-3);
  assert.deepEqual([barrel.xp.perHour, barrel.afk.interactionsPerHour], [14850, 17]);
  const tunaBarrel = resolve('tuna-swordfish', ['fish-barrel']);
  close(amount(tunaBarrel, 371) + amount(tunaBarrel, 359), 420, 'barrel tuna and swordfish', 1e-3);
  assert.equal(tunaBarrel.afk.interactionsPerHour, 33);

  // Swordfish are rolled first, so the harpoon helps tuna a little less than 20%.
  const tuna = resolve('tuna-swordfish', ['dragon-harpoon']);
  const s = successChance({ low: 4, high: 48 }, 99);
  const t = successChance({ low: 8, high: 64 }, 99);
  const swordFactor = 1.2;
  const tunaFactor = 1.2 * (1 - 1.2 * s) / (1 - s);
  assert.ok(tunaFactor < 1.2);
  const tunaGather = gatherFromBank(27, 400, 23.1);
  const catchFactor = (180 * swordFactor + 220 * tunaFactor) / 400;
  const fish = tripRate(27, tunaGather * catchFactor, 23.1);
  close(amount(tuna, 371), fish * 180 * swordFactor / (400 * catchFactor), 'swordfish');
  close(amount(tuna, 359), fish * 220 * tunaFactor / (400 * catchFactor), 'tuna');
  assert.ok(t > 0);
  assert.equal(tuna.xp.perHour, Math.round(amount(tuna, 371) * 100 + amount(tuna, 359) * 80));
});

test('harpoon levels pick the best harpoon the player can use, without needing the other ticked', () => {
  const gear = ['fish-barrel', 'dragon-harpoon', 'crystal-harpoon'];
  assert.deepEqual(resolve('tuna-swordfish', ['crystal-harpoon']).gear, ['crystal-harpoon'], 'Crystal needs no Dragon harpoon');
  assert.equal(resolve('tuna-swordfish', gear).level, 71);
  assert.deepEqual(resolve('tuna-swordfish', gear, { Fishing: 99 }).gear, ['fish-barrel', 'crystal-harpoon']);
  assert.deepEqual(resolve('tuna-swordfish', gear, { Fishing: 65 }).gear, ['fish-barrel', 'dragon-harpoon']);
  assert.equal(resolve('tuna-swordfish', gear, { Fishing: 65 }).level, 61);
  assert.deepEqual(resolve('tuna-swordfish', gear, { Fishing: 60 }).gear, ['fish-barrel']);
  assert.equal(resolve('tuna-swordfish', ['crystal-harpoon'], { Fishing: 65 }).gear, undefined);
  // The Infernal harpoon is left out: a charged one cooks a third of the catch.
  assert.ok(!allGearIds.includes('infernal-harpoon'));
  for (const method of methods.filter(m => !['sharks', 'tuna-swordfish'].includes(m.id))) {
    assert.equal(resolveMethod(method, ['dragon-harpoon', 'crystal-harpoon']).gear, undefined, `${method.id} uses no harpoon`);
  }
});

test('Varrock armour 4 and Expert mining gloves stack on amethyst', () => {
  const model = { capacity: 28, moveSeconds: 1.2, bankSeconds: 12.9 };
  const baseRate = 91;
  const miningSeconds = 3600 / baseRate - model.moveSeconds / 2.5 - model.bankSeconds / 28;
  close(miningSeconds, 38.6, 'mining seconds per ore', 1e-3);
  const steady = 45 - baseRate / 2.5 - baseRate / 28;
  const setup = (perCrystal, perRoll) => {
    const rolls = 3600 / (miningSeconds + model.moveSeconds / perCrystal + model.bankSeconds * perRoll / 28);
    return { ores: rolls * perRoll, interactions: steady + rolls / perCrystal + rolls * perRoll / 28 };
  };
  const cases = [
    [['expert-mining-gloves'], 3.5, 1],
    [['varrock-armour-4'], 2.5, 1.1],
    [['varrock-armour-4', 'expert-mining-gloves'], 3.5, 1.1],
  ];
  for (const [gear, perCrystal, perRoll] of cases) {
    const method = resolve('amethyst', gear);
    const expected = setup(perCrystal, perRoll);
    const id = `amethyst with ${gear.join(' + ')}`;
    assert.deepEqual(method.gear, gear);
    close(amount(method, 21347), expected.ores, id);
    // The second ore gives XP too, so XP follows the ore count.
    assert.equal(method.xp.perHour, Math.round(22000 * expected.ores / baseRate), `${id} XP`);
    assert.equal(method.afk.interactionsPerHour, Math.round(expected.interactions), `${id} interactions`);
  }
  const gloves = resolve('amethyst', ['expert-mining-gloves']);
  assert.ok(gloves.afk.typicalSeconds > 80 && amount(gloves, 21347) > 91 && amount(gloves, 21347) < 92, 'Gloves mostly save clicks');
  const armour = resolve('amethyst', ['varrock-armour-4']);
  assert.ok(amount(armour, 21347) > 99 && amount(armour, 21347) < 100.1);
  // Varrock armour 4 counts as the prospector jacket, so the kit's bonus stacks on top.
  const all = resolve('amethyst', allGearIds);
  assert.deepEqual(all.gear, ['varrock-armour-4', 'expert-mining-gloves', 'prospector-kit']);
  for (const id of ['shooting-stars', 'motherlode-mine-upper']) {
    assert.equal(resolve(id, ['varrock-armour-4', 'expert-mining-gloves']).gear, undefined, `${id} is not amethyst`);
  }
});

test("Bryophyta's staff saves nature runes on Plank Make only with a Tome of Earth", () => {
  const plankRows = methods.filter(m => m.id.startsWith('plank-make-'));
  assert.equal(plankRows.length, 8);
  for (const row of plankRows) {
    const both = resolveMethod(row, ['bryophytas-staff', 'tome-of-earth']);
    assert.deepEqual(both.gear, ['bryophytas-staff', 'tome-of-earth']);
    close(amount(both, 561), amount(row, 561) * 14 / 15, `${row.id} nature runes`);
    assert.equal(amount(both, 9075), amount(row, 9075), 'Astral runes are not saved');
    assert.deepEqual(both.additionalSkillRequirements, { Attack: 30 });
    assert.equal(resolveMethod(row, ['bryophytas-staff']).gear, undefined, 'Without an earth source the staff would cost 15 earth runes a cast');
    assert.equal(resolveMethod(row, ['tome-of-earth']).gear, undefined);
    assert.equal(resolveMethod(row, ['bryophytas-staff', 'tome-of-earth'], { Attack: 29 }).gear, undefined);
  }
  assert.equal(resolve('string-jewellery-gold', allGearIds).gear, undefined);
});

test('cooking rows burn by level on a range, and gauntlets help only sharks and anglerfish', () => {
  // [row, raw, cooked, XP each, range chart, gauntlets chart]
  const rows = [
    ['cooking-sharks', 383, 385, 210, { low: 1, high: 232 }, { low: 15, high: 270 }],
    ['cooking-karambwans', 3142, 3144, 190, { low: 70, high: 255 }, null],
    ['cooking-anglerfish', 13439, 13441, 230, { low: 1, high: 220 }, { low: 12, high: 260 }],
    ['cooking-manta-rays', 389, 391, 216.3, { low: 1, high: 222 }, null],
  ];
  for (const [id, raw, cooked, xpEach, chart, gauntlets] of rows) {
    assert.deepEqual(find(id).gearModel.burn.chart, chart, `${id} range chart`);
    for (const level of [find(id).level, 95, 99]) {
      for (const gear of [[], ['cooking-gauntlets']]) {
        const method = resolve(id, gear, { Cooking: level });
        const plain = successChance(chart, level);
        const withGauntlets = gauntlets ? successChance(gauntlets, level) : 0;
        const usesGauntlets = gear.length > 0 && withGauntlets > plain;
        const chance = usesGauntlets ? withGauntlets : plain;
        const label = `${id} at ${level}${gear.length ? ' with gauntlets owned' : ''}`;
        assert.deepEqual(method.gear, usesGauntlets ? ['cooking-gauntlets'] : undefined, label);
        assert.equal(amount(method, raw), 1300, `${label}: every raw fish is used`);
        close(amount(method, cooked), 1300 * chance, `${label}: burnt fish are worth nothing`);
        assert.equal(method.xp.perHour, Math.round(1300 * xpEach * chance), `${label}: burnt fish give no XP`);
      }
    }
    // Unknown levels count as 99.
    assert.deepEqual(resolve(id, []), resolve(id, [], { Cooking: 99 }));
    assert.deepEqual(resolve(id, [], { Attack: 50 }), resolve(id, [], { Cooking: 99 }));
  }
  // Values at 99 on a range: sharks, anglerfish and manta rays still burn.
  close(amount(resolve('cooking-sharks', []), 385), 1300 * 233 / 256, 'sharks at 99');
  close(amount(resolve('cooking-anglerfish', []), 13441), 1300 * 221 / 256, 'anglerfish at 99');
  close(amount(resolve('cooking-manta-rays', []), 391), 1300 * 223 / 256, 'manta rays at 99');
  assert.equal(amount(resolve('cooking-karambwans', []), 3144), 1300);
  assert.equal(resolve('cooking-manta-rays', allGearIds).gear, undefined);
  assert.equal(resolve('cooking-karambwans', allGearIds).gear, undefined);

  const result = calculateMethod(resolve('cooking-sharks', []), { 383: { high: 1000, low: 1000 }, 385: { high: 1000, low: 1000 } }, {});
  close(result.revenuePerHour, 1300 * 233 / 256 * 980, 'Only cooked sharks are sold');
});

test('chart stop-burn levels match the wiki burn level table, except one karambwan entry', () => {
  // [chart, burn level table value]
  const table = [
    [{ low: 1, high: 232 }, null], // Shark, range
    [{ low: 15, high: 270 }, 94], // Shark, gauntlets
    [{ low: 26, high: 257 }, 98], // Shark, Hosidius +10%
    [{ low: 27, high: 282 }, 89], // Shark, gauntlets + Hosidius +5%
    [{ low: 40, high: 295 }, 84], // Shark, gauntlets + Hosidius +10%
    [{ low: 1, high: 220 }, null], // Anglerfish, range
    [{ low: 12, high: 260 }, 97], // Anglerfish, gauntlets
    [{ low: 24, high: 272 }, 93], // Anglerfish, gauntlets + Hosidius +5%
    [{ low: 37, high: 285 }, 87], // Anglerfish, gauntlets + Hosidius +10%
    [{ low: 70, high: 255 }, 99], // Karambwan, fire or range
    [{ low: 82, high: 267 }, 93], // Karambwan, Hosidius +5%
    [{ low: 1, high: 222 }, null], // Manta ray, range
  ];
  for (const [chart, level] of table) assert.equal(stopLevel(chart), level, JSON.stringify(chart));
  // Karambwan at the Hosidius range with the elite diary: the table says 87, the chart and the karambwan article 86.
  assert.equal(stopLevel({ low: 95, high: 280 }), 86);
  assert.equal(successChance({ low: 1, high: 232 }, 80), (Math.floor(1 * 19 / 98 + 232 * 79 / 98 + 0.5) + 1) / 256);
});

test('Goldsmith gauntlets raise gold bar XP from 22.5 to 56.2', () => {
  const base = resolve('smelting-gold-bars', without('goldsmith-gauntlets'));
  assert.equal(base.xp.perHour, 1600 * 22.5);
  assert.deepEqual(base.requirements, []);
  const gauntlets = resolve('smelting-gold-bars', ['goldsmith-gauntlets']);
  assert.deepEqual(gauntlets.gear, ['goldsmith-gauntlets']);
  assert.equal(gauntlets.xp.perHour, 1600 * 56.2);
  assert.deepEqual([gauntlets.inputs, gauntlets.outputs, gauntlets.afk], [base.inputs, base.outputs, base.afk], 'XP only');
});

test('skill outfits add 2.5% XP in their own skill only, and minnows already include the Angler bonus', () => {
  const outfits = Object.entries(skillOutfits);
  assert.deepEqual(Object.fromEntries(outfits), {
    Fishing: 'anglers-outfit', Woodcutting: 'lumberjack-outfit', Mining: 'prospector-kit',
    Firemaking: 'pyromancer-outfit', Construction: 'carpenters-outfit',
  });
  for (const [skill, outfit] of outfits) {
    for (const definition of methods) {
      const base = resolveMethod(definition, []);
      const method = resolveMethod(definition, [outfit]);
      const applies = definition.skill === skill && definition.id !== 'minnows' && base.xp.perHour > 0;
      assert.equal(method.xp.perHour, applies ? Math.round(base.xp.perHour * 1.025) : base.xp.perHour, `${outfit} on ${definition.id}`);
      if (applies) assert.deepEqual(method.gear, [outfit]);
      assert.equal(method.level, base.level, `${outfit} keeps the level of ${definition.id}`);
    }
  }
  assert.equal(resolve('minnows', allGearIds).xp.perHour, find('minnows').xp.perHour);
  // The outfit stacks with other gear in the same row.
  const sharks = resolve('sharks', allGearIds);
  assert.deepEqual(sharks.gear, ['fish-barrel', 'crystal-harpoon', 'anglers-outfit']);
  assert.equal(sharks.xp.perHour, Math.round(resolve('sharks', ['fish-barrel', 'crystal-harpoon']).xp.perHour * 1.025));
  assert.deepEqual(resolve('lobsters', allGearIds).gear, ['fish-barrel', 'anglers-outfit']);
});

test('every gear option changes at least one row', () => {
  const used = new Set();
  for (const gear of [allGearIds, without('crystal-harpoon'), without('alchemists-amulet')]) {
    for (const method of resolveMethods(methods, gear)) for (const id of method.gear ?? []) used.add(id);
  }
  assert.deepEqual(allGearIds.filter(id => !used.has(id)), []);
});

test('saved gear keeps unticked items unticked and ticks options added later', () => {
  const legacy = ['fish-barrel', 'amulet-of-chemistry', 'alchemists-amulet', 'prescription-goggles', 'reagent-pouch'];
  const added = defaultGearIds.filter(id => !legacy.includes(id));
  assert.deepEqual(defaultGearIds, without('crystal-harpoon'), 'Only the Crystal harpoon starts unticked');
  assert.deepEqual(readOwnedGear(null), defaultGearIds, 'A new visitor gets the default gear');
  assert.deepEqual(readOwnedGear('fish-barrel'), defaultGearIds);
  assert.deepEqual(readOwnedGear({ version: 3 }), defaultGearIds);
  // The old format listed owned gear out of the first five options.
  assert.deepEqual(readOwnedGear([]), added, 'A returning player who unticked everything gets only the new options ticked');
  assert.deepEqual(readOwnedGear(legacy), defaultGearIds);
  assert.deepEqual(readOwnedGear(['reagent-pouch', 'dragon-pickaxe', 'fish-barrel']),
    defaultGearIds.filter(id => !['amulet-of-chemistry', 'alchemists-amulet', 'prescription-goggles'].includes(id)));
  // The new format stores what is not owned.
  const owned = without('log-basket', 'fish-barrel');
  const stored = storeOwnedGear(owned);
  assert.deepEqual(stored, { version: 2, notOwned: ['fish-barrel', 'log-basket'] });
  assert.deepEqual(readOwnedGear(JSON.parse(JSON.stringify(stored))), owned);
  assert.deepEqual(readOwnedGear({ version: 2, notOwned: ['log-basket', 'dragon-pickaxe'] }), without('log-basket'), 'Unknown IDs are ignored');
  assert.deepEqual(readOwnedGear(storeOwnedGear([])), []);
  assert.deepEqual(readOwnedGear(storeOwnedGear(allGearIds)), allGearIds, 'A ticked Crystal harpoon stays ticked');
});

test('gear models in methods.json are well formed', () => {
  const gearIds = new Set(allGearIds);
  for (const method of methods) {
    const model = method.gearModel;
    if (!model) continue;
    if (model.trip) {
      const { trip } = model;
      assert.ok((trip.bankSeconds === undefined) !== (trip.gatherPerHour === undefined), `${method.id}: give the bank trip or the gather rate`);
      for (const id of trip.gear) assert.ok(gearIds.has(id), `${method.id} uses unknown gear ${id}`);
      for (const id of trip.itemIds) assert.ok(amount(method, id) > 0, `${method.id} trip item ${id}`);
      const baseRate = trip.itemIds.reduce((sum, id) => sum + amount(method, id), 0);
      if (trip.gatherPerHour !== undefined) assert.ok(trip.gatherPerHour > baseRate, `${method.id}: banking takes time`);
      else assert.ok(trip.bankSeconds > 0 && trip.bankSeconds / 3600 < trip.capacity / baseRate, `${method.id}: the bank trip fits in a trip`);
      if (trip.itemXp) {
        assert.equal(trip.itemXp.length, trip.itemIds.length);
        close(trip.itemIds.reduce((sum, id, index) => sum + amount(method, id) * trip.itemXp[index], 0), method.xp.perHour, `${method.id} XP`);
      }
      if (trip.catchCharts) assert.equal(trip.catchCharts.length, trip.itemIds.length);
    }
    if (model.burn) {
      assert.equal(method.skill, 'Cooking');
      assert.equal(model.burn.location, 'Range');
      assert.equal(method.outputs.length, 1);
    }
  }
});
