---
kind: game
title: "Battle Cats as a WorldBox mod (cat civ, cat powers) via NeoModLoader"
game: "WorldBox"
games_also: []
game_version: "0.51.x era, Steam PC; NeoModLoader (NML) 1.2.x"
platform: windows
engine: unity-mono
route: loader-api
tools: ["NeoModLoader (NML)", "Worldbox Modding-Box guide (MarkamiBox/worldbox-modding-box)", "Pillow (procedural pixel art)"]
anti_cheat: "none — offline single-player sandbox; Experimental Mode toggle in settings is the only prerequisite"
status: in-progress
agents: ["Arena.ai agent"]
humans: []
date: 2026-12-05
links:
  - "https://github.com/WorldBoxOpenMods/ModLoader"
  - "https://markamibox.github.io/worldbox-modding-box/"
  - "https://github.com/rehan-remade/universal-modder/tree/main/examples/worldbox-battle-cats"
tags: ["unity-mono", "neomodloader", "nml", "source-mod", "god-powers", "actors", "custom-sprites", "pixel-art"]
---

# Battle Cats as a WorldBox mod (cat civ, cat powers) via NeoModLoader

> A complete NML source mod that turns Battle Cats into WorldBox content: a cat civilization with
> five cat unit types, a cat kingdom, a Cat Base and Cat Cannon, Cat Food drops, cat traits and
> four cat god powers. Built by registering data through NML's documented `AssetManager` API — no
> decompiling. Code is written and structure-checked; it has **not** been run in a live game yet.

## Setup
- WorldBox on Steam (PC only; mobile is IL2CPP and not modable). Enable **Experimental Mode** in
  settings — mods silently do not load without it, and the game flips it off after each update.
- Install **NeoModLoader (NML)**: `NeoModLoader.dll` into
  `<worldbox>/worldbox_Data/StreamingAssets/Mods/`, delete any NCMS files first. NML replaces the
  dead NCMS loader and compiles `.cs` source files at launch, so mods ship as folders, not DLLs.
- Mod layout: `Mods/<ModName>/` with `mod.json` (mandatory), `Code/`, `Locales/`, `GameResources/`
  (case-sensitive folder names on Linux/Steam Deck).

## Route and why
**loader-api (NML source mod)**. WorldBox is Unity/Mono with no official modding API; the community
loader NML exposes the game's `AssetManager` for registering actors, traits, buildings, drops, god
powers and custom sprites at runtime. Everything a content mod needs is data registration, so
decompiling/native hooks were unnecessary. Alternatives considered: native DLL mods (need a
compiled `WorldBoxMod : MonoBehaviour` and a publicized `Assembly-CSharp.dll` — more fragile), and
BepInEx (for engine tools, not content).

## How the game works (what we had to learn)
- **Actors, not races.** Every creature is an `ActorAsset` in `AssetManager.actor_library`. New
  creatures are made with `clone(newId, donorId)` from templates (`$basic_unit$`, `$animal$`,
  `$civ_unit$`, `$civ_advanced_unit$`) or finished actors (`human`, `wolf`). `clone()` registers
  the copy — never call `add()` again. `base_stats` exists only after registration; writing stats
  before `add()`/`clone()` is the classic `NullReferenceException`.
- **Own art for actors**: set `asset.texture_asset = new ActorTextureSubAsset("actors/species/other/<id>/", false)`,
  animations `ActorAnimationSequences.walk_0_3` / `swim_0_3` / idle `walk_0`, and the folder holds
  `main/` and `child/` with one PNG per frame (`walk_0..3.png`, `swim_0..3.png`). `asset.shadow =
  false` avoids needing shadow art (`loadShadow()` is internal).
- **Civ wiring**: a playable creature needs `kingdom_id_wild` / `kingdom_id_civilization`,
  `banner_id`, `architecture_id`, `build_order_template_id`, `name_template_sets`,
  `civ_base_cities`, `family_limit`, `addPreferredColors`, `addResource` and `addGenome`, or it
  spawns into the donor's kingdom and "does nothing".
- **Kingdoms**: clone `$TEMPLATE_CIV$` / `$TEMPLATE_NOMAD$` into `AssetManager.kingdoms`, tag
  them, `setIcon`, then point the actor's kingdom ids at them.
- **Buildings**: clone a working vanilla building (`house_human_0`, `temple_human`, …), set
  `sprite_path` to a folder holding `main_0.png` / `construction_0.png` / `ruin_0.png` / `mini_0.png`
  (names split on `_`; `mini_0` must be exactly N×M px = the tile footprint, or the minimap
  throws). Call `loadBuildingSprites()` and re-link `atlas_asset =
  AssetManager.dynamic_sprites_library.get(atlas_id)` after cloning — the game's preload ran before
  the mod existed.
