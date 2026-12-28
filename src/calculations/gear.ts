import type { ItemRate, Method, MethodAfk, MethodSource } from './profit.ts';
import { meetsSkillRequirements, type SkillLevels, type SkillName } from '../player/profile.ts';

// Every number in this file and in the `gearModel` blocks of methods.json is sourced or
// derived in docs/gear.md. Update that document whenever gear data changes.

export const gearGroups = ['Fishing', 'Woodcutting', 'Mining', 'Smithing', 'Cooking', 'Firemaking', 'Construction', 'Herblore', 'Magic'] as const;
export type GearGroup = (typeof gearGroups)[number];

export interface GearOption {
  id: string;
  name: string;
  /** The OSRS item shown as the gear's icon. */
  itemId: number;
  group: GearGroup;
  /** A short note shown under the name in the Gear Owned list. */
  hint?: string;
  /** Levels needed to use the item. A setup that uses it needs them too. */
  levels?: Partial<Record<SkillName, number>>;
  /** Quests and diaries the item needs. Shown in the Gear Owned list, not in the rows that use it. */
  requirements?: readonly string[];
  /** Starts unticked, because using the item can cost more than it earns. */
  startsUnticked?: true;
}

export const gearOptions = [
  { id: 'fish-barrel', name: 'Fish barrel', itemId: 25582, group: 'Fishing' },
  { id: 'dragon-harpoon', name: 'Dragon harpoon', itemId: 21028, group: 'Fishing', levels: { Fishing: 61 } },
  { id: 'crystal-harpoon', name: 'Crystal harpoon', itemId: 23762, group: 'Fishing', levels: { Fishing: 71 }, requirements: ['Song of the Elves'], startsUnticked: true },
  { id: 'anglers-outfit', name: "Angler's outfit", itemId: 13258, group: 'Fishing', hint: 'Full set', levels: { Fishing: 34 } },
  { id: 'log-basket', name: 'Log basket', itemId: 28140, group: 'Woodcutting', hint: 'A Forestry basket counts' },
  { id: 'lumberjack-outfit', name: 'Lumberjack outfit', itemId: 10941, group: 'Woodcutting', hint: 'Full set', levels: { Woodcutting: 44 } },
  { id: 'varrock-armour-4', name: 'Varrock armour 4', itemId: 13107, group: 'Mining', requirements: ['Varrock Elite Diary'] },
  { id: 'expert-mining-gloves', name: 'Expert mining gloves', itemId: 21392, group: 'Mining', levels: { Mining: 70 } },
  { id: 'prospector-kit', name: 'Prospector kit', itemId: 12013, group: 'Mining', hint: 'Full set. Varrock armour 4 can replace the jacket' },
  { id: 'double-ammo-mould', name: 'Double ammo mould', itemId: 27012, group: 'Smithing', requirements: ['Sleeping Giants'] },
  { id: 'smiths-uniform', name: "Smiths' uniform", itemId: 27023, group: 'Smithing', hint: 'Full set' },
  { id: 'goldsmith-gauntlets', name: 'Goldsmith gauntlets', itemId: 776, group: 'Smithing', requirements: ['Family Crest'] },
  { id: 'cooking-gauntlets', name: 'Cooking gauntlets', itemId: 775, group: 'Cooking', requirements: ['Family Crest'] },
  { id: 'pyromancer-outfit', name: 'Pyromancer outfit', itemId: 20708, group: 'Firemaking', hint: 'Full set' },
  { id: 'carpenters-outfit', name: "Carpenter's outfit", itemId: 24872, group: 'Construction', hint: 'Full set' },
  { id: 'amulet-of-chemistry', name: 'Amulet of chemistry', itemId: 21163, group: 'Herblore' },
  { id: 'alchemists-amulet', name: "Alchemist's amulet", itemId: 29990, group: 'Herblore' },
  { id: 'prescription-goggles', name: 'Prescription goggles', itemId: 29974, group: 'Herblore' },
  { id: 'reagent-pouch', name: 'Reagent pouch', itemId: 29996, group: 'Herblore' },
  { id: 'bryophytas-staff', name: "Bryophyta's staff", itemId: 22370, group: 'Magic', hint: 'Used with a Tome of Earth', levels: { Attack: 30, Magic: 30 } },
  { id: 'tome-of-earth', name: 'Tome of Earth', itemId: 30064, group: 'Magic', hint: 'Charged', levels: { Magic: 50 } },
] as const satisfies readonly GearOption[];
export type GearId = (typeof gearOptions)[number]['id'];
export const allGearIds: GearId[] = gearOptions.map(option => option.id);
/** The gear ticked for a new visitor. */
export const defaultGearIds: GearId[] = gearOptions.filter(option => !('startsUnticked' in option)).map(option => option.id);
const gearById = new Map<string, GearOption>(gearOptions.map(option => [option.id, option]));
export const ownedGearStorageKey = 'afk-ownedGear';

