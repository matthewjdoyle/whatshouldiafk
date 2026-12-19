import type { ItemMapping, PricedItem } from './profit.ts';

/** Units traded per item over the last 24 hours, keyed by item ID. */
export type Volumes = Record<string, number>;

// Coins and platinum tokens are never sold on the GE.
const currencyIds = new Set([995, 13204]);
// An output worth less than this share of the method's output value doesn't set its depth.
const majorValueShare = 0.1;

/** One hour of output at or above these shares of daily volume gets a caution or warning. */
export const depthCaution = 0.01;
export const depthWarning = 0.1;

export interface OutputDepth {
  id: number;
  name: string;
  amountPerHour: number;
  dailyVolume: number;
  /** One hour of output as a fraction of daily volume. Infinity when nothing traded. */
  share: number;
}

export interface MarketDepth {
  /** The limiting output's share, which is the method's market depth. */
  share: number;
  limitingItemId: number;
  outputs: OutputDepth[];
}

/**
 * Compares a method's hourly output with each item's daily GE volume.
 * The method's depth is the highest share among outputs that carry at least
 * 10% of its output value, so a rare low-value drop doesn't define it.
 */
export function getMarketDepth(
  itemPrices: readonly PricedItem[],
  volumes: Volumes | null,
  mapping: Record<string, ItemMapping>,
): MarketDepth | null {
  if (!volumes) return null;
  const outputs: (OutputDepth & { value: number })[] = [];
  for (const item of itemPrices) {
    // Alched outputs never reach the GE.
    if (item.isInput || item.alch || item.amountPerHour <= 0 || currencyIds.has(item.id)) continue;
    // The volume feed omits items with no trades. The mapping tells those apart from untradeable items.
    const dailyVolume = volumes[item.id] ?? (mapping[item.id] ? 0 : undefined);
    if (dailyVolume === undefined) continue;
    outputs.push({
      id: item.id,
      name: item.name,
      amountPerHour: item.amountPerHour,
      dailyVolume,
      share: dailyVolume > 0 ? item.amountPerHour / dailyVolume : Infinity,
      value: (item.price ?? 0) * item.amountPerHour,
    });
  }
  if (outputs.length === 0) return null;

  const totalValue = outputs.reduce((sum, output) => sum + output.value, 0);
  const major = totalValue > 0 ? outputs.filter(output => output.value / totalValue >= majorValueShare) : outputs;
  const limiting = major.reduce((worst, output) => (output.share > worst.share ? output : worst));
  return {
    share: limiting.share,
    limitingItemId: limiting.id,
    outputs: outputs
      .map(({ value: _value, ...output }) => output)
      .sort((a, b) => b.share - a.share),
  };
}