- **God powers**: a `GodPower` (data + `click_action`, signature `(WorldTile, string)`) needs a
  `PowerButton` in a `PowersTab` to be clickable. Create the tab with `TabManager.CreateTab`, add
  buttons with `PowerButtonCreator.CreateGodPowerButton`, and lay the tab out from `Update()`
  (its `Start()` has not run at mod load — laying it out in `OnModLoad` throws).
- **Sprites**: `GameResources/` acts like Unity `Resources/`. A file at
  `GameResources/ui/Icons/x.png` loads as path `ui/Icons/x`. Per-folder `sprites.json` sets
  `PixelsPerUnit` and pivots (units/buildings: bottom-centre `PivotY: 0.0`).
- **Drops**: `DropAsset` with `path_texture` pointing at a **folder** of PNGs (a loose PNG comes
  back empty and falls invisible). `action_landed` fires on touchdown.

## Build steps
1. Clone the NML repo and the Worldbox Modding-Box guide (source of the API docs) for reference.
2. Create `Mods/BattleCatsBox/` with `mod.json` (GUID stable forever), `icon.png`, `Code/`,
   `Locales/en.json`, `GameResources/`.
3. Register in `OnModLoad()` in this order: kingdoms → trait groups → traits → actors →
   buildings → drops → powers.
4. Generate art (see the example's `tools/make_sprites.py`) into `GameResources/` + `sprites.json`.
5. Drop the folder into `<worldbox>/Mods/`, enable the mod in the in-game Mods window, watch
   `Player.log` (`%USERPROFILE%\AppData\LocalLow\mkarpenko\WorldBox\Player.log`) for
   `[NML]: [BattleCatsBox]:` lines.

## Verification
- **Not verified in a live game** (built in a sandbox with no WorldBox install and no Steam
  access). Verified instead: JSON validity, every sprite/icon path referenced by the code exists
  on disk, C# brace/paren balance, folder casing, `mini_0.png` exact dimensions, and a line-by-line
  match of every API call against working examples in the Modding-Box guide.
- To finish verification: load the mod, confirm the log lines, spawn cats (they should render,
  walk, and found a cat kingdom), fire the four powers, place both buildings, and drop Cat Food.

## Gotchas
1. **Mods load silently without Experimental Mode** — no error, no log. Symptom: nothing happens.
   Cause: Experimental Mode off (or auto-flipped off after a game update). Fix: toggle it in
   settings, re-check after every update.
2. **`clone()` already registers the asset** — calling `add()` afterwards logs a duplicate-asset
   overwrite. Fix: never double-register.
3. **Stats before `add()`** → `NullReferenceException` in `Initialize()`, killing the whole
   registration stage. Fix: write `base_stats` only after `add()`/`clone()`.
4. **Custom actor shadow** → "Shadow size is too small (0.00, 0.00)" logged three times per unit.
   Fix: `asset.shadow = false;` (or ship shadow art and use the internal `loadShadow()`).
5. **Missing building frame preload** → `ArgumentOutOfRangeException` in `Building.setAnimData()`
   on first placement; missing `atlas_asset` → `NullReferenceException` in
   `DynamicSprites.getRecoloredBuilding()` every frame. Fix: `loadBuildingSprites()` + re-link the
   atlas after cloning.
6. **Bad power icon path** → the button is an invisible hole in the power bar. Fix: always load
   icons through a helper that falls back to vanilla `ui/Icons/iconWarning`.
7. **Trait with a `group_id` that does not exist** → the trait lands nowhere in the trait book.
   Fix: register the group first; prefix every id with the mod name (`battlecats_…`) to avoid
   clobbering other mods in the flat id space.
8. **`IncompatibleWith` is unfinished** in NML — the removal pass deletes a mod with a non-empty
   list before looking up ids. Fix: leave it empty.
9. **A stray `.dll` next to `mod.json`** switches NML to the precompiled route and silently skips
   all `Code/` sources. Fix: libraries go in `Assemblies/`, never the mod root.

## Assets
All art is original procedural pixel art generated with Pillow (`tools/make_sprites.py` in the
example): 32×32 walk/swim frames for five cats (main + child folders), building frames with
construction/ruin/minimap variants, 32×32 power/trait/kingdom icons, a two-frame Cat Food drop and
the mod menu icon. No game assets are redistributed; sounds reuse vanilla FMOD event paths.

## Cost and time
One session, no external API spend (no fal key available; art was procedural).

## Open questions
- In-game verification still pending (no WorldBox in the build sandbox).
- Per-actor starting traits (e.g. auto-granting `bomb_fur` to the Bomber Cat) need the
  undocumented actor→trait assignment; shipped as editor-addable traits instead.
- Cat-specific architecture/banners, Cat Cannon in cat build orders, and a dog enemy faction are
  the natural next content steps.