/** The options that existed when `afk-ownedGear` stored a plain array of owned IDs. */
const legacyGearIds: readonly string[] = ['fish-barrel', 'amulet-of-chemistry', 'alchemists-amulet', 'prescription-goggles', 'reagent-pouch'];

/** The saved selection lists what the player does not own, so options added later to a saved selection start ticked. */
export interface StoredGear {
  version: 2;
  notOwned: string[];
}

export function readOwnedGear(value: unknown): GearId[] {
  if (Array.isArray(value)) {
    // A legacy array listed owned gear out of the first five options. Newer options take their default.
    return allGearIds.filter(id => legacyGearIds.includes(id) ? value.includes(id) : defaultGearIds.includes(id));
  }
  if (typeof value === 'object' && value !== null && (value as StoredGear).version === 2 && Array.isArray((value as StoredGear).notOwned)) {
    const notOwned = (value as StoredGear).notOwned;
    return allGearIds.filter(id => !notOwned.includes(id));
  }
  return defaultGearIds;
}

export function storeOwnedGear(owned: readonly GearId[]): StoredGear {
  return { version: 2, notOwned: allGearIds.filter(id => !owned.includes(id)) };
}

/** A hand-written version of a method that needs extra gear. Omitted fields inherit from the base method. */
export interface MethodVariant {
  gear: GearId[];
  level?: number;
  afk?: MethodAfk;
  xp?: { perHour: number };
  inputs?: ItemRate[];
  outputs?: ItemRate[];
  requirements?: string[];
  notes?: string;
  source?: MethodSource;
}

/**
 * Herblore potion rates that gear changes. The first input must be the potion base
 * (one per potion made); every listed amount is for the setup without gear.
 */
export interface PotionGear {
  /** Doses per potion made. The amulets only add a dose to potions under 4 doses. */
  doses: number;
  /** Input that Prescription goggles save 10% of. */
  secondaryId: number;
  /** Rates when the Reagent pouch is used. Omit when the pouch does not help. */
  reagentPouch?: { potionsPerHour: number; typicalSeconds: number; interactionsPerHour: number };
}

/** A low/high pair from the OSRS Wiki's skilling success charts, out of 256. */
export interface SuccessChart {
  low: number;
  high: number;
}

/**
 * A method that fills an inventory and banks it. Give either the bank trip or the gather
 * rate; the base row's rate fixes the other: capacity / base rate = capacity / gather rate + trip.
 */
export interface TripModel {
  /** Items held per trip without gear. */
  capacity: number;
  /** Seconds per bank trip. */
  bankSeconds?: number;
  /** Items per hour while gathering or processing, with no time spent banking. */
  gatherPerHour?: number;
  /** Interactions that each bank trip takes. The rest of the row's interactions happen at a steady rate. */
  interactionsPerTrip: number;
  /** The items counted toward a trip, in the order a multi-fish spot rolls for them. */
  itemIds: number[];
  /** XP for each item in `itemIds`, when they differ. Without it, XP scales with the item count. */
  itemXp?: number[];
  /** Gear that changes these trips. */
  gear: GearId[];
  /** Harpoon catch charts for `itemIds`, used for the order multi-fish spots roll in. */
  catchCharts?: SuccessChart[];
}

