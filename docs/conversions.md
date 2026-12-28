# Untradeable items

Some rows earn or use items that can't be sold on the GE, so the price feed has no quote for them. [`conversions.ts`](../src/calculations/conversions.ts) prices each one through the GE items it exchanges for. Without a price, one of these items would make the row's profit Unavailable.

An exchange lists the expected GE items it gives. Each item's value is its GE sell price after tax, or its buy price for an input. When an item can be exchanged more than one way, an output takes the exchange worth the most per unit, and an input takes the cheapest. An exchange with an unpriced item is skipped. The table's price tooltip and the graph's economics list say which exchange was used.

| Item | Rows | Exchanges | Source |
|---|---|---|---|
| Golden nugget (12012) | Motherlode Mine (Upper Level) | Soft clay pack (100 soft clay) for 10, Bag full of gems for 40 | [Golden nugget](https://oldschool.runescape.wiki/w/Golden_nugget) |
| Stardust (25527) | Shooting Stars | Soft clay pack for 150, Bag full of gems for 300 | [Dusuri's Star Shop](https://oldschool.runescape.wiki/w/Dusuri%27s_Star_Shop) |
| Tokkul (6529) | Infernal Eels | Uncut onyx for 300,000 | [Tokkul](https://oldschool.runescape.wiki/w/Tokkul) |
| Crystal shard (23962), an input | Sharks and Tuna & Swordfish with the Crystal harpoon | 1 Crystal weapon seed gives 10, 1 Enhanced crystal teleport seed gives 150, 1 Crystal armour seed gives 250 | [Crystal shard](https://oldschool.runescape.wiki/w/Crystal_shard) |

A bag full of gems holds 40 noted uncut gems. Each gem is a sapphire 100 times in 200, an emerald 69, a ruby 24, a diamond 6 and a dragonstone 1, with onyx at 1 in 100,000,000. The expected bag is 20 sapphires, 13.8 emeralds, 4.8 rubies, 1.2 diamonds and 0.2 dragonstones. The rates come from Drop Rate Project samples, and all three bag variants share them ([Bag full of gems](https://oldschool.runescape.wiki/w/Bag_full_of_gems)). The bags and soft clay packs can't be traded either, so only their contents are priced.

Assumptions:

- Tokkul uses the full onyx price of 300,000. Karamja gloves 1 or better cut it to 260,000, which would raise Tokkul's value by about 15%.
- Crystal shards are priced at the cheapest seed to exchange with Amrod. Players who earn shards in Prifddinas pay less.
- Prices ignore shop stock and GE buy limits. Soft clay packs and gem bags restock every tick, and an hour of any row here buys a few packs at most.
- Market depth leaves these items out, since they never reach the GE themselves.
