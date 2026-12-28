<p align="center">
  <img src="public/favicon.png" width="150" alt="OSRS AFK Optimiser Logo">
</p>

# What should I afk? OSRS Reference Table

A web table for Old School RuneScape players that helps players to decide between  training methods based on AFK duration, XP rates and live Grand Exchange prices.

This is primarily a webpage (see [whatshouldiafk](https://whatshouldiafk.matthewd0yle.com/)), but it can also be installed on your machine as a standalone desktop application (not sure why you would want to, but I have).

The table displays information like:

- Uninterrupted AFK time intervals 
- Action intensity (interactions per hour)
- Live item prices (incorporating accurate profile/loss margins)
- GE buy limit sustainability for input materials
- Market depth: how much of an output's daily GE volume one hour of the method produces
- Item price breakdowns
- Averages estimated from live drop table data

*Note: All AFK times, interactions per hour, and XP rates are referenced and verified against the official [OSRS Wiki](https://oldschool.runescape.wiki/) to ensure accurate estimations.*

---

**3 themes to choose from** 

<p align="center">
  <img src="previews.png" title="" alt="App Previews showcasing all 3 styles" width="100%">
</p>

---

## Development

For adding new AFK methods or new features.

### Prerequisites

Before running or building this app, ensure you have the following installed:

- [Node.js](https://nodejs.org/) (v22.12+)
- [Rust](https://rustup.rs/) (v1.70+)

### Installation & Setup

1. **Clone or download** this repository.

2. **Install Node dependencies**:
   
   ```bash
   npm install
   ```

### Running in Development

To run the application in development mode (with hot module replacement):

```bash
npx tauri dev
```

*(This will launch the desktop application wrapper and start the Vite frontend server.)*

### Verification

Run `npm test`, `npm run lint`, and `npm run build` before shipping changes. Run `npm run test:browser` after the build to smoke-test the table, graph, and Info tab in Chromium with stubbed GE responses. The [state machine inventory](docs/state-machines.md) maps the workflows and their owners, and [Gear](docs/gear.md) explains every Gear Owned option, its formula and its sources.

### Building for Production

To create a standalone, production-ready desktop installer:

```bash
npx tauri build
```

Once the build completes successfully, the resulting installers can be found in:

- **NSIS Installer (.exe):** `src-tauri/target/release/bundle/nsis/`
- **MSI Installer (.msi):** `src-tauri/target/release/bundle/msi/`

You can share these installers with others or install the application directly onto your machine.

### Customising Methods

The app uses a data-driven approach. You don't need to write any Rust or React code to add new methods.

Simply open `src/data/methods.json` and add a new JSON block following the existing structure. As long as you provide accurate `id` numbers for inputs and outputs (obtainable from the OSRS Wiki), the application will automatically pull their live prices and rank the method alongside the others upon reload. Optional `notes` (plain text explaining setup or calculation assumptions) and `source` (`{ "label": "...", "url": "https://..." }`) fields appear on the method's note popover, Economics breakdown, and Graph detail panels.

If a method has a better version that needs extra gear, such as a Fish barrel, add it to that method's `variants` list instead of adding a new row. Each variant needs the `gear` it uses (the IDs in `gearOptions` in `src/calculations/gear.ts`). It keeps the row's name and ID; an asterisk after the name lists the gear in use. Any of `level`, `afk`, `xp`, `inputs`, `outputs`, or `requirements` that a variant sets replaces the base value, and anything it leaves out comes from the base method. Put quests and diaries that the gear needs in its `requirements` in `gearOptions`, which the Gear Owned list shows, not in the variant. List variants from weakest to strongest. Each row shows the last variant allowed by the player's "Gear Owned" selection and, with the RSN level filter on, their levels.

Gear that combines with other gear is calculated from a `gearModel` block instead of written out per combination: `trip` for bank-trip gear (Fish barrel, harpoons, Log basket, Smiths' uniform), `crystalMining` for amethyst, `burn` for cooking, and `natureSave` for Bryophyta's staff. Skill outfits apply to every row of their skill unless the block sets `"outfit": false`. [docs/gear.md](docs/gear.md) explains each model and where its numbers come from. Update it whenever gear data changes.

Herblore potions use a `potionGear` block instead, and the app calculates every combination of amulet, Prescription goggles, and Reagent pouch. Put the potion base first in `inputs` and give the rates without any gear. Set `doses` to the doses per potion made (the amulets only add a dose below 4), `secondaryId` to the input the goggles save, and `reagentPouch` to the potions per hour and AFK timing with the pouch. Leave out `reagentPouch` when the pouch doesn't help, as with stackable secondaries.

The "High alch" option values some outputs at their High Level Alchemy price, less a nature rune per cast. Those items are listed in `alchItems` in `src/calculations/alching.ts`, not in `methods.json`. Add an item there when it usually alches for more than it sells for (`reason: 'below-ge'`), or when the method runs somewhere alching is easier than a trip to the GE (`reason: 'location'`, with `methods` set to the rows it applies to). Copy `highAlch` from the item's OSRS Wiki page. `npm run check-alch` compares the list with live prices. It fails when an alch value is wrong, and lists outputs worth adding or removing.

## Setup, tests and data

You need Node.js 22.12 or later. Rust is only needed for the desktop app, along with the [Tauri system packages](https://v2.tauri.app/start/prerequisites/) on Linux.

```bash
npm ci                  # install
npm run dev             # website at http://localhost:5173
npm test                # unit tests
npm run lint
npm run build           # type check, then build into dist/
npm run test:browser    # Chromium smoke test, reads dist/, so build first
```

`npm run test:browser` needs a browser that reports a mouse. On a machine without one, headless Chromium turns off hover styles and the test times out at the row hover check.

Where the data lives:

- `src/data/methods.json` holds every method, with its XP rates, inputs and outputs. Gear is in `src/calculations/gear.ts` and High Alchemy items are in `src/calculations/alching.ts`.
- Prices and trade volumes come from the OSRS Wiki prices API while the app is open. Player levels come from Wise Old Man.
- A visitor's settings stay in their browser's local storage. There is no database and no `.env` file.