/** The bank trip in hours and the gather rate per hour, one of them derived from the base rate. */
export function tripTiming(trip: TripModel, baseRate: number): { bankHours: number; gatherPerHour: number } {
  if (trip.gatherPerHour !== undefined) return { gatherPerHour: trip.gatherPerHour, bankHours: trip.capacity / baseRate - trip.capacity / trip.gatherPerHour };
  const bankHours = (trip.bankSeconds ?? 0) / 3600;
  return { bankHours, gatherPerHour: trip.capacity / (trip.capacity / baseRate - bankHours) };
}

/** Amethyst crystals, which deplete after a few ores and need a move to the next crystal. */
export interface CrystalMiningModel {
  /** Ores per inventory. */
  capacity: number;
  /** Seconds from a crystal depleting to mining the next one. */
  moveSeconds: number;
  /** Seconds per bank trip. */
  bankSeconds: number;
  interactionsPerTrip: number;
}

/** Cooking rows: the base row assumes nothing burns, and the chance to cook comes from these charts. */
export interface BurnModel {
  /** Where the row cooks, for example "Range". */
  location: string;
  chart: SuccessChart;
  /** The chart with Cooking gauntlets. Omit when they do not help this food. */
  gauntlets?: SuccessChart;
}

export interface GearModel {
  trip?: TripModel;
  crystalMining?: CrystalMiningModel;
  burn?: BurnModel;
  /** Plank Make: Bryophyta's staff, with a Tome of Earth for earth runes, saves 1 in 15 nature runes. */
  natureSave?: boolean;
  /** Set to false when the base row already assumes its skill's outfit is worn. */
  outfit?: false;
}

/**
 * A table row. Use `variants` (weakest to strongest) for hand-written setups,
 * `potionGear` for Herblore, and `gearModel` for the other calculated gear.
 */
export interface MethodDefinition extends Method {
  variants?: MethodVariant[];
  potionGear?: PotionGear;
  gearModel?: GearModel;
}

/**
 * The OSRS Wiki's skilling success formula: the chance out of 256 rises in a straight
 * line from `low` at level 1 to `high` at level 99, plus one, capped at 100%.
 */
export function successChance({ low, high }: SuccessChart, level: number): number {
  const value = Math.floor(low * (99 - level) / 98 + high * (level - 1) / 98 + 0.5) + 1;
  return Math.min(Math.max(value / 256, 0), 1);
}

/** The first level, up to 99, where a chart reaches 100%, or null if it never does. */
export function stopLevel(chart: SuccessChart): number | null {
  for (let level = 1; level <= 99; level++) if (successChance(chart, level) >= 1) return level;
  return null;
}

/** Each skill's +2.5% XP outfit (full set). */
export const skillOutfits: Partial<Record<string, GearId>> = {
  Fishing: 'anglers-outfit',
  Woodcutting: 'lumberjack-outfit',
  Mining: 'prospector-kit',
  Firemaking: 'pyromancer-outfit',
  Construction: 'carpenters-outfit',
};
const outfitXpBonus = 0.025;

