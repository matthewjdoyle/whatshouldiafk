/**
 * Untradeable items valued through the GE items they exchange for. Each exchange lists the
 * expected GE items it gives, so a bag of random gems is worth its average contents.
 * Sources and assumptions are in docs/conversions.md.
 */

export interface ExchangeItem {
  id: number;
  name: string;
  /** Expected number of this item per exchange. */
  amount: number;
}

export interface Exchange {
  /** What the exchange buys, shown in the economics breakdown. */
  label: string;
  /** Units of the untradeable item spent per exchange, or gained per exchange for inputs. */
  units: number;
  items: readonly ExchangeItem[];
}

export interface UntradeableItem {
  name: string;
  /** For outputs, the best exchange sets the value. For inputs, the cheapest one sets the cost. */
  exchanges: readonly Exchange[];
}

/** A bag full of gems holds 40 noted uncut gems, rolled at 100/69/24/6/1 in 200, plus onyx at 1 in 100,000,000. */
const gemBag: readonly ExchangeItem[] = [
  { id: 1623, name: 'Uncut sapphire', amount: 40 * 100 / 200 },
  { id: 1621, name: 'Uncut emerald', amount: 40 * 69 / 200 },
  { id: 1619, name: 'Uncut ruby', amount: 40 * 24 / 200 },
  { id: 1617, name: 'Uncut diamond', amount: 40 * 6 / 200 },
  { id: 1631, name: 'Uncut dragonstone', amount: 40 * 1 / 200 },
  { id: 6571, name: 'Uncut onyx', amount: 40 / 100_000_000 },
];
/** A soft clay pack holds 100 noted soft clay. */
const softClayPack: readonly ExchangeItem[] = [{ id: 1761, name: 'Soft clay', amount: 100 }];

export const untradeableItems: ReadonlyMap<number, UntradeableItem> = new Map<number, UntradeableItem>([
  // Prospector Percy's Nugget Shop, Motherlode Mine.
  [12012, { name: 'Golden nugget', exchanges: [
    { label: 'Soft clay pack', units: 10, items: softClayPack },
    { label: 'Bag full of gems', units: 40, items: gemBag },
  ] }],
  // Dusuri's Star Shop, Falador.
  [25527, { name: 'Stardust', exchanges: [
    { label: 'Soft clay pack', units: 150, items: softClayPack },
    { label: 'Bag full of gems', units: 300, items: gemBag },
  ] }],
  // The TzHaar gem stores sell uncut onyx for 300,000 Tokkul, or 260,000 with Karamja gloves. The full price is used.
  [6529, { name: 'Tokkul', exchanges: [
    { label: 'Uncut onyx', units: 300_000, items: [{ id: 6571, name: 'Uncut onyx', amount: 1 }] },
  ] }],
  // Amrod in Prifddinas gives shards for crystal seeds, so buying seeds is the way to buy shards.
  [23962, { name: 'Crystal shard', exchanges: [
    { label: 'Crystal weapon seed', units: 10, items: [{ id: 4207, name: 'Crystal weapon seed', amount: 1 }] },
    { label: 'Enhanced crystal teleport seed', units: 150, items: [{ id: 23959, name: 'Enhanced crystal teleport seed', amount: 1 }] },
    { label: 'Crystal armour seed', units: 250, items: [{ id: 23956, name: 'Crystal armour seed', amount: 1 }] },
  ] }],
]);

export interface ExchangeValue {
  /** GP per unit of the untradeable item. */
  price: number;
  exchange: Exchange;
}

/**
 * Values one unit of an untradeable item. `priceOf` gives an exchange item's GE price
 * (after tax for outputs), or null when it has no quote. Exchanges with an unpriced item are skipped.
 */
export function valueUntradeable(id: number, isInput: boolean, priceOf: (id: number) => number | null): ExchangeValue | null {
  const item = untradeableItems.get(id);
  if (!item) return null;
  let best: ExchangeValue | null = null;
  for (const exchange of item.exchanges) {
    let total = 0;
    for (const part of exchange.items) {
      const price = priceOf(part.id);
      if (price === null) { total = NaN; break; }
      total += price * part.amount;
    }
    if (Number.isNaN(total)) continue;
    const price = total / exchange.units;
    if (!best || (isInput ? price < best.price : price > best.price)) best = { price, exchange };
  }
  return best;
}

export function describeExchange({ exchange, price }: ExchangeValue, isInput: boolean): string {
  const shown = exchange.items.filter(item => item.amount >= 0.01);
  const contents = shown.length === 1 && shown[0].name === exchange.label
    ? exchange.label
    : `${exchange.label} (${shown.map(item => `${+item.amount.toFixed(2)} ${item.name.toLowerCase()}`).join(', ')})`;
  const each = `${Math.round(price).toLocaleString()} gp each`;
  return isInput
    ? `Untradeable. Priced as 1 ${contents} from the GE per ${exchange.units.toLocaleString()}, the cheapest source: ${each}.`
    : `Untradeable. Valued as 1 ${contents} per ${exchange.units.toLocaleString()}, sold on the GE after tax: ${each}.`;
}
