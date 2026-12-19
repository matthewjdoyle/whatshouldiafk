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