const harpoons = [
  { gear: 'crystal-harpoon', catchMultiplier: 1.35 },
  { gear: 'dragon-harpoon', catchMultiplier: 1.2 },
] as const;
/** A crystal harpoon uses one charge per fish, and a crystal shard adds 100 charges. */
const crystalShard = { id: 23962, name: 'Crystal shard' };
const crystalShardCharges = 100;
/** A Fish barrel or Log basket holds 28 items and takes one inventory slot. */
const containerCapacity = 28;
/** Full Smiths' uniform: anvil actions take 4 ticks instead of 5. */
const smithsUniformSpeed = 5 / 4;
/** Amethyst crystals give 2-3 ores, or 3-4 with Expert mining gloves. */
const amethystOresPerCrystal = 2.5;
const amethystOresPerCrystalWithGloves = 3.5;
/** Varrock armour 4 gives a 10% chance of a second ore, with XP for both. */
const varrockArmourDoubleOre = 0.1;
/** Bryophyta's staff has a 1 in 15 chance to save the nature rune of a cast. */
const bryophytaSave = 1 / 15;
const natureRuneId = 561;

/** The setup being built: its numbers and the gear in use, the hand-written variant's first. */
interface Setup {
  method: Method;
  gear: GearId[];
}

const scaleRates = (items: ItemRate[], factor: number): ItemRate[] =>
  items.map(item => ({ ...item, amountPerHour: item.amountPerHour * factor }));

/** Scales the AFK figures by the change in interactions: fewer interactions mean longer AFK stretches. */
function scaleAfk(afk: MethodAfk, interactionsPerHour: number): MethodAfk {
  const factor = afk.interactionsPerHour / interactionsPerHour;
  return {
    ...afk,
    typicalSeconds: Math.round(afk.typicalSeconds * factor),
    ...(afk.maximumSeconds === undefined ? {} : { maximumSeconds: Math.round(afk.maximumSeconds * factor) }),
    interactionsPerHour: Math.round(interactionsPerHour),
  };
}

function meetsGearLevels(id: GearId, levels: SkillLevels | undefined): boolean {
  if (!levels) return true;
  return Object.entries(gearById.get(id)?.levels ?? {}).every(([skill, required]) => {
    const level = levels[skill as SkillName];
    return level === undefined || level >= required;
  });
}

// Extra-dose chance in percent, and the potions one Amulet of chemistry pays for in charges.
const amulets = [
  { gear: 'alchemists-amulet', chancePercent: 15, chargesPerChemistryAmulet: 10 },
  { gear: 'amulet-of-chemistry', chancePercent: 5, chargesPerChemistryAmulet: 5 },
] as const;
const amuletOfChemistry = { id: 21163, name: 'Amulet of chemistry' };

/**
 * Uses the best amulet owned plus goggles and pouch when owned; each is never worse
 * than going without. Integer arithmetic keeps the per-hour amounts exact.
 */
function applyPotionGear(setup: Setup, potion: PotionGear, can: (id: GearId) => boolean): Setup {
  const base = setup.method;
  const amulet = potion.doses < 4 ? amulets.find(option => can(option.gear)) : undefined;
  const goggles = can('prescription-goggles');
  const pouch = can('reagent-pouch') ? potion.reagentPouch : undefined;
  if (!amulet && !goggles && !pouch) return setup;

  const basePotions = base.inputs[0].amountPerHour;
  const potions = pouch?.potionsPerHour ?? basePotions;
  const scale = (amount: number) => amount * potions / basePotions;
  const inputs = base.inputs.map(input => ({
    ...input,
    amountPerHour: goggles && input.id === potion.secondaryId ? scale(input.amountPerHour) * 9 / 10 : scale(input.amountPerHour),
  }));
  if (amulet) inputs.push({ ...amuletOfChemistry, amountPerHour: potions * amulet.chancePercent / (100 * amulet.chargesPerChemistryAmulet) });
  const doseFactor = (amount: number) => amulet ? amount * (potion.doses * 100 + amulet.chancePercent) / (potion.doses * 100) : amount;

  const used: GearId[] = [...(amulet ? [amulet.gear] : []), ...(goggles ? ['prescription-goggles' as const] : []), ...(pouch ? ['reagent-pouch' as const] : [])];
  return {
    ...setup,
    gear: [...setup.gear, ...used],
    method: {
      ...base,
      afk: pouch ? { ...base.afk, typicalSeconds: pouch.typicalSeconds, interactionsPerHour: pouch.interactionsPerHour } : base.afk,
      xp: { perHour: scale(base.xp.perHour) },
      inputs,
      outputs: base.outputs.map(output => ({ ...output, amountPerHour: doseFactor(scale(output.amountPerHour)) })),
    },
  };
}

