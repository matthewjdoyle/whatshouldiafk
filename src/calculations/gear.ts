import type { ItemRate, Method, MethodAfk, MethodSource } from './profit.ts';
import { meetsSkillRequirements, type SkillLevels } from '../player/profile.ts';

// itemId is the OSRS item shown as the gear's icon.
export const gearOptions = [
  { id: 'fish-barrel', name: 'Fish barrel', itemId: 25582 },
  { id: 'amulet-of-chemistry', name: 'Amulet of chemistry', itemId: 21163 },
  { id: 'alchemists-amulet', name: "Alchemist's amulet", itemId: 29990 },
  { id: 'prescription-goggles', name: 'Prescription goggles', itemId: 29974 },
  { id: 'reagent-pouch', name: 'Reagent pouch', itemId: 29996 },
] as const;
export type GearId = (typeof gearOptions)[number]['id'];
export const allGearIds: GearId[] = gearOptions.map(option => option.id);
export const ownedGearStorageKey = 'afk-ownedGear';

/** A version of a method that needs extra gear. Omitted fields inherit from the base method. */
export interface MethodVariant {
  id: string;
  name: string;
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

/**
 * A table row. Use `variants` (weakest to strongest) for hand-written setups,
 * or `potionGear` to calculate every Herblore gear combination.
 */
export interface MethodDefinition extends Method {
  variants?: MethodVariant[];
  potionGear?: PotionGear;
}

export function readOwnedGear(value: unknown): GearId[] {
  if (!Array.isArray(value)) return allGearIds;
  return allGearIds.filter(id => value.includes(id));
}

function applyVariant(base: Method, variant: MethodVariant): Method {
  return {
    ...base,
    id: variant.id,
    baseId: base.id,
    name: variant.name,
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

// Extra-dose chance in percent, and the potions one Amulet of chemistry pays for in charges.
const amulets = [
  { gear: 'alchemists-amulet', label: "Alchemist's", chancePercent: 15, chargesPerChemistryAmulet: 10 },
  { gear: 'amulet-of-chemistry', label: 'Chemistry', chancePercent: 5, chargesPerChemistryAmulet: 5 },
] as const;
const amuletOfChemistry = { id: 21163, name: 'Amulet of chemistry' };

/**
 * Uses the best amulet owned plus goggles and pouch when owned; each is never worse
 * than going without. Integer arithmetic keeps the per-hour amounts exact.
 */
function applyPotionGear(base: Method, potion: PotionGear, ownedGear: readonly GearId[]): Method {
  const amulet = potion.doses < 4 ? amulets.find(option => ownedGear.includes(option.gear)) : undefined;
  const goggles = ownedGear.includes('prescription-goggles');
  const pouch = ownedGear.includes('reagent-pouch') ? potion.reagentPouch : undefined;

  const basePotions = base.inputs[0].amountPerHour;
  const potions = pouch?.potionsPerHour ?? basePotions;
  const scale = (amount: number) => amount * potions / basePotions;
  const inputs = base.inputs.map(input => ({
    ...input,
    amountPerHour: goggles && input.id === potion.secondaryId ? scale(input.amountPerHour) * 9 / 10 : scale(input.amountPerHour),
  }));
  if (amulet) inputs.push({ ...amuletOfChemistry, amountPerHour: potions * amulet.chancePercent / (100 * amulet.chargesPerChemistryAmulet) });
  const doseFactor = (amount: number) => amulet ? amount * (potion.doses * 100 + amulet.chancePercent) / (potion.doses * 100) : amount;

  // The setup appears in the name, so the gear is not repeated in the requirements.
  const used = [
    ...(amulet ? [{ id: amulet.gear, label: amulet.label }] : []),
    ...(goggles ? [{ id: 'prescription-goggles', label: 'Goggles' }] : []),
    ...(pouch ? [{ id: 'reagent-pouch', label: 'Reagent Pouch' }] : []),
  ];
  if (used.length === 0) return base;
  return {
    ...base,
    id: [base.id, ...used.map(gear => gear.id)].join('-'),
    baseId: base.id,
    name: `${base.name} (${used.map(gear => gear.label).join(' + ')})`,
    afk: pouch ? { ...base.afk, typicalSeconds: pouch.typicalSeconds, interactionsPerHour: pouch.interactionsPerHour } : base.afk,
    xp: { perHour: scale(base.xp.perHour) },
    inputs,
    outputs: base.outputs.map(output => ({ ...output, amountPerHour: doseFactor(scale(output.amountPerHour)) })),
  };
}

/**
 * Picks the strongest setup whose gear is owned and, when levels are given, whose
 * skill requirements are met. Returns null when even the base method is ineligible.
 */
export function resolveMethod(definition: MethodDefinition, ownedGear: readonly GearId[], levels?: SkillLevels): Method | null {
  const { variants = [], potionGear, ...base } = definition;
  const eligible = (method: Method) => !levels || meetsSkillRequirements(method, levels);
  if (potionGear) return eligible(base) ? applyPotionGear(base, potionGear, ownedGear) : null;
  for (const variant of [...variants].reverse()) {
    if (!variant.gear.every(id => ownedGear.includes(id))) continue;
    const method = applyVariant(base, variant);
    if (eligible(method)) return method;
  }
  return eligible(base) ? base : null;
}

export function resolveMethods(definitions: readonly MethodDefinition[], ownedGear: readonly GearId[], levels?: SkillLevels): Method[] {
  return definitions.flatMap(definition => resolveMethod(definition, ownedGear, levels) ?? []);
}
