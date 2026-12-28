import type { Method } from '../calculations/profit';
import { depthCaution, depthWarning } from '../calculations/marketDepth.ts';

export function getMethodIconUrl(method: Method): string | undefined {
  if (method.iconUrl) return method.iconUrl;
  const item = method.outputs[0] ?? method.inputs[0];
  return item ? `https://static.runelite.net/cache/item/icon/${item.id}.png` : undefined;
}

export function formatAfk(seconds: number): string {
  if (seconds >= 60) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

export function formatDepthShare(share: number): string {
  if (!Number.isFinite(share)) return 'No trades';
  const percent = share * 100;
  if (percent < 0.1) return '<0.1%';
  if (percent < 10) return `${percent.toFixed(1)}%`;
  return `${Math.round(percent).toLocaleString()}%`;
}

export function getDepthBand(share: number) {
  if (share >= depthWarning) return { label: 'Thin market', color: 'text-loss' };
  if (share >= depthCaution) return { label: 'Moderate', color: 'text-caution' };
  return { label: 'Deep market', color: 'text-main' };
}

export const highAlchIconUrl = 'https://oldschool.runescape.wiki/images/High_Level_Alchemy.png';

/** Hover text for an alched output, comparing it with the GE price it would otherwise fetch. */
export function describeAlchedPrice(geNetPrice: number | null | undefined): string {
  return geNetPrice === null || geNetPrice === undefined
    ? 'High alch value. No GE price to compare.'
    : `High alch value. Sells for ${geNetPrice.toLocaleString()} gp on the GE after tax.`;
}

/** Whole gp. Untradeable items are priced per unit of an exchange, so their prices can be fractional. */
export function formatItemPrice(price: number): string {
  return Math.round(price).toLocaleString();
}

export async function openExternalUrl(url: string) {
  try {
    const { open } = await import('@tauri-apps/plugin-shell');
    await open(url);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