/**
 * Bank-trip gear. Containers add 27 items per trip, harpoons raise the catch chance and
 * the Smiths' uniform speeds up each action. The bank trip and the interactions that
 * are not part of it stay as the base row implies.
 */
function applyTripGear(setup: Setup, trip: TripModel, can: (id: GearId) => boolean, levels: SkillLevels | undefined): Setup {
  const base = setup.method;
  const usable = (id: GearId) => trip.gear.includes(id) && can(id);
  const container = (['fish-barrel', 'log-basket'] as const).find(usable);
  const harpoon = harpoons.find(option => usable(option.gear));
  const uniform = usable('smiths-uniform');
  if (!container && !harpoon && !uniform) return setup;

  const tripItems = [...base.outputs, ...base.inputs];
  const amounts = trip.itemIds.map(id => tripItems.find(item => item.id === id)?.amountPerHour ?? 0);
  const baseRate = amounts.reduce((sum, amount) => sum + amount, 0);
  const { bankHours, gatherPerHour: baseGather } = tripTiming(trip, baseRate);
  // Clamped at zero: a row whose interactions are all bank trips has none left over.
  const steadyInteractions = Math.max(0, base.afk.interactionsPerHour - trip.interactionsPerTrip * baseRate / trip.capacity);

  // A multi-fish spot rolls for each fish in turn, so a higher chance for the first fish
  // leaves fewer rolls for the next. Each fish's catch rate scales by its own factor.
  let multipliers = trip.itemIds.map(() => 1);
  if (harpoon) {
    const level = levels?.Fishing ?? 99;
    const chances = trip.catchCharts?.map(chart => successChance(chart, level)) ?? trip.itemIds.map(() => 0);
    let missBase = 1;
    let missGear = 1;
    multipliers = chances.map(chance => {
      const boosted = Math.min(1, chance * harpoon.catchMultiplier);
      const factor = trip.catchCharts ? (missGear * boosted) / (missBase * chance) : harpoon.catchMultiplier;
      missBase *= 1 - chance;
      missGear *= 1 - boosted;
      return factor;
    });
  }
  const gearedAmounts = amounts.map((amount, index) => amount * multipliers[index]);
  const catchFactor = gearedAmounts.reduce((sum, amount) => sum + amount, 0) / baseRate;

  const capacity = trip.capacity + (container ? containerCapacity - 1 : 0);
  const gatherPerHour = baseGather * catchFactor * (uniform ? smithsUniformSpeed : 1);
  const rate = capacity / (capacity / gatherPerHour + bankHours);
  const factor = rate / baseRate;
  // XP follows the mix of fish when a harpoon shifts it toward the first fish rolled.
  const xpEach = trip.itemXp ?? trip.itemIds.map(() => 1);
  const xpShift = gearedAmounts.reduce((sum, amount, index) => sum + amount * xpEach[index], 0) / catchFactor
    / amounts.reduce((sum, amount, index) => sum + amount * xpEach[index], 0);
  const share = (amount: number) => amount / catchFactor;
  const tripIndex = new Map(trip.itemIds.map((id, index) => [id, index]));
  const scaleItem = (item: ItemRate): ItemRate => {
    const index = tripIndex.get(item.id);
    return { ...item, amountPerHour: index === undefined ? item.amountPerHour * factor : share(gearedAmounts[index]) * factor };
  };
  const inputs = base.inputs.map(scaleItem);
  if (harpoon?.gear === 'crystal-harpoon') inputs.push({ ...crystalShard, amountPerHour: rate / crystalShardCharges });

  const used: GearId[] = [...(container ? [container] : []), ...(harpoon ? [harpoon.gear] : []), ...(uniform ? ['smiths-uniform' as const] : [])];
  return {
    ...setup,
    gear: [...setup.gear, ...used],
    method: {
      ...base,
      afk: scaleAfk(base.afk, steadyInteractions + trip.interactionsPerTrip * rate / capacity),
      xp: { perHour: Math.round(base.xp.perHour * factor * xpShift) },
      inputs,
      outputs: base.outputs.map(scaleItem),
    },
  };
}

