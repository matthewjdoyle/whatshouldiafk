import type { SkillName } from '../player/profile.ts';
import type { GearId } from './gear.ts';
import { getMarketDepth, type MarketDepth, type Volumes } from './marketDepth.ts';
import { getAlchItem, natureRune } from './alching.ts';
import { describeExchange, untradeableItems, valueUntradeable } from './conversions.ts';

export interface ItemRate {
  id: number;
  name: string;
  amountPerHour: number;
}

export interface MethodAfk {
  typicalSeconds: number;
  maximumSeconds?: number;
  interactionsPerHour: number;
  bankingComplexity: string;
}

export interface MethodSource {
  label: string;
  url: string;
}

export interface Method {
  id: string;
  name: string;
  skill: string;
  level: number;
  iconUrl?: string;
  afk: MethodAfk;
  xp: { perHour: number };
  inputs: ItemRate[];
  outputs: ItemRate[];
  requirements: string[];
  additionalSkillRequirements?: Partial<Record<SkillName, number>>;
  /** Setup assumptions and calculation notes shown next to this method's numbers. */
  notes?: string;
  /** Optional reference link backing this method's rates. */
  source?: MethodSource;
  /**
   * The gear a resolved row's numbers assume, hand-written variant first. Absent when none is used.
   * Gear never changes `id`, which stays the methods.json row's ID.
   */
  gear?: GearId[];
}

export interface ItemPrice {
  high: number | null;
  highTime?: number | null;
  low: number | null;
  lowTime?: number | null;
}

export interface ItemMapping {
  id: number;
  name: string;
  limit?: number;
  value?: number;
  members?: boolean;
}

export function geTax(price: number, exempt: boolean = false): number {
  if (exempt) return 0;
  return Math.min(Math.floor(price * 0.02), 5_000_000);
}

export interface PricedItem {
  id: number;
  name: string;
  isInput: boolean;
  amountPerHour: number;
  price: number | null;
  tax: number;
  limit?: number;
  /** Marks an output valued at its high alch price, or the nature runes those casts use. */
  alch?: boolean;
  /** For an alched output, the GE sell price after tax it would otherwise fetch. */
  geNetPrice?: number | null;
  /** For an untradeable item, how its price was worked out from the GE items it exchanges for. */
  exchange?: string;
}

export interface MethodResult {
  method: Method;
  profitPerHour: number | null;
  revenuePerHour: number | null;
  costPerHour: number | null;
  inputVolumeSustain: number | null;
  marketDepth: MarketDepth | null;
  itemPrices: PricedItem[];
}

