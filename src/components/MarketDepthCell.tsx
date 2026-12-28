import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import type { MarketDepth } from '../calculations/marketDepth';
import { formatDepthShare, getDepthBand } from './methodPresentation';
import { useHoverPopout } from './useHoverPopout';

const popoutWidth = 320;

function formatCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}m`;
  if (count >= 10_000) return `${(count / 1000).toFixed(0)}k`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return count >= 10 ? Math.round(count).toLocaleString() : count.toFixed(1).replace(/\.0$/, '');
}

interface Props {
  depth: MarketDepth | null;
  available: boolean;
  /** Some outputs are alched, so they are left out of the depth. */
  alched?: boolean;
}

const MarketDepthCell: React.FC<Props> = ({ depth, available, alched = false }) => {
  const { isOpen, triggerRef, open, scheduleClose, close, style, above } = useHoverPopout<HTMLButtonElement>(popoutWidth);
  const popoutId = useId();

  if (!depth) {
    // Volumes loaded, but alching left no output to sell on the GE.
    if (alched && available) return <span className="text-muted" title="Every output is alched, so none is sold on the GE.">Alched</span>;
    return <span className="text-muted">{available ? '-' : 'Unavailable'}</span>;
  }

  const band = getDepthBand(depth.share);
  const shareText = formatDepthShare(depth.share);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={open}
        onMouseLeave={scheduleClose}
        onFocus={open}
        onBlur={close}
        onKeyDown={event => { if (event.key === 'Escape') close(); }}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? popoutId : undefined}
        aria-label={`Market depth ${shareText}, ${band.label.toLowerCase()}`}
        className="text-left cursor-help bg-transparent border-none p-0 focus-visible:outline-2 focus-visible:outline-accent rounded"
      >
        <span className={`font-medium ${band.color}`}>{shareText}</span>
      </button>

      {isOpen && createPortal(
        <div style={style} className={above ? 'pb-2' : 'pt-2'} onMouseEnter={open} onMouseLeave={scheduleClose}>
          <div id={popoutId} role="tooltip" className="w-full p-3 bg-surface border border-border-main rounded shadow-xl text-xs whitespace-normal">
            <div className="mb-2 pb-1 border-b border-border-main flex justify-between items-end gap-2">
              <span className="text-sm font-medium text-main">Market depth</span>
              <span className="text-muted">1 hr of output vs 24h GE volume</span>
            </div>
            <div className="flex gap-2 text-muted mb-1">
              <span className="flex-1">Item</span>
              <span className="w-12 text-right">Per hr</span>
              <span className="w-14 text-right">24h vol</span>
              <span className="w-14 text-right">Share</span>
            </div>
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {depth.outputs.map(output => {
                const limiting = output.id === depth.limitingItemId;
                return (
                  <div key={output.id} className={`flex gap-2 items-center ${limiting ? 'text-main font-medium' : 'text-sub'}`}>
                    <span className="flex-1 truncate" title={output.name}>{output.name}</span>
                    <span className="w-12 text-right">{formatCount(output.amountPerHour)}</span>
                    <span className="w-14 text-right">{formatCount(output.dailyVolume)}</span>
                    <span className={`w-14 text-right ${getDepthBand(output.share).color}`}>{formatDepthShare(output.share)}</span>
                  </div>
                );
              })}
            </div>
            {alched && <p className="mt-2 pt-1 border-t border-border-main text-muted">Alched items are left out.</p>}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

/** Sortable column heading with a short explanation on hover. */
export const MarketDepthHeader: React.FC<{ onSort: () => void; children: React.ReactNode }> = ({ onSort, children }) => {
  const { isOpen, triggerRef, open, close, style, above } = useHoverPopout<HTMLTableCellElement>(256);
  const tooltipId = useId();

  return (
    <th
      ref={triggerRef}
      className="p-4 font-medium cursor-pointer hover:text-accent select-none"
      onClick={onSort}
      onMouseEnter={open}
      onMouseLeave={close}
      aria-describedby={isOpen ? tooltipId : undefined}
    >
      {children}
      {isOpen && createPortal(
        <div style={style} className={`${above ? 'pb-2' : 'pt-2'} pointer-events-none`}>
          <div id={tooltipId} role="tooltip" className="w-full p-2 bg-surface border border-border-main rounded shadow-xl text-xs font-normal text-sub whitespace-normal">
            One hour of this method's output as a share of the item's GE trades in the last 24 hours.
            Higher means selling can push the price down.
          </div>
        </div>,
        document.body,
      )}
    </th>
  );
};

export default MarketDepthCell;
