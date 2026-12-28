# Gear

The Gear Owned filter changes rows in the table but never adds or removes them. Each row in [`methods.json`](../src/data/methods.json) shows the best setup your ticked gear allows, and with the RSN level filter on, one your levels can use. This page covers how that setup is picked, what each gear item does to the numbers, and what the app leaves out.

Every number here comes from the [OSRS Wiki](https://oldschool.runescape.wiki/) or is worked out on this page. If you change gear data in [`gear.ts`](../src/calculations/gear.ts) or a `gearModel` block in `methods.json`, update this page in the same change. Tests for every item are in [`tests/gear.test.mjs`](../tests/gear.test.mjs).

## How a setup is chosen

[`resolveMethod`](../src/calculations/gear.ts) builds a row's setup in this order:

1. If the row has hand-written `variants`, it takes the last one whose gear is all ticked and whose level you meet. Variants are listed from weakest to strongest.
2. It applies each calculated model the row declares, in this order: Herblore `potionGear`, bank trips (`trip`), amethyst (`crystalMining`), burn chance (`burn`), nature-rune saving (`natureSave`), then the skill outfit.
3. A calculated item is used when it's ticked, when your known levels meet its own requirement, and when the row's model uses it. A model takes gear for more output, XP or savings even when that makes another figure worse. A harpoon without the Fish barrel means more bank trips, so AFK time drops and interactions rise, and the Crystal harpoon adds crystal shards to the cost. Untick an item to see the row without it. Unknown levels never block an item, so without an RSN every ticked item applies. Where items do the same job, the row takes the strongest one you can use: the Crystal harpoon over the Dragon harpoon, and the Alchemist's amulet over the Amulet of chemistry. The Crystal harpoon works without the Dragon harpoon ticked.
4. The setup keeps the row's name. When gear changes a row's numbers, an asterisk follows the name. Hovering over it or focusing it lists the gear in use, with each item's icon. The cooking burn chance applies with or without gear, so it adds no asterisk.
5. The setup keeps the row's ID, whatever gear it uses, so graph selections, High alch entries and code that checks a row's ID still match. The gear in use is in the setup's `gear` list, hand-written variant first, then each calculated item in the order above. A setup with no gear has no `gear` list. Variants in `methods.json` have no ID of their own.
6. The setup keeps the row's requirements. The gear isn't listed there, and neither are the quests and diaries it needs; those show under the item in the Gear Owned list as "Needs …". A level the gear needs raises the row's level if it's in the row's skill, and is added to the row's other skill requirements if not. Skill outfits are the exception: they only add XP, so they never change the row's level.

### Saved gear

The selection is saved in `afk-ownedGear` as `{ "version": 2, "notOwned": [...] }`. With nothing saved, everything is ticked except the Crystal harpoon ([why](#dragon-harpoon-and-crystal-harpoon)). Because the save lists what you don't own, gear added in a later update starts ticked. Older saves held an array of owned IDs from the first five options (Fish barrel, the two amulets, Prescription goggles and Reagent pouch). Reading an old save keeps those five as saved and gives every newer option its default. Unknown IDs are ignored.

### Bank trips

The Fish barrel on sharks and tuna, both harpoons, the Log basket and the Smiths' uniform share one model. Each row gives its `capacity` (C, items per trip), the `itemIds` that fill a trip, its `interactionsPerTrip` (k), and either the bank trip (B) or the gather rate while working (g). The row's base rate (L) fixes whichever of B and g is missing:

C / L = C / g + B

A Fish barrel or Log basket holds 28 items but takes an inventory slot, so it raises C to C + 27. A harpoon raises the catch chance, and the Smiths' uniform shortens each action, so both raise g. The bank trip B stays the same, and the new rate is:

L′ = C′ / (C′ / g′ + B)

Every other input and output, and the XP, scales by L′ / L. Faster gathering only shortens the gathering part of each trip, so a 20% better catch chance gives less than 20% more fish per hour.

The interactions that aren't part of a bank trip, such as fishing spots moving, stay at their base rate, m = I − k × L / C (zero if that comes out negative). With gear, interactions/hr is I′ = m + k × L′ / C′, and the typical and maximum AFK times scale by I / I′, so fewer interactions mean longer AFK stretches. Calculated setups round XP, interactions and seconds to whole numbers.

## Gear items

Each section says what the item does, which rows and fields it changes, the formula and assumptions, what it requires, and where the figures come from. "Base" means the row with no gear ticked. The tables label each setup by its row and gear, such as "Sharks (Fish Barrel)", but the table itself shows only the row's name.

### Fish barrel

The Fish barrel holds 28 raw fish, fills itself while open, and can only be emptied at a bank or deposit box ([Fish barrel](https://oldschool.runescape.wiki/w/Fish_barrel)). It needs no quest or level.

Sharks and Tuna & Swordfish now use the bank-trip model, so the barrel can combine with a harpoon. Karambwans, Dark crabs, Cave eels, Lobsters, Fly Fishing and Barbarian Fishing keep their hand-written variants.

The harpoon goes in the inventory, so a trip is C = 27 fish without the barrel and 26 + 28 = 54 with it. The barrel's old hand-written rates give two equations that fix the catch rate and the bank trip. For sharks (130 base, 135 with the barrel), 27 / g + B = 27 / 130 and 54 / g + B = 54 / 135, so g = 140.4 sharks/hr and B = 0.01539 h = 55.4 s. For Tuna & Swordfish (400 and 420 fish/hr), the same equations give g = 442 fish/hr and B = 23.1 s. Interactions per trip come from the old barrel figures the same way. For sharks, (24 − 17) / (130/27 − 135/54) = 3.02, rounded to 3. For Tuna & Swordfish, (50 − 33) / (400/27 − 420/54) = 2.42, used as 2.4.

| Setup | Fish/hr | XP/hr | AFK (s) | Interactions/hr |
|---|---|---|---|---|
| Sharks | 130 | 14,300 | 150 | 24 |
| Sharks (Fish Barrel), old | 135 | 14,850 | 210 | 17 |
| Sharks (Fish Barrel), calculated | 135 | 14,850 | 211 | 17 |
| Tuna & Swordfish (Fish Barrel), old | 190 + 230 | 37,400 | 110 | 33 |
| Tuna & Swordfish (Fish Barrel), calculated | 189 + 231 | 37,377 | 106 | 33 |

Tuna XP now follows the mix of fish. Swordfish give 100 XP and tuna 80, and 180 × 100 + 220 × 80 = 35,600 is the base XP.

### Dragon harpoon and Crystal harpoon

The Dragon harpoon catches fish 20% more often than a regular harpoon and needs 61 Fishing to use ([Dragon harpoon](https://oldschool.runescape.wiki/w/Dragon_harpoon)). The Crystal harpoon catches them 35% more often and needs 71 Fishing ([Crystal harpoon](https://oldschool.runescape.wiki/w/Crystal_harpoon), [Fishing](https://oldschool.runescape.wiki/w/Fishing)). It's made by crystal singing, which needs Song of the Elves, and it uses one charge per fish. One crystal shard adds 100 charges. The catch charts agree with these figures: each harpoon's low/high values are the regular harpoon's times 1.2 or 1.35, rounded down. Sharks go from 3–40 to 3–48 with the Dragon harpoon and 4–54 with the Crystal harpoon ([Raw shark](https://oldschool.runescape.wiki/w/Raw_shark)).

Both harpoons apply to Sharks and to Tuna & Swordfish, and change fish/hr, XP/hr, AFK time and interactions. The Crystal harpoon also adds one crystal shard (item 23962) per 100 fish as an input. Shards can't be sold on the GE, so they're priced at the cheapest crystal seed that exchanges for them ([Untradeable items](conversions.md)).

The Crystal harpoon starts unticked because those shards can cost more than the extra fish are worth. At GE prices on 27 December 2026, with the Fish barrel, Tuna & Swordfish made about 50k GP/hr with the Dragon harpoon and lost about 52k with the Crystal harpoon. Sharks made about 80k and 53k. Tick it if you want the XP.

They use the bank-trip model with g′ = g × the catch factor, which for sharks is 1.2 or 1.35. Tuna and swordfish share a spot that rolls for swordfish first, then tuna, so a better swordfish chance leaves fewer rolls for tuna. At level 99 the chance per roll is s = 49/256 for swordfish (the 4–48 chart, [Raw swordfish](https://oldschool.runescape.wiki/w/Raw_swordfish)) and 65/256 for tuna (the 8–64 chart, [Raw tuna](https://oldschool.runescape.wiki/w/Raw_tuna)). With a harpoon factor f, swordfish catches scale by f and tuna catches by f × (1 − f × s) / (1 − s), which is 1.143 with the Dragon harpoon and 1.238 with the Crystal harpoon. The level is your Fishing level when the RSN level filter is on and the level is known, and 99 otherwise.

| Setup | Fish/hr | XP/hr | AFK (s) | Interactions/hr |
|---|---|---|---|---|
| Sharks (Dragon harpoon) | 153.7 | 16,909 | 135 | 27 |
| Sharks (Crystal harpoon) | 171.1 | 18,817 | 126 | 29 |
| Sharks (Fish Barrel + Dragon harpoon) | 160.8 | 17,684 | 195 | 18 |
| Sharks (Fish Barrel + Crystal harpoon) | 179.8 | 19,781 | 184 | 20 |
| Tuna & Swordfish (Dragon harpoon) | 212.6 + 247.5 | 41,061 | 63 | 55 |
| Tuna & Swordfish (Crystal harpoon) | 236.5 + 265.1 | 44,861 | 59 | 59 |
| Tuna & Swordfish (Fish Barrel + Dragon harpoon) | 224.9 + 261.8 | 43,436 | 97 | 36 |
| Tuna & Swordfish (Fish Barrel + Crystal harpoon) | 251.5 + 281.9 | 47,705 | 92 | 38 |

Without the barrel, a harpoon means more bank trips, which raises interactions and shortens the AFK time. The harpoon is assumed to stay in the inventory, since wielding it to free a slot needs 60 or 70 Attack. The Fishing Guild's invisible +7 boost isn't added.

The Dragon harpoon raises the Tuna & Swordfish setup's level from 50 to 61, and the Crystal harpoon raises it to 71. The Crystal harpoon's Song of the Elves requirement shows in the Gear Owned list. With the RSN level filter on, a player with 65 Fishing gets the Dragon harpoon even when the Crystal harpoon is ticked.

### Angler's outfit

The full set gives 2.5% more Fishing XP from all Fishing activities except drift net fishing and Fishing Trawler. Equipping it needs 34 Fishing, and the Spirit angler's outfit counts too ([Angler's outfit](https://oldschool.runescape.wiki/w/Angler%27s_outfit), [Spirit angler's outfit](https://oldschool.runescape.wiki/w/Spirit_angler%27s_outfit)).

It applies to every Fishing row except Minnows, and multiplies XP/hr by 1.025. Fly Fishing starts at 30, below the outfit's 34. The row still shows level 30, and with the RSN level filter on, the bonus is left out until you reach 34. Each row's XP/hr is treated as all Fishing XP.

The minnow platform needs the full outfit to get in ([Minnow](https://oldschool.runescape.wiki/w/Minnow)), so every player there already owns it. The Minnows row has `"outfit": false` and keeps its listed XP, so the bonus isn't counted twice. The wiki's minnow rates don't say whether they include it.

### Log basket

The Log basket holds 28 logs of any type, and chopped logs go straight in while it's open ([Log basket](https://oldschool.runescape.wiki/w/Log_basket)). A Forestry basket works the same way and also holds 28 ([Forestry basket](https://oldschool.runescape.wiki/w/Forestry_basket)), so ticking Log basket covers both. It's bought at the Forestry shop and needs no quest.

It applies to Redwoods, Magic trees, Yew trees and Camphor trees, and changes logs/hr, XP/hr, AFK time and interactions.

These rows use the bank-trip model with C = 28 without the basket (axe wielded) and 27 + 28 = 55 with it, and one interaction per trip. No bank trip is given for these trees, so B is estimated from the wiki's map coordinates. The distance is the number of tiles between tree and bank, counting a diagonal step as one tile. Running covers 2 tiles per 0.6-second tick ([Game tick](https://oldschool.runescape.wiki/w/Game_tick), [Energy](https://oldschool.runescape.wiki/w/Energy)), and opening the bank, depositing and emptying the basket are assumed to take 3 ticks. Distances are averaged over the trees at each spot, because trees deplete and you move between them.

| Row | Location and route | Average tiles one way | Bank trip B |
|---|---|---|---|
| Redwoods | Woodcutting Guild. Bank chest (1592, 3475) to the rope ladder (1575, 3483): 17 tiles. Ladder to the first-floor sections at (1572, 3482–3483): 3 tiles. Two climbs, assumed 2 ticks each | 20 | (20 + 4 + 3) × 0.6 = 16.2 s |
| Magic trees | Woodcutting Guild, 8 trees at x 1577–1580, y 3482–3492, to the bank chest | 14.6 | (14.6 + 3) × 0.6 = 10.6 s |
| Yew trees | Woodcutting Guild, 9 trees inside the guild, to the bank chest. The nearest is 8 tiles away | 14.7 | (14.7 + 3) × 0.6 = 10.6 s |
| Camphor trees | The Sacred Grove, 8 trees, to the deposit box at (3201, 2467) | 14.75 | (14.75 + 3) × 0.6 = 10.7 s |

Coordinates come from the [Bank chest](https://oldschool.runescape.wiki/w/Bank_chest), [Redwood tree](https://oldschool.runescape.wiki/w/Redwood_tree), [Rope ladder (Redwood tree)](https://oldschool.runescape.wiki/w/Rope_ladder_(Redwood_tree)), [Magic tree](https://oldschool.runescape.wiki/w/Magic_tree), [Yew tree](https://oldschool.runescape.wiki/w/Yew_tree), [Camphor tree](https://oldschool.runescape.wiki/w/Camphor_tree) and [Bank Deposit Box](https://oldschool.runescape.wiki/w/Bank_Deposit_Box) pages. Paths are taken as straight lines through any walls, and the ladder and bank times are estimates.

| Setup | Logs/hr | XP/hr | AFK (s) | Interactions/hr |
|---|---|---|---|---|
| Redwoods → Log basket | 170 → 172.3 | 65,000 → 65,884 | 260 → 329 | 14 → 11 |
| Magic trees → Log basket | 120 → 120.7 | 30,000 → 30,187 | 200 → 226 | 18 → 16 |
| Yew trees → Log basket | 220 → 222.5 | 40,000 → 40,460 | 150 → 178 | 24 → 20 |
| Camphor trees → Log basket | 575 → 592.8 | 82,513 → 85,062 | 120 → 178 | 30 → 20 |

The trips are short, so the basket adds few logs. What it buys is longer stretches between bank trips.

### Lumberjack outfit

The full set gives 2.5% more Woodcutting XP, and equipping any piece needs 44 Woodcutting ([Lumberjack outfit](https://oldschool.runescape.wiki/w/Lumberjack_outfit)), which is below every Woodcutting row's level.

It applies to every Woodcutting row and multiplies XP/hr by 1.025. That includes Ironwood trees, Rosewood trees and Seeking Dragon Arrows (Engorged Tree), whose XP is Woodcutting XP from chopping ([Engorged bloodwood tree](https://oldschool.runescape.wiki/w/Engorged_bloodwood_tree)).

### Varrock armour 4

Varrock armour 4 gives a 10% chance to mine two ores, with XP for both ([Varrock armour 4](https://oldschool.runescape.wiki/w/Varrock_armour_4)), and the effect works on amethyst ([Amethyst](https://oldschool.runescape.wiki/w/Amethyst)). It also counts as the prospector jacket for the Prospector kit's XP bonus, so the two stack. It comes from the Varrock Elite Diary, which the Gear Owned list notes.

It applies to Amethyst only, and changes ores/hr, XP/hr and, through extra bank trips, interactions. It doesn't work in the Motherlode Mine ([Motherlode Mine](https://oldschool.runescape.wiki/w/Motherlode_Mine)) or on shooting stars ([Shooting Stars](https://oldschool.runescape.wiki/w/Shooting_Stars)).

The amethyst model is under [Expert mining gloves](#expert-mining-gloves). With the armour, each successful roll gives 1.1 ores, and XP follows the ore count.

### Expert mining gloves

An amethyst crystal gives 2–3 ores before it depletes, or 3–4 with Expert mining gloves ([Amethyst crystals](https://oldschool.runescape.wiki/w/Amethyst_crystals)). Wearing them needs 70 Mining ([Expert mining gloves](https://oldschool.runescape.wiki/w/Expert_mining_gloves)), which is below the row's 92.

They apply to Amethyst only, and change ores/hr, XP/hr, AFK time and interactions.

The gloves save the time spent moving to the next crystal. Each crystal is assumed to give the middle of its range, n = 2.5 ores without the gloves and 3.5 with them, with each count equally likely. The extra ore from Varrock armour 4 is assumed not to count toward depleting a crystal. Every successful roll then takes t + M / n + B × v / C seconds, where:

- t is the mining time per ore. The base rate fixes it at t = 3600 / 91 − 1.2 / 2.5 − 12.9 / 28 = 38.6 s. That's close to the 4.3% success chance at 99 with a crystal pickaxe rolling every 2.75 ticks (1.65 s), which gives 1.65 / 0.043 = 38.4 s ([Amethyst crystals](https://oldschool.runescape.wiki/w/Amethyst_crystals), [Mining](https://oldschool.runescape.wiki/w/Mining)).
- M = 1.2 s per move: one tick to run to the next crystal, on average 1.08 tiles away in the open area, and one tick to start mining.
- B = 12.9 s per bank trip. The 26 crystals in the open south-east area are on average 18.4 tiles from the deposit box at (3013, 9720), so B = (18.4 + 3) × 0.6. Coordinates come from the Amethyst crystals and Bank Deposit Box pages.
- v is the ores per roll, 1 or 1.1 with Varrock armour 4.
- C = 28 ores, with the pickaxe wielded.

Rolls/hr is 3600 divided by that time, and ores/hr is rolls/hr × v. Interactions are one per crystal and one per bank trip, plus the base row's leftover of 45 − 91/2.5 − 91/28 = 5.35/hr.

| Setup | Ores/hr | XP/hr | AFK (s) | Interactions/hr |
|---|---|---|---|---|
| Amethyst | 91 | 22,000 | 80 | 45 |
| Amethyst (Expert mining gloves) | 91.3 | 22,077 | 104 | 35 |
| Amethyst (Varrock armour 4) | 100 | 24,172 | 80 | 45 |
| Amethyst (Varrock armour 4 + Expert mining gloves) | 100.3 | 24,256 | 103 | 35 |

The base row assumes you react the moment a crystal runs out, so the gloves add few ores. They save about ten clicks an hour.

### Prospector kit

The full set gives 2.5% more Mining XP, and Varrock armour 4 can replace the jacket ([Prospector kit](https://oldschool.runescape.wiki/w/Prospector_kit)). On shooting stars, 32 XP per stardust becomes 32.8 with the full kit ([Shooting Stars](https://oldschool.runescape.wiki/w/Shooting_Stars)). It has no requirements.

It applies to Amethyst, Shooting Stars and Motherlode Mine (Upper Level), and multiplies XP/hr by 1.025. On amethyst it stacks after Varrock armour 4 and the gloves.

### Double ammo mould

The Double ammo mould makes 8 cannonballs from 2 bars per action, in the same 8 ticks the regular mould takes to make 4 from 1 bar ([Double ammo mould](https://oldschool.runescape.wiki/w/Double_ammo_mould)).

The separate Cannonballs (Double Ammo) row is now a variant of Cannonballs. It keeps its old figures: 1,080 steel bars into 4,320 cannonballs an hour, 27,648 XP/hr, 80 s AFK and 44 interactions/hr. The base row is renamed from "Cannonballs (Standard)" to "Cannonballs", which both setups show.

The mould needs Sleeping Giants, which the Gear Owned list notes. The mould is bought from the Giants' Foundry, which Sleeping Giants unlocks, and the [steel cannonball](https://oldschool.runescape.wiki/w/Steel_cannonball) recipe lists that quest. The mould's own page names only Dwarf Cannon, which the base row already requires.

### Smiths' uniform

Each piece gives a 20% chance to make an anvil action 4 ticks instead of 5, and the full set does it every time ([Smiths' Uniform](https://oldschool.runescape.wiki/w/Smiths%27_Uniform)). It works only at anvils, so it doesn't change Cannonballs or Smelting Gold Bars. The set costs 15,000 Foundry Reputation and has no other requirements.

It applies to Steel, Mithril, Adamant and Rune dart tips, and changes bars and dart tips per hour, XP/hr, AFK time and interactions.

A dart tip action takes 5 ticks, which is 3 s per bar or 1,200 bars/hr while smithing ([Steel dart tip](https://oldschool.runescape.wiki/w/Steel_dart_tip)). With the hammer in the inventory a trip is C = 27 bars, which matches the rows' 81-second AFK time (27 × 3 s). The base rate of 1,060 bars/hr fixes the bank trip at B = 27/1060 − 27/1200 hours = 10.7 s. With the uniform, g′ = 1,500 bars/hr, so L′ = 27 / (27/1500 + 10.7/3600) = 1,287.4 bars/hr. That's 21.5% more instead of 25%, because the bank trip takes as long as before. Each trip is one interaction. The steel row lists fewer interactions than trips, so its leftover is set to zero.

| Setup | Bars/hr | XP/hr | AFK (s) | Interactions/hr |
|---|---|---|---|---|
| Steel dart tips → Smiths' uniform | 1,060 → 1,287.4 | 39,750 → 48,279 | 81 → 66 | 39 → 48 |
| Mithril dart tips → Smiths' uniform | 1,060 → 1,287.4 | 53,000 → 64,372 | 81 → 68 | 44 → 52 |
| Adamant dart tips → Smiths' uniform | 1,060 → 1,287.4 | 66,250 → 80,466 | 81 → 68 | 44 → 52 |
| Rune dart tips → Smiths' uniform | 1,060 → 1,287.4 | 79,500 → 96,559 | 81 → 68 | 44 → 52 |

### Goldsmith gauntlets

The Goldsmith gauntlets raise the XP per gold bar from 22.5 to 56.2 ([Goldsmith gauntlets](https://oldschool.runescape.wiki/w/Goldsmith_gauntlets), [Gold bar](https://oldschool.runescape.wiki/w/Gold_bar)).

They apply to Smelting Gold Bars (Edgeville) as a hand-written variant, and change only the XP. The base is 1,600 × 22.5 = 36,000 XP/hr, and with the gauntlets it's 1,600 × 56.2 = 89,920 XP/hr. The row used to assume the gauntlets at 90,000 XP/hr and list them as a requirement. That requirement is gone. The gauntlets' Family Crest requirement shows in the Gear Owned list.

Both pairs of gauntlets are Family Crest rewards, and you hold one pair at a time. Changing pairs costs 25,000 coins, and the Family Pest miniquest lets you own both ([Family Crest](https://oldschool.runescape.wiki/w/Family_Crest)). The app doesn't enforce this: tick both and each row uses its own pair.

### Cooking gauntlets and burn chance

The cooking rows used to assume nothing burns. Every cooking row now uses the chance to cook at your Cooking level when the RSN level filter is on and the level is known, and at 99 otherwise. The rows assume a normal range, such as the one next to the bank in Catherby. The Hosidius range, the Lumbridge Castle range and the Cooking cape aren't modelled. The chance comes from the wiki's skilling success formula ([Module:Skilling success chart](https://oldschool.runescape.wiki/w/Module:Skilling_success_chart)):

chance = (⌊low × (99 − L) / 98 + high × (L − 1) / 98 + 0.5⌋ + 1) / 256, up to 100%

Burnt fish give no XP ([Cooking](https://oldschool.runescape.wiki/w/Cooking)) and are worth nothing. Every raw fish is still bought, but only cooked fish are sold, and XP is 1,300 × XP each × chance. The Shark row's XP before burning is now 1,300 × 210 = 273,000 (it was 250,000), and Manta rays' is 1,300 × 216.3 = 281,190 (it was 281,000).

| Row | Range chart | Gauntlets chart | Chance at the row level | Chance at 99 | Stops burning |
|---|---|---|---|---|---|
| Cooking Sharks (80) | 1–232 | 15–270 | 73.4% / 86.7% | 91.0% / 100% | never / 94 |
| Cooking Karambwans (30) | 70–255 | none | 49.2% | 100% | 99 |
| Cooking Anglerfish (84) | 1–220 | 12–260 | 73.0% / 87.1% | 86.3% / 100% | never / 97 |
| Cooking Manta Rays (91) | 1–222 | none | 80.1% | 87.1% | never |

Pairs of figures are without / with the gauntlets. The charts are on the [Shark](https://oldschool.runescape.wiki/w/Shark), [Cooked karambwan](https://oldschool.runescape.wiki/w/Cooked_karambwan), [Anglerfish](https://oldschool.runescape.wiki/w/Anglerfish) and [Manta ray](https://oldschool.runescape.wiki/w/Manta_ray) pages. Karambwans have one chart for fire or range.

Cooking gauntlets lower the burn chance for lobsters, swordfish, cooked kyatt, monkfish, sharks and anglerfish only ([Cooking gauntlets](https://oldschool.runescape.wiki/w/Cooking_gauntlets)). Of the four rows, they help sharks and anglerfish, and the Manta rays row no longer recommends them. A row uses the gauntlets only when they raise the chance, which on these two rows is at every level up to 99. The Gear Owned list notes that they need Family Crest, and the note under [Goldsmith gauntlets](#goldsmith-gauntlets) on holding one pair applies.

| Setup (at 99) | Cooked/hr | XP/hr |
|---|---|---|
| Cooking Sharks | 1,183.2 | 248,473 |
| Cooking Sharks (Cooking gauntlets) | 1,300 | 273,000 |
| Cooking Anglerfish | 1,122.3 | 258,121 |
| Cooking Anglerfish (Cooking gauntlets) | 1,300 | 299,000 |
| Cooking Manta Rays | 1,132.4 | 244,943 |
| Cooking Karambwans | 1,300 | 247,000 |

The [burn level table](https://oldschool.runescape.wiki/w/Cooking/Burn_level) and the charts agree on every stop level for these four fish but one. For karambwans on the Hosidius range with the elite diary (+10%), the table gives 87, while the chart (95–280) and the karambwan article give 86. Hosidius isn't modelled, so no row changes. A test checks every other pair.

### Pyromancer outfit

The full set gives 2.5% more Firemaking XP, except for Shades of Mort'ton cremation and Dorgesh-Kaan lamps ([Pyromancer outfit](https://oldschool.runescape.wiki/w/Pyromancer_outfit)). It gives no bonus for quest rewards or for finishing a round of Wintertodt ([Skilling equipment](https://oldschool.runescape.wiki/w/Skilling_equipment)). It has no requirements.

It applies to Maple-log Campfire and multiplies XP/hr by 1.025. Logs added to a Forester's campfire give the same Firemaking XP as burning them normally ([Forester's Campfire](https://oldschool.runescape.wiki/w/Forester%27s_Campfire)). No wiki page says whether the outfit counts on a campfire, so the app follows the general rule.

### Carpenter's outfit

The full set gives 2.5% more Construction XP, including at the shipwrights' workbench since 26 November 2025 ([Carpenter's outfit](https://oldschool.runescape.wiki/w/Carpenter%27s_outfit)). It has no requirements.

It applies to all seven repair kit rows, which give Construction XP ([Repair kit](https://oldschool.runescape.wiki/w/Repair_kit)), and multiplies XP/hr by 1.025.

### Amulet of chemistry, Alchemist's amulet, Prescription goggles and Reagent pouch

These four Herblore items work as before, except that the row's name no longer lists them. They apply to the four Herblore rows with a `potionGear` block. None has a requirement; the Mixology gear implies 60 Herblore, which every potion row already needs.

The Alchemist's amulet gives a 15% chance of an extra dose and the Amulet of chemistry 5%. A row uses the Alchemist's amulet when both are ticked, and neither helps a potion of 4 doses or more. Their charges are counted in Amulets of chemistry: one pays for 10 potions with the Alchemist's amulet and 5 with the Amulet of chemistry. Prescription goggles save 10% of the secondary ingredient. The Reagent pouch sets the row's potions/hr and AFK figures from its `reagentPouch` block. Rows with a stackable secondary have no such block, so the pouch leaves them alone. The README describes the data format.

### Bryophyta's staff and Tome of Earth

Bryophyta's staff holds up to 1,000 nature runes as charges and has a 1 in 15 chance per cast to save the nature rune. It goes in the weapon slot and needs 30 Attack and 30 Magic to wield ([Bryophyta's staff](https://oldschool.runescape.wiki/w/Bryophyta%27s_staff)). A charged Tome of Earth goes in the shield slot, supplies endless earth runes for all spells, and uses no charges on non-combat spells. It needs 50 Magic ([Tome of Earth](https://oldschool.runescape.wiki/w/Tome_of_Earth)).

Plank Make costs 2 astral, 1 nature and 15 earth runes per cast ([Plank Make](https://oldschool.runescape.wiki/w/Plank_Make)), and the rows assume an earth staff covers the earth runes. Swapping it for Bryophyta's staff would cost 15 earth runes a cast to save a fifteenth of a nature rune. With the Tome of Earth in the shield slot the earth runes stay free, so a setup uses the staff only when both items are ticked.

The pair applies to all eight Plank Make rows and multiplies nature runes/hr by 14/15. Astral runes, coins and XP don't change. The setup adds 30 Attack to its other skill requirements. Both Magic requirements are below Plank Make's 86, and neither item needs a quest.

## Not modelled

| Item or case | Why it's left out |
|---|---|
| Infernal harpoon | A charged one cooks and destroys a third of the fish caught ([Infernal harpoon](https://oldschool.runescape.wiki/w/Infernal_harpoon)), which would change what the rows sell. |
| Log basket on Ironwood and Rosewood trees | Neither Sunbleak Island nor Drumstick Isle has a bank the wiki locates. The Sunbleak bank chest has to be built and has no listed position, and the [cargo hold](https://oldschool.runescape.wiki/w/Cargo_hold) page doesn't say whether it takes logs. Without a bank trip the basket can't be worked out. The Lumberjack outfit still applies. |
| Log basket on Seeking Dragon Arrows | The engorged bloodwood tree gives sap, not logs. |
| Pickaxe and axe tiers | Out of scope. Each row keeps the tool its rates assume. |
| Staves that supply runes | Out of scope. Bryophyta's staff is covered only for saving nature runes, alongside a Tome of Earth. |
| Wielding a harpoon, axe or pickaxe to free a slot | It depends on Attack levels the rows don't assume. Harpoons stay in the inventory, and axes and pickaxes are wielded, as each row's capacity says. |
| Partial outfits | Only full sets are offered. Single pieces give 0.2–0.8% each ([Skilling equipment](https://oldschool.runescape.wiki/w/Skilling_equipment)). |
| Hosidius range, Lumbridge Castle range, Cooking cape | All four cooking rows assume a normal range. |
| Fish barrel on the other Fishing rows | They keep their hand-written figures. The only gear they combine with is the Angler's outfit, which just scales XP. |
| Elven signet with the Crystal harpoon | Its 10% chance to save a charge would cut the crystal shard cost a little. |
| Which pair of Family Crest gauntlets you hold | The gear list doesn't limit you to one pair. |
| Mining gloves on other rocks, Varrock armour 4 on other rows | Only the amethyst row is modelled. The armour doesn't work in the Motherlode Mine or on stars. |
