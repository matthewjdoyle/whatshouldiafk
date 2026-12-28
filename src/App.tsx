import { useEffect, useState } from 'react';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useMarketData } from './hooks/useMarketData';
import { usePlayerData } from './hooks/usePlayerData';
import PlayerLookup from './components/PlayerLookup';
import { calculateMethod, hasConfirmedProfit } from './calculations/profit';
import { canHighAlch, highAlchemyLevel, highAlchStorageKey } from './calculations/alching';
import { allGearIds, defaultGearIds, gearGroups, gearOptions, ownedGearStorageKey, readOwnedGear, resolveMethods, storeOwnedGear, type GearId, type MethodDefinition } from './calculations/gear';
import methodsData from './data/methods.json';
import MethodTable from './components/MethodTable';
import MethodGraph from './components/graph/MethodGraph';
import { RefreshCcw, ChevronDown, Columns3 } from 'lucide-react';

const tabs = [
  { id: 'methods', label: 'Methods' },
  { id: 'graph', label: 'Graph' },
  { id: 'info', label: 'Info' },
] as const;

const methods = methodsData as MethodDefinition[];

// Shared look for the compact, inline-labelled controls in the filter bar.
const controlShell = 'h-8 w-full min-w-0 sm:w-auto flex items-center rounded border border-border-main bg-input text-sm text-main hover:border-muted focus-within:border-accent focus-within:ring-1 focus-within:ring-accent transition-colors';
const controlButton = 'gap-2 px-2.5 outline-none cursor-pointer whitespace-nowrap';
const controlSelect = 'appearance-none h-full w-full rounded bg-input pr-8 text-sm text-main outline-none cursor-pointer';
const checkbox = 'rounded bg-input border-border-main accent-accent text-accent focus:ring-accent cursor-pointer';
const allSkills = Array.from(new Set(methods.map(m => m.skill))).sort();
// The filter bar labels its controls with OSRS interface icons. Each keeps its text for screen readers.
const osrsIcon = (name: string) => `${import.meta.env.BASE_URL}osrs/ui/${name}.png`;
const filterIcon = 'osrs-icon w-6 h-6 shrink-0 object-contain';