export function isUsableQuote(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function isMissingPrice(item: PricedItem): boolean {
  return item.amountPerHour !== 0 && item.price === null;
}

export function hasConfirmedProfit(result: MethodResult): boolean {
  return result.profitPerHour !== null && result.profitPerHour > 0;
}

export function getGpPerXp(result: MethodResult): number | null {
  const { method, profitPerHour } = result;
  return profitPerHour !== null && method.xp.perHour > 0 ? profitPerHour / method.xp.perHour : null;
}

function getItemPrice(id: number, quote: ItemPrice | undefined, isInput: boolean): number | null {
  if (id === 995) return 1;
  if (id === 13204) return 1000;
  const preferred = isInput ? quote?.high : quote?.low;
  const fallback = isInput ? quote?.low : quote?.high;
  if (isUsableQuote(preferred)) return preferred;
  return isUsableQuote(fallback) ? fallback : null;
}

export interface CalculateOptions {
  /** Value the outputs listed in `alchItems` at their high alch price, less a nature rune each. */
  highAlch?: boolean;
}

export function calculateMethod(
  method: Method,
  prices: Record<string, ItemPrice>,
  mapping: Record<string, ItemMapping>,
  volumes: Volumes | null = null,
  options: CalculateOptions = {},
): MethodResult {
  let cost = 0;
  let revenue = 0;
  let minSustain: number | null = null;
  const inputPrices: PricedItem[] = [];
  const outputPrices: PricedItem[] = [];

  // Untradeable items cost the cheapest way to buy them, and are worth the best way to spend them.
  const buyPriceOf = (id: number) => getItemPrice(id, prices[id], true);
  const sellNetOf = (id: number) => {
    const price = getItemPrice(id, prices[id], false);
    return price === null ? null : price - geTax(price);
  };
  const exchangeFor = (item: ItemRate, isInput: boolean) => {
    if (!untradeableItems.has(item.id)) return null;
    const value = valueUntradeable(item.id, isInput, isInput ? buyPriceOf : sellNetOf);
    return value && { price: value.price, exchange: describeExchange(value, isInput) };
  };

  function addInput(item: ItemRate, alch: boolean) {
    const exchanged = exchangeFor(item, true);
    const buyPrice = exchanged?.price ?? getItemPrice(item.id, prices[item.id], true);
    if (buyPrice !== null) cost += buyPrice * item.amountPerHour;

    const mapData = mapping[item.id.toString()];
    inputPrices.push({
      id: item.id, name: item.name, isInput: true, amountPerHour: item.amountPerHour, price: buyPrice, tax: 0, limit: mapData?.limit,
      ...(alch ? { alch } : {}), ...(exchanged ? { exchange: exchanged.exchange } : {}),
    });

    if (mapData && mapData.limit) {
      const sustain = mapData.limit / item.amountPerHour;
      if (minSustain === null || sustain < minSustain) {
        minSustain = sustain;
      }
    }
  }

  for (const input of method.inputs) addInput(input, false);

  let alchCasts = 0;
  for (const output of method.outputs) {
    const sellPrice = getItemPrice(output.id, prices[output.id], false);
    const tax = sellPrice === null ? 0 : geTax(sellPrice, output.id === 995 || output.id === 13204);
    const mapData = mapping[output.id.toString()];
    const alchItem = options.highAlch ? getAlchItem(output.id, method) : undefined;

    if (alchItem) {
      alchCasts += output.amountPerHour;
      revenue += alchItem.highAlch * output.amountPerHour;
      outputPrices.push({
        id: output.id, name: output.name, isInput: false, amountPerHour: output.amountPerHour,
        price: alchItem.highAlch, tax: 0, limit: mapData?.limit, alch: true,
        geNetPrice: sellPrice === null ? null : sellPrice - tax,
      });
      continue;
    }

    const exchanged = exchangeFor(output, false);
    if (exchanged) {
      // The value is already after GE tax on the items it exchanges for.
      revenue += exchanged.price * output.amountPerHour;
      outputPrices.push({ id: output.id, name: output.name, isInput: false, amountPerHour: output.amountPerHour, price: exchanged.price, tax: 0, exchange: exchanged.exchange });
      continue;
    }

    if (sellPrice !== null) revenue += (sellPrice - tax) * output.amountPerHour;
    outputPrices.push({ id: output.id, name: output.name, isInput: false, amountPerHour: output.amountPerHour, price: sellPrice, tax: tax, limit: mapData?.limit });
  }

  // One nature rune per cast, listed after the method's own inputs.
  if (alchCasts > 0) addInput({ ...natureRune, amountPerHour: alchCasts }, true);

  const itemPrices = [...inputPrices, ...outputPrices];
  const costPerHour = itemPrices.some(item => item.isInput && isMissingPrice(item)) ? null : cost;
  const revenuePerHour = itemPrices.some(item => !item.isInput && isMissingPrice(item)) ? null : revenue;
  return {
    method,
    profitPerHour: costPerHour === null || revenuePerHour === null ? null : revenuePerHour - costPerHour,
    revenuePerHour,
    costPerHour,
    inputVolumeSustain: minSustain,
    marketDepth: getMarketDepth(itemPrices, volumes, mapping),
    itemPrices,
  };
}

export function formatGp(amount: number): string {
  const isNeg = amount < 0;
  const abs = Math.abs(amount);
  let val = '';
  if (abs >= 1_000_000) {
    val = (abs / 1_000_000).toFixed(2) + 'm';
  } else if (abs >= 1000) {
    val = (abs / 1000).toFixed(0) + 'k';
  } else {
    val = abs.toString();
  }
  return isNeg ? '-' + val : '+' + val;
}