/**
 * Amethyst: Expert mining gloves cut the moves between crystals, and Varrock armour 4 adds
 * a second ore (with XP) one time in ten, which also fills the inventory sooner.
 */
function applyCrystalMiningGear(setup: Setup, model: CrystalMiningModel, can: (id: GearId) => boolean): Setup {
  const base = setup.method;
  const gloves = can('expert-mining-gloves');
  const armour = can('varrock-armour-4');
  if (!gloves && !armour) return setup;

  const baseOres = base.outputs[0].amountPerHour;
  // Seconds of mining per successful roll, left over once moves and banking are taken out of the base rate.
  const miningSeconds = 3600 / baseOres - model.moveSeconds / amethystOresPerCrystal - model.bankSeconds / model.capacity;
  const steadyInteractions = base.afk.interactionsPerHour - baseOres / amethystOresPerCrystal - model.interactionsPerTrip * baseOres / model.capacity;

  const oresPerCrystal = gloves ? amethystOresPerCrystalWithGloves : amethystOresPerCrystal;
  const oresPerRoll = armour ? 1 + varrockArmourDoubleOre : 1;
  const rolls = 3600 / (miningSeconds + model.moveSeconds / oresPerCrystal + model.bankSeconds * oresPerRoll / model.capacity);
  const ores = rolls * oresPerRoll;
  const factor = ores / baseOres;

  const used: GearId[] = [...(armour ? ['varrock-armour-4' as const] : []), ...(gloves ? ['expert-mining-gloves' as const] : [])];
  return {
    ...setup,
    gear: [...setup.gear, ...used],
    method: {
      ...base,
      afk: scaleAfk(base.afk, steadyInteractions + rolls / oresPerCrystal + model.interactionsPerTrip * ores / model.capacity),
      xp: { perHour: Math.round(base.xp.perHour * factor) },
      outputs: scaleRates(base.outputs, factor),
    },
  };
}

/**
 * Cooking: the chance to cook at the player's level (99 when unknown) scales the cooked
 * food and the XP. Burnt food is worth nothing and gives no XP. Gauntlets are used
 * only when they raise the chance.
 */
function applyBurnChance(setup: Setup, burn: BurnModel, can: (id: GearId) => boolean, levels: SkillLevels | undefined): Setup {
  const base = setup.method;
  const level = levels?.Cooking ?? 99;
  const plain = successChance(burn.chart, level);
  const withGauntlets = burn.gauntlets ? successChance(burn.gauntlets, level) : 0;
  const gauntlets = burn.gauntlets !== undefined && can('cooking-gauntlets') && withGauntlets > plain;
  const chance = gauntlets ? withGauntlets : plain;
  return {
    ...setup,
    gear: gauntlets ? [...setup.gear, 'cooking-gauntlets'] : setup.gear,
    method: {
      ...base,
      xp: { perHour: Math.round(base.xp.perHour * chance) },
      outputs: scaleRates(base.outputs, chance),
    },
  };
}

/** Plank Make with Bryophyta's staff, and a Tome of Earth in the shield slot in place of an earth staff. */
function applyNatureSave(setup: Setup, can: (id: GearId) => boolean): Setup {
  if (!can('bryophytas-staff') || !can('tome-of-earth')) return setup;
  const base = setup.method;
  return {
    ...setup,
    gear: [...setup.gear, 'bryophytas-staff', 'tome-of-earth'],
    method: {
      ...base,
      inputs: base.inputs.map(input => input.id === natureRuneId ? { ...input, amountPerHour: input.amountPerHour * (1 - bryophytaSave) } : input),
    },
  };
}

