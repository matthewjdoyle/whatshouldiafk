// Smell test for a GE-volume "implied player-hours" metric.
//
// For each method, picks its signature output (the output worth the most gp/hr),
// then divides that item's daily GE volume by the method's output per hour.
// Daily volume is the OSRS Wiki's 24-hour insta-buy plus insta-sell count, which tracks
// the official Jagex 7-day average closely (median ratio 0.93 in a December 2026 recheck).
// This tells you how many hours of the method per day the market could be absorbing
// if this method were the item's only source. It is an upper bound, not a player count.
//
// Usage: node --experimental-strip-types scripts/volume-smell-test.mjs [--all] [--json out.json]
//   --all   list every tradeable output, not just each method's signature output
//   --json  also write the rows to a JSON file

import { readFile, writeFile } from 'node:fs/promises';
import { allGearIds, resolveMethod } from '../src/calculations/gear.ts';

const userAgent = 'osrs-afk-optimiser/1.0.0 (contact: github.com/matthewjdoyle)';
const wikiBase = 'https://prices.runescape.wiki/api/v1/osrs';
const untraded = new Set([995, 13204]); // coins, platinum tokens

const args = process.argv.slice(2);
const showAll = args.includes('--all');
const jsonIndex = args.indexOf('--json');
const jsonPath = jsonIndex >= 0 ? args[jsonIndex + 1] : null;

async function getJson(url) {
  const response = await fetch(url, { headers: { 'User-Agent': userAgent } });
  if (!response.ok) throw new Error(`${url} -> ${response.status}`);
  return response.json();
}

const methods = JSON.parse(await readFile(new URL('../src/data/methods.json', import.meta.url), 'utf8'));

// The output rate with every gear option owned, so the range covers base gear and best gear.
// Null when gear doesn't change the rate.
function bestVariantRate(method, itemId) {
  const best = resolveMethod(method, allGearIds)?.outputs.find(o => o.id === itemId)?.amountPerHour;
  const base = resolveMethod(method, [])?.outputs.find(o => o.id === itemId)?.amountPerHour;
  return best !== undefined && best !== base ? best : null;
}

const [wiki24h, mapping] = await Promise.all([
  getJson(`${wikiBase}/24h`),
  getJson(`${wikiBase}/mapping`),
]);
const names = Object.fromEntries(mapping.map(item => [item.id, item.name]));

// Which methods share each output, so a shared item's volume is not read as one method's.
const producers = {};
for (const method of methods) {
  for (const output of method.outputs) (producers[output.id] ??= new Set()).add(method.id);
}

const rows = [];
for (const method of methods) {
  const candidates = method.outputs
    .filter(o => !untraded.has(o.id) && o.amountPerHour > 0 && names[o.id] !== undefined)
    .map(o => {
      const wiki = wiki24h.data[o.id] ?? {};
      const price = wiki.avgLowPrice ?? wiki.avgHighPrice ?? 0;
      return { ...o, price, gpPerHour: price * o.amountPerHour, wiki };
    })
    .sort((a, b) => b.gpPerHour - a.gpPerHour);
  if (candidates.length === 0) {
    rows.push({ method: method.id, item: '(no tradeable output)' });
    continue;
  }
  for (const output of showAll ? candidates : candidates.slice(0, 1)) {
    // The 24h feed omits mapped items with no trades, so a missing entry means zero volume.
    const dailyVolume = (output.wiki.highPriceVolume ?? 0) + (output.wiki.lowPriceVolume ?? 0);
    const bestRate = bestVariantRate(method, output.id);
    rows.push({
      method: method.id,
      item: names[output.id] ?? output.name,
      perHour: output.amountPerHour,
      gpPerHour: output.gpPerHour,
      bestPerHour: bestRate,
      dailyVolume,
      sellSideShare: dailyVolume > 0 ? (output.wiki.lowPriceVolume ?? 0) / dailyVolume : null,
      impliedHours: dailyVolume / output.amountPerHour,
      impliedHoursBest: bestRate === null ? null : dailyVolume / bestRate,
      hourShareOfVolume: dailyVolume > 0 ? output.amountPerHour / dailyVolume : Infinity,
      sharedWith: [...producers[output.id]].filter(id => id !== method.id),
    });
  }
}

rows.sort((a, b) => (b.impliedHours ?? -1) - (a.impliedHours ?? -1));

const compact = n => {
  if (n === null || n === undefined) return '-';
  const abs = Math.abs(n);
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)}m`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return abs >= 10 ? n.toFixed(0) : n.toFixed(1);
};
const pct = n => {
  if (n === null || n === undefined) return '-';
  return Number.isFinite(n) ? `${(n * 100).toFixed(n < 0.001 ? 3 : 1)}%` : 'no trades';
};

const table = rows.map(r => ({
  method: r.method,
  item: r.item,
  '/hr': compact(r.perHour),
  'vol/24h': compact(r.dailyVolume),
  'sell side': pct(r.sellSideShare),
  'implied hrs/day': r.impliedHoursBest != null
    ? `${compact(r.impliedHoursBest)}-${compact(r.impliedHours)}`
    : compact(r.impliedHours),
  '≈24/7 players': compact(r.impliedHours == null ? null : r.impliedHours / 24),
  '1hr of vol': pct(r.hourShareOfVolume),
  'shared with': r.sharedWith?.length ? `${r.sharedWith.length} other` : '',
}));

const columns = Object.keys(table.find(row => Object.keys(row).length > 2) ?? table[0]);
const widths = columns.map(c => Math.max(c.length, ...table.map(row => String(row[c] ?? '').length)));
const line = values => values.map((v, i) => String(v ?? '').padEnd(widths[i])).join('  ');
console.log(line(columns));
console.log(line(widths.map(w => '-'.repeat(w))));
for (const row of table) console.log(line(columns.map(c => row[c])));
console.log(`\n${rows.length} rows. Volumes are the Wiki's last 24 hours; an "implied hrs/day" range runs best gear to base gear.`);

if (jsonPath) {
  await writeFile(jsonPath, JSON.stringify(rows, null, 2));
  console.log(`Wrote ${jsonPath}`);
}
