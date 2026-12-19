// Checks the High alch list in src/calculations/alching.ts against live OSRS Wiki prices.
//
// 1. Every listed alch value must match the Wiki mapping's `highalch`. A mismatch fails the run.
// 2. Listed `below-ge` items that now sell for more on the GE are reported for review.
// 3. Method outputs missing from the list that alch for at least 5% more than they sell for
//    are reported as candidates.
//
// "Net alch" is the alch value less one nature rune at its instant-buy price. "Net GE" is the
// instant-sell price less GE tax. One snapshot can be noisy, so check a candidate over a few
// days before adding or removing it.
//
// Usage: npm run check-alch

import { readFile } from 'node:fs/promises';
import { alchItems, getAlchItem, natureRune } from '../src/calculations/alching.ts';
import { geTax } from '../src/calculations/profit.ts';

const userAgent = 'osrs-afk-optimiser/1.0.0 (contact: github.com/matthewjdoyle)';
const wikiBase = 'https://prices.runescape.wiki/api/v1/osrs';
const currencyIds = new Set([995, 13204]);
const candidateMargin = 0.05;

async function getJson(url) {
  const response = await fetch(url, { headers: { 'User-Agent': userAgent } });
  if (!response.ok) throw new Error(`${url} -> ${response.status}`);
  return response.json();
}

const methods = JSON.parse(await readFile(new URL('../src/data/methods.json', import.meta.url), 'utf8'));
const [mappingList, latest] = await Promise.all([getJson(`${wikiBase}/mapping`), getJson(`${wikiBase}/latest`)]);
const mapping = new Map(mappingList.map(item => [item.id, item]));
const prices = latest.data;

const naturePrice = prices[natureRune.id]?.high ?? prices[natureRune.id]?.low;
if (!naturePrice) throw new Error('No live nature rune price');
console.log(`Nature rune: ${naturePrice.toLocaleString()} gp\n`);

function netGe(id) {
  const sell = prices[id]?.low ?? prices[id]?.high;
  return sell ? sell - geTax(sell) : null;
}

const percent = (value, base) => `${value >= 0 ? '+' : ''}${Math.round(100 * value / base)}%`;
const row = cells => cells.map(([text, width]) => (typeof text === 'number' ? text.toLocaleString().padStart(width) : String(text).padEnd(width))).join(' ');

// 1 and 2: the listed items.
let mismatches = 0;
const overpriced = [];
for (const [id, item] of alchItems) {
  const mapped = mapping.get(id);
  if (!mapped) {
    console.log(`MISSING  ${id} ${item.name} is not in the Wiki mapping`);
    mismatches += 1;
    continue;
  }
  if (mapped.highalch !== item.highAlch || mapped.name !== item.name) {
    console.log(`MISMATCH ${id} listed as ${item.name} at ${item.highAlch}, Wiki has ${mapped.name} at ${mapped.highalch}`);
    mismatches += 1;
  }
  const ge = netGe(id);
  const alch = item.highAlch - naturePrice;
  if (item.reason === 'below-ge' && ge !== null && ge > alch) overpriced.push({ id, name: item.name, ge, alch });
}
console.log(mismatches === 0 ? `All ${alchItems.size} listed alch values match the Wiki.` : `${mismatches} listed item(s) need fixing.`);

console.log('\nListed below-ge items that now sell for more on the GE:');
if (overpriced.length === 0) console.log('  none');
for (const { id, name, ge, alch } of overpriced) {
  console.log('  ' + row([[String(id), 6], [name, 28], [`GE ${ge.toLocaleString()}`, 12], [`alch ${alch.toLocaleString()}`, 12], [percent(alch - ge, ge), 6]]));
}

// 3: unlisted outputs that alching would beat.
const candidates = new Map();
for (const method of methods) {
  const outputs = [method.outputs, ...(method.variants ?? []).map(variant => variant.outputs ?? [])].flat();
  for (const output of outputs) {
    if (currencyIds.has(output.id) || getAlchItem(output.id, method)) continue;
    const highAlch = mapping.get(output.id)?.highalch;
    const ge = netGe(output.id);
    if (!highAlch || ge === null) continue;
    const alch = highAlch - naturePrice;
    if (alch <= ge * (1 + candidateMargin)) continue;
    const entry = candidates.get(output.id) ?? { name: output.name, highAlch, ge, alch, methods: new Set() };
    entry.methods.add(method.id);
    candidates.set(output.id, entry);
  }
}
console.log(`\nUnlisted outputs where alching beats the GE by ${candidateMargin * 100}% or more:`);
if (candidates.size === 0) console.log('  none');
for (const [id, { name, highAlch, ge, alch, methods: where }] of [...candidates].sort((a, b) => (b[1].alch - b[1].ge) / b[1].ge - (a[1].alch - a[1].ge) / a[1].ge)) {
  console.log('  ' + row([[String(id), 6], [name, 28], [`GE ${ge.toLocaleString()}`, 12], [`alch ${alch.toLocaleString()}`, 12], [percent(alch - ge, ge), 6], [`highAlch ${highAlch}`, 15], [[...where].join(', '), 0]]));
}

if (mismatches > 0) process.exitCode = 1;