function App() {
  const { prices, mapping, volumes, refresh } = useMarketData();
  const player = usePlayerData();
  
  // Theme
  const [theme, setTheme] = useLocalStorage<'dark' | 'light' | 'rsmode'>('afk-theme', 'rsmode');

  // Filters
  const [minAfk, setMinAfk] = useLocalStorage<number>('afk-minAfk', 0);
  const [minXp, setMinXp] = useLocalStorage<number>('afk-minXp', 0);
  const [profitableOnly, setProfitableOnly] = useLocalStorage<boolean>('afk-profitableOnly', false);
  const [selectedSkills, setSelectedSkills] = useLocalStorage<string[]>('afk-selectedSkills', []);
  const [highAlch, setHighAlch] = useLocalStorage<boolean>(highAlchStorageKey, false);
  const [isSkillSelectorOpen, setIsSkillSelectorOpen] = useState(false);
  // The saved value lists unticked gear, so options added later start ticked.
  const [storedGear, setStoredGear] = useLocalStorage<unknown>(ownedGearStorageKey, storeOwnedGear(defaultGearIds));
  const ownedGear = readOwnedGear(storedGear);
  const setOwnedGear = (owned: GearId[]) => setStoredGear(storeOwnedGear(owned));
  const [isGearSelectorOpen, setIsGearSelectorOpen] = useState(false);
  
  // Columns
  const [showAfkColumn, setShowAfkColumn] = useLocalStorage<boolean>('afk-showAfkColumn', true);
  const [showEconomicsColumn, setShowEconomicsColumn] = useLocalStorage<boolean>('afk-showEconomicsColumn', true);
  const [showGeLimitColumn, setShowGeLimitColumn] = useLocalStorage<boolean>('afk-showGeLimitColumn', false);
  const [showGpXpColumn, setShowGpXpColumn] = useLocalStorage<boolean>('afk-showGpXpColumn', false);
  const [showDepthColumn, setShowDepthColumn] = useLocalStorage<boolean>('afk-showDepthColumn', true);
  const [isColumnPickerOpen, setIsColumnPickerOpen] = useState(false);
  const columnToggles = [
    { label: 'AFK Time', checked: showAfkColumn, set: setShowAfkColumn },
    { label: 'GP/XP', checked: showGpXpColumn, set: setShowGpXpColumn },
    { label: 'Economics', checked: showEconomicsColumn, set: setShowEconomicsColumn },
    { label: 'Market Depth', checked: showDepthColumn, set: setShowDepthColumn },
    { label: 'GE Limit', checked: showGeLimitColumn, set: setShowGeLimitColumn },
  ];

  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]['id']>('methods');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const latestPrices = 'data' in prices ? prices.data : {};
  const itemMapping = mapping.status === 'ready' ? mapping.data : {};
  const dailyVolumes = volumes.status === 'ready' ? volumes.data : null;
  const levels = player.enabled && player.profile ? player.profile.levels : undefined;
  // With the RSN level filter on, a known Magic level under 55 turns alching off without changing the saved choice.
  const alchAllowed = canHighAlch(levels);
  const alching = highAlch && alchAllowed;
  const candidates = resolveMethods(methods, ownedGear, levels).filter(method => {
    if (method.afk.typicalSeconds < minAfk) return false;
    if (method.xp.perHour < minXp) return false;
    if (selectedSkills.length > 0 && !selectedSkills.includes(method.skill)) return false;
    return true;
  }).map(method => calculateMethod(method, latestPrices, itemMapping, dailyVolumes, { highAlch: alching }));
  const filteredResults = profitableOnly ? candidates.filter(hasConfirmedProfit) : candidates;

  let emptyResultsMessage = 'No methods match your filters.';
  if (profitableOnly && candidates.length > 0) {
    emptyResultsMessage = prices.status === 'loading' && candidates.some(result => result.profitPerHour === null)
      ? 'Waiting for GE prices to confirm profit…'
      : 'No methods with confirmed profit match your filters.';
  }

  const priceRequestPending = prices.status === 'loading' || prices.status === 'refreshing';
  const updatedTime = 'updatedAt' in prices ? prices.updatedAt.toLocaleTimeString() : '';
  const priceStatus = {
    loading: 'Loading GE prices…',
    ready: `Prices updated ${updatedTime}`,
    refreshing: `Refreshing GE prices… Last updated ${updatedTime}`,
    stale: `Refresh failed. Showing GE prices from ${updatedTime}.`,
    unavailable: 'GE prices unavailable.',
  }[prices.status];

  return (
    <div className="min-h-screen bg-app text-main p-4 sm:p-8 w-full min-w-0">
      <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
        <header className="flex flex-col md:flex-row justify-between items-center gap-4 pb-4 border-b border-border-main">
          <div>
            <h1 className="text-2xl font-bold text-accent">What should I AFK?</h1>
            <p className="text-muted text-sm mt-1">Compare OSRS AFK training methods using real-time GE profit margins.</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 md:shrink-0">
            <PlayerLookup player={player} />
            <div className="relative flex items-center">
              <select
                aria-label="Theme"
                value={theme}
                onChange={(e) => setTheme(e.target.value as 'dark' | 'light' | 'rsmode')}
                className="appearance-none bg-input border border-border-main hover:border-muted focus:border-accent focus:ring-1 focus:ring-accent rounded py-1.5 pl-3 pr-8 text-sm outline-none text-main cursor-pointer transition-colors"
              >
                <option value="dark">Dark Mode</option>
                <option value="light">Light Mode</option>
                <option value="rsmode">RS Mode</option>
              </select>
              <ChevronDown className="w-4 h-4 text-muted absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <div className="flex items-center gap-2">
              <span id="market-status" role="status" className="text-xs text-muted sm:text-sm">
                {priceStatus}
              </span>
              <button
                aria-label="Refresh GE prices"
                onClick={refresh}
                disabled={priceRequestPending}
                className="p-2 bg-surface border border-border-main rounded hover:bg-surface-hover transition disabled:opacity-50 cursor-pointer text-main"
              >
                <RefreshCcw aria-hidden="true" className={`w-4 h-4 ${priceRequestPending ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </header>

        <div role="tablist" aria-label="AFK guide" className="flex gap-5 sm:gap-6 border-b border-border-main pb-2 select-none">
          {tabs.map(({ id, label }, index) => (
            <button
              key={id}
              id={`${id}-tab`}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              aria-controls={`${id}-panel`}
              tabIndex={activeTab === id ? 0 : -1}
              onClick={() => setActiveTab(id)}
              onKeyDown={(event) => {
                let nextIndex: number;
                switch (event.key) {
                  case 'ArrowLeft': nextIndex = (index + tabs.length - 1) % tabs.length; break;
                  case 'ArrowRight': nextIndex = (index + 1) % tabs.length; break;
                  case 'Home': nextIndex = 0; break;
                  case 'End': nextIndex = tabs.length - 1; break;
                  default: return;
                }
                event.preventDefault();
                const next = tabs[nextIndex].id;
                setActiveTab(next);
                document.getElementById(`${next}-tab`)?.focus();
              }}
              className={`font-medium pb-2 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent ${activeTab === id ? 'text-accent border-accent' : 'text-muted border-transparent hover:text-sub'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab !== 'info' && (
          <section aria-label="Method filters" className="bg-surface border border-border-main p-2 sm:p-2.5 rounded-lg flex flex-wrap items-center gap-2 z-10 relative select-none">
            <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto">
              <div className="relative min-w-0">
                <button
                  id="skill-filter"
                  aria-labelledby="skill-filter-label skill-filter-value"
                  aria-expanded={isSkillSelectorOpen}
                  onClick={() => setIsSkillSelectorOpen(!isSkillSelectorOpen)}
                  title="Skills"
                  className={`${controlShell} ${controlButton}`}
                >
                  <span id="skill-filter-label" className="flex shrink-0 items-center">
                    <img src={osrsIcon('skills')} alt="" className={filterIcon} />
                    <span className="sr-only">Skills</span>
                  </span>
                  <span id="skill-filter-value" className="truncate">{selectedSkills.length === 0 ? 'All' : `${selectedSkills.length} selected`}</span>
                  <ChevronDown aria-hidden="true" className="w-4 h-4 text-muted ml-auto shrink-0" />
                </button>

                {isSkillSelectorOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setIsSkillSelectorOpen(false)} />
                    <div className="absolute top-full mt-2 left-0 bg-surface border border-border-main rounded-lg shadow-xl p-2 z-20 w-40 max-h-96 overflow-y-auto">
                      <div className="grid grid-cols-3 gap-1.5">
                        {allSkills.map(skill => {
                          const isSelected = selectedSkills.includes(skill) || selectedSkills.length === 0;
                          return (
                            <button
                              key={skill}
                              aria-pressed={isSelected}
                              onClick={() => {
                                if (selectedSkills.length === 0) setSelectedSkills([skill]);
                                else if (selectedSkills.includes(skill)) setSelectedSkills(selectedSkills.filter(s => s !== skill));
                                else setSelectedSkills([...selectedSkills, skill]);
                              }}
                              className={`flex items-center justify-center py-1.5 px-2 rounded transition-colors cursor-pointer ${
                                isSelected ? 'bg-surface-hover border-accent border shadow-sm' : 'bg-input opacity-50 border border-transparent hover:opacity-100'
                              }`}
                              title={skill}
                            >
                              <img
                                src={`https://oldschool.runescape.wiki/images/${skill}_icon.png`}
                                alt={skill}
                                className="osrs-icon w-5 h-5 object-contain"
                              />
                            </button>
                          );
                        })}
                      </div>
                      {selectedSkills.length > 0 && (
                        <button
                          onClick={() => setSelectedSkills([])}
                          className="mt-2 w-full text-xs text-accent hover:underline text-center cursor-pointer"
                        >
                          Clear Filter
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="relative min-w-0">
                <button
                  id="gear-filter"
                  aria-labelledby="gear-filter-label gear-filter-value"
                  aria-expanded={isGearSelectorOpen}
                  aria-controls="gear-filter-options"
                  onClick={() => setIsGearSelectorOpen(!isGearSelectorOpen)}
                  title="Gear owned. Each method uses the best setup your selected gear allows."
                  className={`${controlShell} ${controlButton}`}
                >
                  <span id="gear-filter-label" className="flex shrink-0 items-center">
                    <img src={osrsIcon('equipment')} alt="" className={filterIcon} />
                    <span className="sr-only">Gear Owned</span>
                  </span>
                  <span id="gear-filter-value" className="truncate">{ownedGear.length === allGearIds.length ? 'All' : ownedGear.length === 0 ? 'None' : `${ownedGear.length} of ${allGearIds.length}`}</span>
                  <ChevronDown aria-hidden="true" className="w-4 h-4 text-muted ml-auto shrink-0" />
                </button>

                {isGearSelectorOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setIsGearSelectorOpen(false)} />
                    <div
                      id="gear-filter-options"
                      role="group"
                      aria-label="Gear owned"
                      className="absolute top-full mt-2 right-0 sm:right-auto sm:left-0 z-20 w-[min(20rem,calc(100vw-2rem))] sm:w-[34rem] max-h-[min(70vh,36rem)] overflow-y-auto overscroll-contain bg-surface border border-border-main rounded-lg shadow-xl p-3"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-border-main text-xs">
                        <span className="text-muted">{ownedGear.length} of {allGearIds.length} owned</span>
                        <span className="flex gap-3">
                          <button type="button" onClick={() => setOwnedGear(allGearIds)} className="text-accent hover:underline cursor-pointer">Tick all</button>
                          <button type="button" onClick={() => setOwnedGear([])} className="text-accent hover:underline cursor-pointer">Untick all</button>
                        </span>
                      </div>
                      <div className="sm:columns-2 sm:gap-5">
                        {gearGroups.map(group => (
                          <fieldset key={group} className="break-inside-avoid pb-3">
                            <legend className="text-xs font-semibold uppercase tracking-wide text-muted pb-1">{group}</legend>
                            <div className="space-y-1.5">
                              {gearOptions.filter(option => option.group === group).map(option => {
                                const owned = ownedGear.includes(option.id);
                                const needs = 'requirements' in option ? `Needs ${option.requirements.join(', ')}` : undefined;
                                const hint = ['hint' in option ? option.hint : undefined, needs].filter(Boolean).join('. ') || undefined;
                                return (
                                  <label key={option.id} className="flex items-center gap-2 text-sm cursor-pointer text-main">
                                    <input
                                      type="checkbox"
                                      checked={owned}
                                      aria-describedby={hint ? `gear-hint-${option.id}` : undefined}
                                      onChange={e => setOwnedGear(e.target.checked ? [...ownedGear, option.id] : ownedGear.filter(id => id !== option.id))}
                                      className={checkbox}
                                    />
                                    <img
                                      src={`https://static.runelite.net/cache/item/icon/${option.itemId}.png`}
                                      alt=""
                                      className={`osrs-icon w-6 h-6 shrink-0 object-contain transition-opacity ${owned ? '' : 'opacity-50'}`}
                                    />
                                    <span className="min-w-0 leading-tight">
                                      <span>{option.name}</span>
                                      {hint && <span id={`gear-hint-${option.id}`} aria-hidden="true" className="block text-xs text-muted">{hint}</span>}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </fieldset>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className={`${controlShell} relative`} title="Minimum AFK time">
                <label htmlFor="min-afk" className="pointer-events-none absolute left-2 flex items-center">
                  <img src={osrsIcon('stopwatch')} alt="" className={filterIcon} />
                  <span className="sr-only">Min AFK</span>
                </label>
                <select
                  id="min-afk"
                  value={minAfk}
                  onChange={e => setMinAfk(Number(e.target.value))}
                  className={`${controlSelect} pl-9`}
                >
                  <option value={0}>Any</option>
                  <option value={30}>≥ 30s</option>
                  <option value={60}>≥ 60s</option>
                  <option value={120}>≥ 2m</option>
                </select>
                <ChevronDown aria-hidden="true" className="w-4 h-4 text-muted absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className={`${controlShell} relative`} title="Minimum XP/hr">
                <label htmlFor="min-xp" className="pointer-events-none absolute left-2.5 flex items-center gap-1 text-main">
                  <span aria-hidden="true">≥</span>
                  <span aria-hidden="true" className="osrs-xp">XP</span>
                  <span className="sr-only">Min XP/hr</span>
                </label>
                <select
                  id="min-xp"
                  value={minXp}
                  onChange={e => setMinXp(Number(e.target.value))}
                  className={`${controlSelect} pl-11`}
                >
                  <option value={0}>Any</option>
                  <option value={20000}>20k</option>
                  <option value={40000}>40k</option>
                  <option value={60000}>60k</option>
                </select>
                <ChevronDown aria-hidden="true" className="w-4 h-4 text-muted absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 lg:border-l lg:border-border-main lg:pl-3">
              <label className="flex items-center gap-2 text-sm cursor-pointer text-main whitespace-nowrap"
                title="Profitable only. Hides methods without confirmed profit at current GE prices.">
                <input
                  type="checkbox"
                  checked={profitableOnly}
                  onChange={e => setProfitableOnly(e.target.checked)}
                  className={checkbox}
                />
                <img src={osrsIcon('profit')} alt="" className={filterIcon} />
                <span className="sr-only">Profitable only</span>
              </label>

              <label className={`flex items-center gap-2 text-sm text-main whitespace-nowrap ${player.profile ? 'cursor-pointer' : 'opacity-60'}`}
                title={player.profile ? `RSN level filter. Filter by ${player.profile.displayName}'s skill levels. Quests and other unlocks are not checked.` : 'RSN level filter. Load an RSN in the header to filter by skill levels.'}>
                <input id="player-skill-filter" type="checkbox" checked={player.enabled} disabled={!player.profile}
                  onChange={event => player.setEnabled(event.target.checked)}
                  className={checkbox} />
                <img src={osrsIcon('rsn-levels')} alt="" className={filterIcon} />
                <span className="sr-only">RSN level filter</span>
              </label>

              <label className={`flex items-center gap-2 text-sm text-main whitespace-nowrap ${alchAllowed ? 'cursor-pointer' : 'opacity-60'}`}
                title={alchAllowed
                  ? 'High alch. Value commonly alched items at their high alch price, less a nature rune per cast. Other items keep their GE price.'
                  : `High alch. High Level Alchemy needs ${highAlchemyLevel} Magic. ${player.profile?.displayName ?? 'This player'} has ${levels?.Magic}.`}>
                <input id="high-alch-toggle" type="checkbox" checked={alching} disabled={!alchAllowed}
                  onChange={event => setHighAlch(event.target.checked)}
                  className={checkbox} />
                <img src={osrsIcon('high-alch')} alt="" className={filterIcon} />
                <span className="sr-only">High alch</span>
              </label>
            </div>

            {activeTab === 'methods' && (
              <div className="relative ml-auto">
                <button
                  id="column-picker"
                  aria-label="Columns"
                  aria-expanded={isColumnPickerOpen}
                  aria-controls="column-picker-options"
                  onClick={() => setIsColumnPickerOpen(!isColumnPickerOpen)}
                  className={`${controlShell} ${controlButton}`}
                >
                  <Columns3 aria-hidden="true" className="w-4 h-4 text-muted shrink-0" />
                  <span>Columns</span>
                  <ChevronDown aria-hidden="true" className="w-4 h-4 text-muted ml-auto shrink-0" />
                </button>

                {isColumnPickerOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setIsColumnPickerOpen(false)} />
                    <fieldset id="column-picker-options" className="absolute top-full mt-2 right-0 bg-surface border border-border-main rounded-lg shadow-xl p-3 z-20 w-44 space-y-2">
                      <legend className="sr-only">Optional table columns</legend>
                      {columnToggles.map(({ label, checked, set }) => (
                        <label key={label} className="flex items-center gap-2 text-sm cursor-pointer text-main">
                          <input type="checkbox" checked={checked} onChange={e => set(e.target.checked)} className={checkbox} />
                          <span>{label}</span>
                        </label>
                      ))}
                    </fieldset>
                  </>
                )}
              </div>
            )}
          </section>
        )}

        <div id="methods-panel" role="tabpanel" aria-labelledby="methods-tab" hidden={activeTab !== 'methods'}>
          {activeTab === 'methods' && (
            <>
              {showGeLimitColumn && mapping.status !== 'ready' && (
                <p role="status" className="mb-2 text-sm text-muted">
                  {mapping.status === 'loading' ? 'Loading GE buy limits…' : 'GE buy limits unavailable.'}
                </p>
              )}
              {showDepthColumn && volumes.status !== 'ready' && (
                <p role="status" className="mb-2 text-sm text-muted">
                  {volumes.status === 'loading' ? 'Loading GE trade volumes…' : 'GE trade volumes unavailable.'}
                </p>
              )}
              <MethodTable
                results={filteredResults}
                emptyResultsMessage={emptyResultsMessage}
                showAfkColumn={showAfkColumn}
                showEconomicsColumn={showEconomicsColumn}
                showGeLimitColumn={showGeLimitColumn}
                showGpXpColumn={showGpXpColumn}
                showDepthColumn={showDepthColumn}
                depthAvailable={dailyVolumes !== null}
              />
            </>
          )}
        </div>

        <div id="graph-panel" role="tabpanel" aria-labelledby="graph-tab" hidden={activeTab !== 'graph'}>
          {activeTab === 'graph' && (
            <MethodGraph results={filteredResults} priceLoading={prices.status === 'loading'} emptyResultsMessage={emptyResultsMessage} />
          )}
        </div>

        <div id="info-panel" role="tabpanel" aria-labelledby="info-tab" hidden={activeTab !== 'info'} className="bg-surface border border-border-main p-8 rounded-lg text-sub space-y-6">
            <h2 className="text-2xl font-bold text-main mb-4">How does what should I AFK know what I should AFK?</h2>

            <div id="player-levels-info" className="space-y-2">
              <h3 className="text-lg font-semibold text-accent">How does the RSN level filter work?</h3>
              <p>
                Enter your RuneScape name in the header and press Enter or use the refresh icon to load your levels.
                Hover over or focus the field to see your skill tab. Tick the RSN level filter (the head with a bar chart) to show methods whose
                primary and secondary skill requirements you meet. Quests, diaries, membership, and equipment still
                need checking separately, and listed XP and profit rates may assume higher levels or specific setups.
                Unknown levels do not exclude methods from the filter.
              </p>
              <p>
                Player levels are fetched through <a href="https://wiseoldman.net" target="_blank" rel="noreferrer" className="text-accent hover:underline">Wise Old Man</a>,
                which records a public hiscores snapshot when you look up or refresh an RSN here.
                You do not need an account or to visit their site. Hiscores reflect your last OSRS logout or world hop.
              </p>
            </div>

            <div id="high-alch-info" className="space-y-2">
              <h3 className="text-lg font-semibold text-accent">How does the High alch option work?</h3>
              <p>
                Tick the High alch option (the High Level Alchemy icon) to value commonly alched items at their High Level Alchemy price instead of their GE price.
                The list covers items that usually alch for more than they sell for, like Magic longbows, bracelets and most
                Sailing repair kits. It also covers equipment from shipwreck salvage, which is easier to alch at sea than to
                carry back to the GE. Everything else keeps its GE price, so rows like logs, fish and potions don't change.
              </p>
              <p>
                Each cast costs one nature rune at its live GE price. Fire runes are left out, since most players alch with a
                fire staff or tome. Alched items pay no GE tax and don't count toward Market Depth. The option needs
                {` ${highAlchemyLevel} `}Magic, and with the RSN level filter on it turns off for players below that.
                Profit/hr doesn't count the time spent alching, and the Magic XP from alching isn't added to XP/hr.
              </p>
            </div>

            <div id="gear-owned-info" className="space-y-2">
              <h3 className="text-lg font-semibold text-accent">How does the Gear Owned filter work?</h3>
              <p>
                Some methods have a faster or more AFK version that needs extra gear, like a Fish barrel or a Reagent pouch.
                Tick the gear you own under Gear Owned (the equipment tab icon) and each method shows the best version you can use with it.
                Any quest or diary an item needs is shown under it in the list, not in the method's requirements.
                Everything starts ticked except the Crystal harpoon, because its crystal shards can cost more than the extra fish are worth.
                Anything you've unticked stays unticked.
              </p>
              <p>
                The app works out each combination from the gear's effect. A Fish barrel or Log basket adds 27 items to each bank trip.
                A Dragon or Crystal harpoon raises the catch chance by 20% or 35%, and the extra fish still have to be banked.
                The Smiths' uniform makes each dart tip action 4 ticks instead of 5. Expert mining gloves and Varrock armour 4 help on amethyst,
                and the Goldsmith gauntlets raise each gold bar from 22.5 to 56.2 XP. A full Angler's, Lumberjack, Prospector, Pyromancer or
                Carpenter's outfit adds 2.5% XP in its own skill. Bryophyta's staff saves 1 in 15 nature runes on Plank Make, but only with a
                Tome of Earth to replace the earth staff. A row uses a ticked item when it adds output or XP or saves supplies,
                even if that lowers profit, so untick anything you'd rather not use. With the RSN level filter on, items above your level are skipped.
              </p>
              <p>
                Cooking rows assume a normal range, not the Hosidius range or a Cooking cape, and burnt food gives no XP or GP. The chance to burn
                comes from your Cooking level when the RSN level filter is on, and from level 99 otherwise. Cooking gauntlets lower the burn chance for sharks and anglerfish only.
                Herblore potions use every ticked item that helps, and pick the Alchemist's amulet over the Amulet of chemistry when you have both.
                Untick the Amulet of chemistry if you'd rather not spend them.
              </p>
            </div>
            
            <div className="space-y-2">
              <h3 className="text-lg font-semibold text-accent">Why do the prices in this app differ from the official GE website?</h3>
              <p>
                The official Jagex website shows the "GE Guide Price," which only updates once per day and is artificially restricted by Jagex so that it cannot change by more than 5% in a single day. Because of this limit, the official website often heavily lags behind an item's true street value.
              </p>
              <p>
                This app uses the OSRS Wiki Prices API, which is powered by real-time crowdsourced data from RuneLite users. It tracks the exact GP amounts that items are actually being traded for right this second. It looks at the actual active high (insta-buy) and low (insta-sell) margins to give you a much more accurate estimate of true profit.
              </p>
            </div>
            
            <div id="market-depth-info" className="space-y-2">
              <h3 className="text-lg font-semibold text-accent">How is Market Depth calculated?</h3>
              <p>
                Market Depth compares what a method makes in an hour with how much of that item trades on the Grand Exchange in a day.
                For each output, the amount made per hour is divided by the number traded in the last 24 hours, using OSRS Wiki trade
                volumes (instant buys plus instant sells). Hover over a figure to see the numbers for each item.
              </p>
              <p>
                When a method has several outputs, the column shows the highest figure among outputs worth at least 10% of its hourly
                output value. That stops a rare, cheap drop from setting it. Coins, platinum tokens and untradeable items are left out,
                and an item nobody traded in the last 24 hours shows "No trades".
              </p>
              <p>
                Below 1%, the market takes your output easily. Between 1% and 10% (amber), a long session adds a noticeable share of
                the day's supply. At 10% or more (red), a few hours of output can push the price down, and the listed profit may not
                hold by the time you sell.
              </p>
              <p>
                Volumes include every GE trade of the item, whether it came from this method, another method or a PvM drop.
                A low figure tells you the market is deep. It doesn't tell you how many players run the method.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-semibold text-accent">Where do the AFK Time and XP/hr numbers come from?</h3>
              <p>
                All AFK times (uninterrupted typical seconds before requiring an interaction) and XP/hr rates are carefully referenced from the official <a href="https://oldschool.runescape.wiki/" target="_blank" rel="noreferrer" className="text-accent hover:underline">OSRS Wiki</a>. These are accurate estimations based on realistic high-level setups and modern mechanics (such as the automatic casting time of Plank Make or fixed timers for Shooting Stars).
              </p>
            </div>

            <div className="space-y-2 pt-4 border-t border-border-main">
              <h3 className="text-lg font-semibold text-accent">About</h3>
              <p>
                Created by Matthew Doyle. Check out my website at <a href="https://www.matthewd0yle.com" target="_blank" rel="noreferrer" className="text-accent hover:underline font-medium">www.matthewd0yle.com</a>
              </p>
            </div>
        </div>
      </div>
    </div>
  );
}

export default App;
