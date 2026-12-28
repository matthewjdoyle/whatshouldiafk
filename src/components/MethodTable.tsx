import React, { useState, useRef, useLayoutEffect, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import type { Method, MethodResult, PricedItem } from '../calculations/profit';
import { formatGp, getGpPerXp } from '../calculations/profit';
import { untradeableItems } from '../calculations/conversions';
import { ArrowUp, ArrowDown, Info } from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { describeAlchedPrice, formatAfk, formatItemPrice, getMethodIconUrl, highAlchIconUrl, openExternalUrl } from './methodPresentation';
import { useInteractivePopout } from './useHoverPopout';
import { MethodNotesContent } from './MethodNotes';
import MarketDepthCell, { MarketDepthHeader } from './MarketDepthCell';
import GearMark from './GearMark';

const AlchIcon: React.FC = () => (
  <>
    <img src={highAlchIconUrl} alt="" className="osrs-icon w-3.5 h-3.5 object-contain shrink-0" />
    <span className="sr-only">High alch </span>
  </>
);

function describeAlchItem(item: PricedItem): string {
  return item.isInput ? 'One nature rune per High Level Alchemy cast.' : describeAlchedPrice(item.geNetPrice);
}

const itemKey = (item: PricedItem) => `${item.isInput ? 'in' : 'out'}-${item.id}${item.alch ? '-alch' : ''}`;

interface SpecialEconomicsConfig {
  triggerLabel: string;
  tableTitle: string;
  actionsPerHour: number;
  volumeText: string;
  mode: 'loot' | 'cost';
}

function getSpecialEconomics(id: string): SpecialEconomicsConfig | null {
  switch (id) {
    case 'gemstone-crab':
      return { triggerLabel: 'Average Gem Loot', tableTitle: 'Gem table', actionsPerHour: 18, volumeText: '18 gem rolls / hr', mode: 'loot' };
    case 'infernal-eels':
      return { triggerLabel: 'Average Eel Loot', tableTitle: 'Eel table', actionsPerHour: 315, volumeText: '315 eels smashed / hr', mode: 'loot' };
    case 'motherlode-mine-upper':
      return { triggerLabel: 'Average Pay-dirt Loot', tableTitle: 'Pay-dirt table', actionsPerHour: 600, volumeText: '600 pay-dirts cleaned / hr', mode: 'loot' };
    case 'merchant-shipwrecks':
      return { triggerLabel: 'Average Salvage Loot', tableTitle: 'Salvage table', actionsPerHour: 280, volumeText: '280 salvage sorted / hr', mode: 'loot' };
    case 'fremennik-shipwrecks':
      return { triggerLabel: 'Average Salvage Loot', tableTitle: 'Salvage table', actionsPerHour: 310, volumeText: '310 salvage sorted / hr', mode: 'loot' };
    case 'mercenary-shipwrecks':
      return { triggerLabel: 'Average Salvage Loot', tableTitle: 'Salvage table', actionsPerHour: 315, volumeText: '315 salvage sorted / hr', mode: 'loot' };
    default:
      if (id.startsWith('plank-make-')) {
        return { triggerLabel: 'Cost Breakdown', tableTitle: 'Cost Breakdown', actionsPerHour: 960, volumeText: '960 casts / hr', mode: 'cost' };
      }
      return null;
  }
}

const MethodNoteButton: React.FC<{ method: Method }> = ({ method }) => {
  const { isOpen, triggerRef, popoutRef, openHover, scheduleCloseHover, togglePinned, style, above, maxHeight } = useInteractivePopout<HTMLButtonElement>(320);
  const popoutId = useId();

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Notes for ${method.name}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoutId : undefined}
        onPointerEnter={event => { if (event.pointerType !== 'touch') openHover(); }}
        onPointerLeave={scheduleCloseHover}
        onClick={togglePinned}
        className="inline-flex items-center justify-center align-middle ml-1.5 p-0.5 rounded text-muted hover:text-accent focus-visible:outline-2 focus-visible:outline-accent cursor-pointer bg-transparent border-none"
      >
        <Info aria-hidden="true" className="w-3.5 h-3.5" />
      </button>

      {isOpen && createPortal(
        <div
          style={style}
          className={above ? 'pb-2' : 'pt-2'}
          onPointerEnter={event => { if (event.pointerType !== 'touch') openHover(); }}
          onPointerLeave={scheduleCloseHover}
        >
          <div
            ref={popoutRef}
            id={popoutId}
            tabIndex={-1}
            role="region"
            aria-label={`Notes for ${method.name}`}
            data-method-notes={method.id}
            style={{ maxHeight }}
            className="custom-scrollbar w-full overflow-y-auto overscroll-contain p-3 bg-surface border border-border-main rounded shadow-xl whitespace-normal outline-none"
          >
            <div className="mb-1.5 pb-1 border-b border-border-main text-xs font-medium text-main">
              Method notes
            </div>
            <MethodNotesContent notes={method.notes} source={method.source} />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

const EconomicsCell: React.FC<{ result: MethodResult }> = ({ result }) => {
  const { isOpen, triggerRef, popoutRef, openHover, scheduleCloseHover, togglePinned, style, above, maxHeight } = useInteractivePopout<HTMLButtonElement>(320);
  const popoutId = useId();
  const special = getSpecialEconomics(result.method.id);

  if (!special) {
    // Amounts are shown per unit of the main ingredient. Crystal shards only recharge a tool, so they don't count.
    const baseInput = result.method.inputs.find(input => !untradeableItems.has(input.id)) ?? null;

    return (
      <>
        {result.itemPrices.map((ip) => {
          let prefix = '';
          let displayPrice = ip.price;
          
          if (baseInput && ip.amountPerHour > 0 && baseInput.amountPerHour > 0) {
            let ratio = ip.amountPerHour / baseInput.amountPerHour;

            if (result.method.gear?.includes('double-ammo-mould')) {
              if (ip.id === 2) ratio = 8; // 8x cannonballs
              if (ip.id === 2353) ratio = 2; // 2x bars per action
            }

            if (ratio > 1 && Math.abs(ratio - Math.round(ratio)) < 0.01) {
              const roundedRatio = Math.round(ratio);
              prefix = `${roundedRatio}x `;
              if (displayPrice !== null) displayPrice *= roundedRatio;
            }
          }

          return (
            <div key={itemKey(ip)} className="flex justify-between items-center w-40">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  const url = `https://secure.runescape.com/m=itemdb_oldschool/${encodeURIComponent(ip.name).replace(/%20/g, '+')}/viewitem?obj=${ip.id}`;
                  void openExternalUrl(url);
                }}
                className={`text-left cursor-pointer bg-transparent border-none p-0 ${ip.isInput ? 'text-loss-dim' : 'text-profit-dim'} hover:underline truncate mr-2`}
              >
                {prefix}{ip.name}
              </button>
              <span className="text-muted whitespace-nowrap inline-flex items-center gap-1" title={ip.exchange ?? (ip.alch ? describeAlchItem(ip) : undefined)}>
                {ip.alch && <AlchIcon />}
                {displayPrice === null ? 'Unavailable' : `${formatItemPrice(displayPrice)} gp`}
              </span>
            </div>
          );
        })}
      </>
    );
  }

  const isCostMode = special.mode === 'cost';
  const hourlyValue = isCostMode ? result.profitPerHour : result.revenuePerHour;
  const perAction = hourlyValue === null ? null : Math.floor(hourlyValue / special.actionsPerHour);
  const valueColor = perAction === null ? 'text-muted' : perAction < 0 ? 'text-loss' : 'text-profit';

  return (
    <div className="flex items-center w-40 relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoutId : undefined}
        onPointerEnter={event => { if (event.pointerType !== 'touch') openHover(); }}
        onPointerLeave={scheduleCloseHover}
        onClick={togglePinned}
        className="text-left cursor-pointer hover:underline bg-transparent border-none p-0 text-profit-dim focus-visible:outline-2 focus-visible:outline-accent rounded"
      >
        {special.triggerLabel}
      </button>
      
      {isOpen && createPortal(
        <div
          style={style}
          className={above ? 'pb-2' : 'pt-2'}
          onPointerEnter={event => { if (event.pointerType !== 'touch') openHover(); }}
          onPointerLeave={scheduleCloseHover}
        >
          <div
            ref={popoutRef}
            id={popoutId}
            tabIndex={-1}
            role="region"
            aria-label={`${special.tableTitle} for ${result.method.name}`}
            data-economics-popout={result.method.id}
            style={{ maxHeight }}
            className="custom-scrollbar w-full overflow-y-auto overscroll-contain p-3 bg-surface border border-border-main rounded shadow-xl outline-none"
          >
            <div className="mb-2 text-sm font-medium text-main border-b border-border-main pb-1 flex justify-between items-end">
              <span>{special.tableTitle}</span>
              <div className="flex gap-2 justify-end text-muted text-xs font-normal">
                {!isCostMode && <span className="w-12 text-right">Rate</span>}
                <span className={isCostMode ? 'text-right' : 'w-20 text-right'}>
                  {isCostMode ? 'Value' : 'Value (gp)'}
                </span>
              </div>
            </div>
            <div className="custom-scrollbar space-y-1 max-h-56 overflow-y-auto">
              {result.itemPrices.length > 0 ? result.itemPrices.map((ip) => {
                let rateStr = '';
                if (!isCostMode && special.actionsPerHour > 0 && ip.amountPerHour > 0) {
                  const perKill = ip.amountPerHour / special.actionsPerHour;
                  if (perKill >= 1) {
                    rateStr = perKill.toFixed(2).replace(/\.00$/, '');
                  } else {
                    const denom = 1 / perKill;
                    if (denom >= 1000) rateStr = `1/${(denom / 1000).toFixed(1).replace(/\.0$/, '')}k`;
                    else rateStr = `1/${Math.round(denom)}`;
                  }
                }

                let valStr = 'Unavailable';
                if (ip.price !== null) {
                  valStr = formatItemPrice(ip.price);
                  if (isCostMode) {
                    valStr = `${(ip.amountPerHour / special.actionsPerHour).toLocaleString()} x ${valStr} gp`;
                  }
                }

                return (
                  <div key={itemKey(ip)} className="flex justify-between items-center text-xs" title={ip.exchange ?? (ip.alch ? describeAlchItem(ip) : undefined)}>
                    <span className={`${ip.isInput ? 'text-loss-dim' : 'text-profit-dim'} truncate mr-2 flex-1 inline-flex items-center gap-1`}>
                      {ip.alch && <AlchIcon />}
                      <span className="truncate">{ip.name}</span>
                    </span>
                    <div className="flex items-center text-muted whitespace-nowrap gap-2 justify-end">
                      {!isCostMode && <span className="w-12 text-right">{rateStr}</span>}
                      <span className={isCostMode ? 'text-right' : 'w-20 text-right'}>{valStr}</span>
                    </div>
                  </div>
                );
              }) : (
                <div className="text-muted text-xs italic">No item breakdown available.</div>
              )}
            </div>
            <div className="mt-2 pt-2 border-t border-border-main text-xs text-muted text-center flex flex-col items-center">
              <div>Estimated {special.volumeText}</div>
              <div className="mt-1.5 font-medium text-main">
                {isCostMode ? 'Total profit / cast: ' : 'Average value / roll: '}
                <span className={valueColor}>
                  {perAction === null ? 'Unavailable' : `${perAction >= 0 ? '+' : ''}${perAction.toLocaleString()} gp`}
                </span>
              </div>
            </div>
            {(result.method.notes || result.method.source) && (
              <div className="mt-2 pt-2 border-t border-border-main whitespace-normal">
                <MethodNotesContent notes={result.method.notes} source={result.method.source} />
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};

interface Props {
  results: MethodResult[];
  emptyResultsMessage: string;
  showAfkColumn?: boolean;
  showEconomicsColumn?: boolean;
  showGeLimitColumn?: boolean;
  showGpXpColumn?: boolean;
  showDepthColumn?: boolean;
  /** Whether daily GE volumes have loaded, so a missing market depth means no tradeable output. */
  depthAvailable?: boolean;
}

const MethodTable: React.FC<Props> = ({ results, emptyResultsMessage, showAfkColumn = true, showEconomicsColumn = true, showGeLimitColumn = true, showGpXpColumn = true, showDepthColumn = true, depthAvailable = true }) => {
  const [sortField, setSortField] = useLocalStorage<'profit' | 'xp' | 'afk' | 'sustain' | 'gpxp' | 'depth' | 'method' | 'skill'>('afk-sortField', 'profit');
  const [sortDesc, setSortDesc] = useLocalStorage<boolean>('afk-sortDesc', true);
  const viewportRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const bottomScrollbarRef = useRef<HTMLDivElement>(null);
  const synchronizedPositionsRef = useRef(new WeakMap<HTMLDivElement, number>());
  const [scrollSize, setScrollSize] = useState({ content: 0, viewport: 0 });
  const isOverflowing = scrollSize.content > scrollSize.viewport;

  const synchronizeScroll = useCallback((source: HTMLDivElement) => {
    const viewport = viewportRef.current;
    // Ignore rails whose dimensions have not caught up with a resize yet.
    if (!viewport || source.scrollWidth !== viewport.scrollWidth) return;
    for (const target of [viewport, bottomScrollbarRef.current]) {
      if (target && target.scrollWidth === viewport.scrollWidth) {
        if (target.scrollLeft !== source.scrollLeft) target.scrollLeft = source.scrollLeft;
        synchronizedPositionsRef.current.set(target, target.scrollLeft);
      }
    }
  }, []);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const table = tableRef.current;
    if (!viewport || !table) return;
    const measure = () => {
      const content = viewport.scrollWidth;
      const width = viewport.clientWidth;
      synchronizeScroll(viewport);
      setScrollSize(previous => previous.content === content && previous.viewport === width
        ? previous : { content, viewport: width });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(table);
    measure();
    return () => observer.disconnect();
  }, [synchronizeScroll]);

  useLayoutEffect(() => {
    if (viewportRef.current) synchronizeScroll(viewportRef.current);
  }, [scrollSize, synchronizeScroll]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const source = event.currentTarget;
    const viewport = viewportRef.current;
    const synchronizedPosition = synchronizedPositionsRef.current.get(source);
    // Native resize clamping can emit rail events before ResizeObserver runs.
    const maximum = viewport ? viewport.scrollWidth - viewport.clientWidth : 0;
    if (viewport && source !== viewport && synchronizedPosition !== undefined
      && synchronizedPosition > maximum && source.scrollLeft === maximum) {
      synchronizeScroll(viewport);
      return;
    }
    // Programmatic scroll events can arrive after the next user input. Do not echo them back.
    if (synchronizedPosition !== source.scrollLeft) synchronizeScroll(source);
  };

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDesc(!sortDesc);
    } else {
      setSortField(field);
      setSortDesc(true);
    }
  };

  const sortedResults = [...results].sort((a, b) => {
    if (sortField === 'method') {
      const cmp = a.method.name.localeCompare(b.method.name);
      return sortDesc ? cmp : -cmp; // true means A-Z first time
    }
    if (sortField === 'skill') {
      const cmp = a.method.skill.localeCompare(b.method.skill);
      return sortDesc ? cmp : -cmp;
    }

    let aVal: number | null = 0;
    let bVal: number | null = 0;
    switch (sortField) {
      case 'profit':
        aVal = a.profitPerHour;
        bVal = b.profitPerHour;
        break;
      case 'xp':
        aVal = a.method.xp.perHour;
        bVal = b.method.xp.perHour;
        break;
      case 'gpxp':
        aVal = getGpPerXp(a);
        bVal = getGpPerXp(b);
        break;
      case 'afk':
        aVal = a.method.afk.typicalSeconds;
        bVal = b.method.afk.typicalSeconds;
        break;
      case 'depth':
        aVal = a.marketDepth?.share ?? null;
        bVal = b.marketDepth?.share ?? null;
        break;
      case 'sustain':
        aVal = a.inputVolumeSustain ?? 99999;
        bVal = b.inputVolumeSustain ?? 99999;
        break;
    }
    if (aVal === null) return bVal === null ? 0 : 1;
    if (bVal === null) return -1;
    return sortDesc ? bVal - aVal : aVal - bVal;
  });

  const renderSortIcon = (field: typeof sortField) => {
    if (sortField !== field) return null;
    return sortDesc ? <ArrowUp className="w-3 h-3 inline ml-1" /> : <ArrowDown className="w-3 h-3 inline ml-1" />;
  };

  const visibleColumnsCount = 5 + [showAfkColumn, showEconomicsColumn, showGeLimitColumn, showGpXpColumn, showDepthColumn].filter(Boolean).length;

  return (
    <div className="relative isolate min-w-0 max-w-full">
      <div ref={viewportRef} onScroll={handleScroll} className="method-table-scroll-viewport bg-surface rounded-lg border border-border-main overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent" role="region" aria-label="AFK methods table" tabIndex={0}>
        <table ref={tableRef} className="w-full text-left text-sm whitespace-nowrap [&_th]:px-3 [&_td]:px-3">
          <thead className="bg-app text-sub border-b border-border-main select-none">
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-14 min-w-14 bg-app shadow-[1px_0_0_var(--theme-border-main)]">
                <span className="sr-only">Method icon</span>
              </th>
              <th className="p-4 font-medium cursor-pointer hover:text-accent" onClick={() => handleSort('method')}>
                Method {renderSortIcon('method')}
              </th>
              <th className="p-4 font-medium cursor-pointer hover:text-accent" onClick={() => handleSort('skill')}>
                Skill {renderSortIcon('skill')}
              </th>
              {showAfkColumn && (
                <th className="p-4 font-medium cursor-pointer hover:text-accent" onClick={() => handleSort('afk')}>
                  AFK Time {renderSortIcon('afk')}
                </th>
              )}
              <th className="p-4 font-medium cursor-pointer hover:text-accent" onClick={() => handleSort('xp')}>
                XP/hr {renderSortIcon('xp')}
              </th>
              <th className="p-4 font-medium cursor-pointer hover:text-accent" onClick={() => handleSort('profit')}>
                Profit/hr {renderSortIcon('profit')}
              </th>
              {showGpXpColumn && (
                <th className="p-4 font-medium cursor-pointer hover:text-accent" onClick={() => handleSort('gpxp')}>
                  GP/XP {renderSortIcon('gpxp')}
                </th>
              )}
              {showEconomicsColumn && (
                <th className="p-4 font-medium">Economics</th>
              )}
              {showDepthColumn && (
                <MarketDepthHeader onSort={() => handleSort('depth')}>
                  Market Depth {renderSortIcon('depth')}
                </MarketDepthHeader>
              )}
              {showGeLimitColumn && (
                <th className="p-4 font-medium">
                  GE Limit
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-main">
            {sortedResults.length === 0 ? (
              <tr>
                <td colSpan={visibleColumnsCount} className="p-8 text-center text-muted">
                  {emptyResultsMessage}
                </td>
              </tr>
            ) : (
              sortedResults.map((result) => {
                const { method, profitPerHour } = result;
                const gpPerXp = getGpPerXp(result);
                const profitColor = profitPerHour === null ? 'text-muted' : profitPerHour === 0 ? 'text-main' : profitPerHour > 0 ? 'text-profit' : 'text-loss';
                const iconUrl = getMethodIconUrl(method);

                return (
                  <tr key={method.id} data-method-id={method.id} data-method-gear={method.gear?.join(' ')} className="group hover:bg-surface-hover transition-colors">
                    <td title={method.name} className="sticky left-0 z-10 w-14 min-w-14 bg-surface p-4 shadow-[1px_0_0_var(--theme-border-main)] group-hover:bg-surface-hover transition-colors">
                      {iconUrl && (
                        <img
                          src={iconUrl}
                          alt=""
                          className="osrs-icon w-8 h-8 shrink-0 object-contain"
                        />
                      )}
                    </td>
                    <td data-column="method" className="p-4 whitespace-normal">
                      <div className="w-48 min-w-0 [overflow-wrap:anywhere]">
                        <div className="font-medium text-main">
                          {method.name}
                          <GearMark gear={method.gear} />
                          {(method.notes || method.source) && <MethodNoteButton method={method} />}
                        </div>
                        <div className="text-xs text-muted mt-0.5">{method.requirements.join(', ')}</div>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="inline-flex w-max items-center gap-1.5 px-2 py-1 rounded text-xs font-medium bg-surface-hover text-sub border border-border-main">
                        <img 
                          src={`https://oldschool.runescape.wiki/images/${method.skill}_icon.png`} 
                          alt={method.skill} 
                          title={method.skill}
                          className="osrs-icon w-4 h-4 object-contain shrink-0"
                        />
                        <span className="shrink-0">{method.level}</span>
                      </div>
                    </td>
                    {showAfkColumn && (
                      <td className="p-4">
                        <div className="text-main">{formatAfk(method.afk.typicalSeconds)}</div>
                        <div className="text-xs text-muted">{method.afk.interactionsPerHour} actions/hr</div>
                      </td>
                    )}
                    <td className="p-4 text-main">
                      {method.xp.perHour > 0 ? (method.xp.perHour / 1000).toFixed(1) + 'k' : '-'}
                    </td>
                    <td className={`p-4 font-medium ${profitColor}`}>
                      {profitPerHour === null ? 'Unavailable' : formatGp(profitPerHour)}
                    </td>
                    {showGpXpColumn && (
                      <td className={`p-4 font-medium ${gpPerXp === null ? 'text-muted' : profitColor}`}>
                        {method.xp.perHour <= 0 ? '-' : gpPerXp === null ? 'Unavailable' : `${gpPerXp > 0 ? '+' : ''}${gpPerXp.toFixed(2)}`}
                      </td>
                    )}
                    {showEconomicsColumn && (
                      <td className="p-4 text-xs relative">
                        <EconomicsCell result={result} />
                      </td>
                    )}
                    {showDepthColumn && (
                      <td className="p-4">
                        <MarketDepthCell depth={result.marketDepth} available={depthAvailable} alched={result.itemPrices.some(ip => !ip.isInput && ip.alch)} />
                      </td>
                    )}
                    {showGeLimitColumn && (
                      <td className="p-4 text-xs text-muted">
                        {result.itemPrices.filter(ip => ip.isInput && ip.limit).map((ip) => (
                          <div key={itemKey(ip)} className="flex justify-between items-center w-32">
                            <span className="truncate pr-2">{ip.name}</span>
                            <span>{`${(ip.limit || 0).toLocaleString()}/4h`}</span>
                          </div>
                        ))}
                        {result.itemPrices.filter(ip => ip.isInput && ip.limit).length === 0 && (
                          <span>N/A</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <div
        ref={bottomScrollbarRef}
        hidden={!isOverflowing}
        role="region"
        aria-label="Scroll methods table horizontally (bottom)"
        tabIndex={0}
        onScroll={handleScroll}
        className="method-table-scrollbar sticky bottom-0 z-20 mx-px h-5 overflow-x-auto overflow-y-hidden border-y border-border-main bg-surface shadow-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        <div className="h-px" style={{ width: scrollSize.content }} />
      </div>
    </div>
  );
};

export default MethodTable;
