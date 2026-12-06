# MODLOG — BattleCatsBox (Battle Cats × WorldBox)

## Intake
- **Game:** WorldBox (Steam, PC). **Idea:** make Battle Cats a WorldBox mod — cats as a
  playable civilization, cat units, cat food, a cat cannon, cat god powers.
- **Done means:** a complete, installable NML source mod with art, code, locales, docs; honest
  status on verification.

## Recon (2026-12-05)
- `um kb search "worldbox"` → no prior field note in the repo's knowledge base. Prior art came
  from the community instead.
- WorldBox is a **Unity/Mono** game. Mods load through **NeoModLoader (NML)**, the maintained
  loader (NCMS is dead since 0.22). Experimental Mode must be on in-game.
- API source of truth: the **Worldbox Modding-Box** guide (MarkamiBox/worldbox-modding-box,
  cloned to `/tmp/wbdocs`) and the NML loader source (WorldBoxOpenMods/ModLoader, `/tmp/nml`).
- Route chosen: **loader-api / NML source mod** — everything needed (actors, traits, buildings,
  drops, god powers, custom sprites) is data registration through the documented `AssetManager`
  API; no decompiling required. NML compiles `.cs` sources at launch, so the deliverable is a
  folder, not a DLL.

## Route decision
- NML source mod: `Mods/BattleCatsBox/` with `mod.json`, `Code/`, `Locales/`, `GameResources/`.
- Cats are **civ actors** (cloned from `human`, own art, own kingdom) so they found cities and
  wage wars like Battle Cat armies. Roster = 5 actors, each with its own art folder and stats.
- Cat Cannon / Cat Base = cloned vanilla buildings (`house_human_0`) with custom sprite folders.
- Cat Food = `DropAsset`. Cat traits = `ActorTrait` + a custom trait group. God powers =
  `GodPower` + a custom `PowersTab` + `PowerButtonCreator` buttons.

## Build steps actually taken
1. Cloned NML + the Modding-Box guide; read the actor/trait/building/drop/power/sprite pages.
2. Wrote `tools/make_sprites.py` (Pillow, procedural pixel art): 32×32 walk/swim frames for 5
   cats (main + child), building frames (catbase 64×48 covering 4×3 tiles, cannon 32×32 covering
   2×2 tiles, plus construction/ruin/minimap frames), 14 icons, a 2-frame cat-food drop, the mod
   icon, and per-folder `sprites.json` (bottom-centre pivots for units/buildings, centre for icons).
3. Wrote the C#: `Main.cs`, `BattleCatsKingdoms.cs`, `BattleCatsActors.cs`, `BattleCatsTraits.cs`,
   `BattleCatsBuildings.cs`, `BattleCatsDrops.cs`, `BattleCatsPowers.cs`.
4. `Locales/en.json` + `mod.json` (GUID `com.universalmodder.battlecatsbox`).
5. Validation done here: JSON parses; every icon/sprite path referenced by the code exists on
   disk; C# files pass a brace/paren balance check; folder casing matches NML's expectations
   (`Locales`, `GameResources`); `mini_0.png` frames are exactly the tile footprint (4×3 and 2×2).

## Verification — honest status
- **Not verified in a live game.** This sandbox has no WorldBox install and no way to reach
  Steam, so the mod has never been loaded by the real game. The running-game oracle step of the
  loop could not be run.
- What *was* verified: structure, JSON, sprite-path resolution against the code, art sanity
  (non-blank frames, correct dimensions), and code review against the documented API patterns
  (every call mirrors a working example from the Modding-Box guide).
- **Next step for the human:** install NML, drop the folder into `Mods/`, enable the mod, and
  check `Player.log` for `[NML]: [BattleCatsBox]` lines; spawn cats and confirm they render, walk,
  found a kingdom, and that the four powers fire. If anything throws, the log names the asset.

## Gotchas learned (symptom → cause → fix)
1. **No `uv`/deps in the sandbox** → `um` CLI needs PyYAML/Pillow; used a venv at `/tmp/umvenv`.
2. **`bin/um` is a shell wrapper**, not a Python file — run it as `bash bin/um`, not
   `python bin/um`.
3. **`loadShadow()` is internal** — needs a publicized Assembly-CSharp. Rather than ship shadow
   art, set `asset.shadow = false;` on the cats (documented alternative).
4. **Building frames must be preloaded by the mod** — `loadBuildingSprites()` + the
   `atlas_asset` re-link after cloning, or placing throws `ArgumentOutOfRangeException` /
   `NullReferenceException` every frame.
5. **`mini_0.png` must be exactly N×M px** (one px per tile the building covers) or the minimap
   throws. Generated 4×3 and 2×2 solid blocks to match.
6. **`clone()` already registers** — never call `add()` again after `clone()` (duplicate-asset
   log noise).
7. **Stats go after `add()`/`clone()`** — `base_stats` is allocated inside registration; touching
   it earlier is the classic `NullReferenceException`.
8. **Missing power icon = invisible button** — the `Icon()` helper falls back to vanilla
   `ui/Icons/iconWarning` so a bad path can't hide the tool.
9. **Trait groups before traits** — the custom "Battle Cats" tab is registered before the traits
   that point at it, or the traits land nowhere.

## Next steps (if this gets picked up)
- In-game verification pass (see above), then a showcase clip.
- Cat-specific architecture/banners so cat cities don't look human.
- Wire the Cat Cannon into cat build orders so cities auto-build it.
- Give Bomber Cat the `bomb_fur` trait automatically (needs the undocumented per-actor trait
  assignment; left as an editor trait for now).
- A dog enemy faction so cats have their classic rivals to fight.
