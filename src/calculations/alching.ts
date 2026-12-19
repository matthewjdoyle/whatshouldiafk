import type { Method } from './profit.ts';
import type { SkillLevels } from '../player/profile.ts';

/** Each High Level Alchemy cast uses one nature rune. A fire staff or tome covers the fire runes. */
export const natureRune = { id: 561, name: 'Nature rune' } as const;
export const highAlchemyLevel = 55;
export const highAlchStorageKey = 'afk-highAlch';

/**
 * Why players alch an item rather than sell it:
 * - `below-ge`: high alch, less a nature rune, usually beats the GE price after tax.
 * - `location`: the method runs far from the GE, so alching on the spot is easier.
 */
export type AlchReason = 'below-ge' | 'location';

export interface AlchItem {
  name: string;
  /** The item's High Level Alchemy value in coins (60% of its store value). */
  highAlch: number;
  reason: AlchReason;
  /** Base method IDs (rows in methods.json) where this applies. Omit to apply wherever the item is an output. */
  methods?: readonly string[];
}

const merchant = ['merchant-shipwrecks'] as const;
const fremennik = ['fremennik-shipwrecks'] as const;
const mercenary = ['mercenary-shipwrecks'] as const;
const shipwrecks = [...merchant, ...fremennik, ...mercenary] as const;

/**
 * Outputs that the High alch option values at their alch price. Items missing here
 * are always priced at the GE. `npm run check-alch` compares the list with live prices.
 */
export const alchItems: ReadonlyMap<number, AlchItem> = new Map<number, AlchItem>([
  // Fletching and Crafting products that alch for more than they sell for. Ruby amulets (u) only break even.
  [859, { name: 'Magic longbow', highAlch: 1536, reason: 'below-ge' }],
  [66, { name: 'Yew longbow (u)', highAlch: 384, reason: 'below-ge' }],
  [11085, { name: 'Ruby bracelet', highAlch: 1395, reason: 'below-ge' }],
  [11092, { name: 'Diamond bracelet', highAlch: 2295, reason: 'below-ge' }],
  [1681, { name: 'Diamond amulet (u)', highAlch: 2115, reason: 'below-ge' }],
  // Sailing repair kits. Wooden and oak kits barely cover the nature rune, and rosewood kits sell well above alch.
  [31970, { name: 'Teak repair kit', highAlch: 600, reason: 'below-ge' }],
  [31973, { name: 'Mahogany repair kit', highAlch: 1500, reason: 'below-ge' }],
  [31976, { name: 'Camphor repair kit', highAlch: 2100, reason: 'below-ge' }],
  [31979, { name: 'Ironwood repair kit', highAlch: 2400, reason: 'below-ge' }],
  // Equipment sorted from shipwreck salvage at sea.
  [1299, { name: 'Mithril longsword', highAlch: 780, reason: 'location', methods: mercenary }],
  [1301, { name: 'Adamant longsword', highAlch: 1920, reason: 'location', methods: mercenary }],
  [1303, { name: 'Rune longsword', highAlch: 19200, reason: 'location', methods: mercenary }],
  [1317, { name: 'Adamant 2h sword', highAlch: 3840, reason: 'location', methods: mercenary }],
  [892, { name: 'Rune arrow', highAlch: 240, reason: 'location', methods: mercenary }],
  [1135, { name: "Green d'hide body", highAlch: 4680, reason: 'location', methods: mercenary }],
  [1731, { name: 'Amulet of power', highAlch: 2115, reason: 'location', methods: mercenary }],
  [1247, { name: 'Rune spear', highAlch: 12480, reason: 'location', methods: merchant }],
  [1249, { name: 'Dragon spear', highAlch: 37440, reason: 'location', methods: merchant }],
  [2366, { name: 'Shield left half', highAlch: 66000, reason: 'location', methods: merchant }],
  [31914, { name: 'Rune cannonball', highAlch: 840, reason: 'location', methods: shipwrecks }],
  [3749, { name: 'Archer helm', highAlch: 36000, reason: 'location', methods: fremennik }],
  [3751, { name: 'Berserker helm', highAlch: 36000, reason: 'location', methods: fremennik }],
  [3753, { name: 'Warrior helm', highAlch: 36000, reason: 'location', methods: fremennik }],
  [3755, { name: 'Farseer helm', highAlch: 36000, reason: 'location', methods: fremennik }],
]);

/** The alch entry for an output of this method, if the High alch option should apply to it. */
export function getAlchItem(itemId: number, method: Pick<Method, 'id' | 'baseId'>): AlchItem | undefined {
  const item = alchItems.get(itemId);
  if (!item) return undefined;
  return !item.methods || item.methods.includes(method.baseId ?? method.id) ? item : undefined;
}

/** Unknown Magic levels do not block alching, matching the RSN level filter. */
export function canHighAlch(levels?: SkillLevels): boolean {
  const magic = levels?.Magic;
  return magic === undefined || magic >= highAlchemyLevel;
}