function applyOutfit(setup: Setup, can: (id: GearId) => boolean): Setup {
  const outfit = skillOutfits[setup.method.skill];
  if (!outfit || !can(outfit) || setup.method.xp.perHour <= 0) return setup;
  return {
    ...setup,
    gear: [...setup.gear, outfit],
    method: { ...setup.method, xp: { perHour: Math.round(setup.method.xp.perHour * (1 + outfitXpBonus)) } },
  };
}

function applyVariant(base: Method, variant: MethodVariant): Method {
  return {
    ...base,
    level: variant.level ?? base.level,
    afk: variant.afk ?? base.afk,
    xp: variant.xp ?? base.xp,
    inputs: variant.inputs ?? base.inputs,
    outputs: variant.outputs ?? base.outputs,
    requirements: variant.requirements ?? base.requirements,
    ...(variant.notes !== undefined ? { notes: variant.notes } : {}),
    ...(variant.source !== undefined ? { source: variant.source } : {}),
  };
}

/**
 * Adds the gear's levels and lists the gear on the setup. Outfits only add XP, so they don't
 * raise the row's level. The setup keeps the row's ID,
 * name and requirements: the Gear Owned list shows the gear and what it needs.
 */
function finishSetup(setup: Setup): Method {
  const { method, gear } = setup;
  if (gear.length === 0) return method;
  let level = method.level;
  const additional: Partial<Record<SkillName, number>> = { ...method.additionalSkillRequirements };
  for (const id of gear) {
    if (id === skillOutfits[method.skill]) continue;
    for (const [skill, required] of Object.entries(gearById.get(id)?.levels ?? {}) as [SkillName, number][]) {
      if (skill === method.skill) level = Math.max(level, required);
      else additional[skill] = Math.max(additional[skill] ?? 0, required);
    }
  }
  return {
    ...method,
    gear,
    level,
    ...(Object.keys(additional).length > 0 ? { additionalSkillRequirements: additional } : {}),
  };
}

/**
 * Picks the strongest setup whose gear is owned and, when levels are given, whose
 * skill requirements are met. Calculated gear is used only when it helps the row
 * and the player can use it. Returns null when even the base method is ineligible.
 */
export function resolveMethod(definition: MethodDefinition, ownedGear: readonly GearId[], levels?: SkillLevels): Method | null {
  const { variants = [], potionGear, gearModel, ...base } = definition;
  const eligible = (method: Method) => !levels || meetsSkillRequirements(method, levels);
  if (!eligible(base)) return null;
  const can = (id: GearId) => ownedGear.includes(id) && meetsGearLevels(id, levels);

  let setup: Setup = { method: base, gear: [] };
  for (const variant of [...variants].reverse()) {
    if (!variant.gear.every(can)) continue;
    const method = applyVariant(base, variant);
    if (!eligible(method)) continue;
    setup = { method, gear: [...variant.gear] };
    break;
  }

  if (potionGear) setup = applyPotionGear(setup, potionGear, can);
  if (gearModel?.trip) setup = applyTripGear(setup, gearModel.trip, can, levels);
  if (gearModel?.crystalMining) setup = applyCrystalMiningGear(setup, gearModel.crystalMining, can);
  if (gearModel?.burn) setup = applyBurnChance(setup, gearModel.burn, can, levels);
  if (gearModel?.natureSave) setup = applyNatureSave(setup, can);
  if (gearModel?.outfit !== false) setup = applyOutfit(setup, can);
  return finishSetup(setup);
}

export function resolveMethods(definitions: readonly MethodDefinition[], ownedGear: readonly GearId[], levels?: SkillLevels): Method[] {
  return definitions.flatMap(definition => resolveMethod(definition, ownedGear, levels) ?? []);
}
