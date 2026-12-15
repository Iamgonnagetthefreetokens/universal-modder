# Tide × Villager Workers

**A Forge 1.20.1 compatibility addon that makes hired fishermen fish with [Tide 2](https://www.curseforge.com/minecraft/mc-mods/tide)'s
catch system — 100+ fish, crates and loot — and credits every catch to the owner's fishing journal.**

Two mods, one work area:

| Mod | What it brings |
|---|---|
| **Tide 2** (Lightning64) | Data-driven fishing: 100+ species, bait, rods, accessories, crates, journal, lava/void fish |
| **Villager Workers** (talhanation) | Hireable villagers that walk to a Fishing Area and fish into your Storage Areas all day |
| **This addon** | Hooks the worker's catch roll into Tide's `FishingManager`, and feeds journal unlocks back to the owner |

Unofficial addon. Not affiliated with Lightning64 or talhanation; it ships **no code or assets
from either mod** — only this bridge, which requires them at runtime.

## What changes in game

- **Hired fishermen roll Tide's catch table** at their bobber: species conditioned on biome,
  depth, temperature, moon phase, season and medium (water/lava/void) — exactly like a player cast.
- **Rods and bait matter.** Workers already accept any `FishingRodItem` (all Tide rods qualify);
  the catch now reads the rod's enchantments, bait luck, golden line, fiery/permafrost hook
  temperature shift, and Blazing-rod Nether override.
- **Tide's rod bonuses apply**: Midas rod bonus gold, Village rod bonus loot.
- **Crates**: a crate catch hands the worker the crate's rolled contents (workers have no way to
  place a lootable crate block).
- **Journal credit**: journal fish a worker catches unlock, log stats and toast **your** journal
  (config toggle).
- **Nothing else changes**: the worker still walks, casts, times out at ~6.5 s, damages the rod,
  deposits into Storage Areas and follows every Recruits rule (payment, morale, upkeep, factions).
- `/tideworkers testcatch` — dry-runs the exact worker catch roll where you stand and prints the
  result (op-only, gives nothing). Your in-game oracle.

## Requirements

- Minecraft **1.20.1**, **Forge 47.x**, Java 17
- [Tide 2](https://modrinth.com/mod/tide) (Forge build, ≥ 2.0) + **Cloth Config API** (Tide needs it)
- [Villager Workers](https://modrinth.com/mod/villager-workers) (≥ 2.1)
- [Villager Recruits](https://modrinth.com/mod/villager-recruits) (≥ 1.15, required by Workers)

## Build

**Fastest: take the ready-made jar.** Every push runs `.github/workflows/build-tide-workers.yml`
on GitHub's runners; the built jar is committed to [`dist/`](dist/) on this branch (and attached
to the Actions run as the `tideworkers-mod` artifact).

```bash
cd examples/tide-workers
./fetch_deps.sh        # pulls the four mod jars from Modrinth into libs/ (curl + python3)
./gradlew build         # jar lands in build/libs/tideworkers-1.20.1-1.0.1.jar
```

`fetch_deps.sh` resolves the latest Forge 1.20.1 file for each mod through Modrinth's public
API and renames it to the flatDir coordinate `build.gradle` expects. If you prefer CurseMaven,
`build.gradle` has commented coordinates with the known file IDs.

First build downloads and decompiles Minecraft + Forge (ForgeGradle), so give it a few minutes
and ~4 GB of heap (already set in `gradle.properties`).

## Install

Drop into `mods/` (with the four requirements above):

```
mods/
├── forge-1.20.1-47.x.jar
├── cloth-config-*.jar
├── tide-*.jar
├── workers-*.jar
├── recruits-*.jar
└── tideworkers-1.20.1-1.0.1.jar   ← this mod
```

## Try it (5-minute test world)

1. Start a world with all six mods; confirm `logs/latest.log` shows `tideworkers` loaded with no mixin errors.
2. ` /tideworkers testcatch ` on the shore — expect a Tide species, not "no valid catch".
3. Hire a Fisherman (Recruits/Workers hiring), place a **Fishing Area** in water and a **Storage
   Area** with chests, give the worker a Tide rod (baited if you like), send him to work.
4. Watch the catches land in storage: Tide fish items, occasionally crate contents. Stand near the
   worker with your journal out — new species should toast and unlock.
5. Toggle `creditOwnerJournal` / `enableTideCatches` in `config/tideworkers-server.toml` and reload
   the world to see both behaviours.

## Config (`config/tideworkers-server.toml`)

| Key | Default | Effect |
|---|---|---|
| `fishing.enableTideCatches` | `true` | `false` = workers behave exactly as without this addon |
| `fishing.vanillaFallback` | `true` | Tide has no valid catch here → roll vanilla fishing loot instead of nothing |
| `fishing.rodBonusLoot` | `true` | Midas/Village rod bonus rolls for worker catches |
| `fishing.workerLuckBonus` | `0` | Extra Tide luck per worker catch (−10…10) |
| `journal.creditOwnerJournal` | `true` | Worker catches unlock/log/toast the owner's journal |

## How it works (route: managed-code patching)

One gameplay mixin, everything else is public API:

1. `FishermanWorkGoalMixin` injects at `HEAD` of Villager Workers'
   `FishermanWorkGoal#spawnFishingLoot()` — the single place a worker converts a landed bobber
   into inventory items — and cancels it when the catch is handled.
2. `CatchRoller` builds Tide's `FishingContext` at the worker's bobber: medium (water/lava/void),
   exact + nearest biome, temperature (with hook accessory shift), dimension (Blazing-rod
   Nether override), moon phase, season, and luck = rod enchants + bait luck + golden line + config.
3. It rolls `Tide.FISHING_MANAGER.selectCatch(context)`. Empty result → vanilla fallback (let the
   original method run) or catch nothing, per config. Exceptions are logged and fall back too.
4. `WorkerTideHook` is a detached `TideFishingHook` (never added to the world) carrying the
   worker's rod at the bobber's position — Tide's crate loot params and hook-reading conditions
   need a hook in the context.
5. Catches go to the worker inventory (overflow drops instead of vanishing); journal fish are
   credited to the owner through `TideUtils.tryLogCatch`.
6. `DebugInvScreenPoseMixin` (client-only) balances a `pushPose()`/`popPose()` imbalance inside
   Villager Recruits' `DebugInvScreen#renderLabels()` (an orphan `popPose()` crashes the game when
   the recruit inventory opens in creative with a spawn egg). It targets the dev name and the
   production SRG name (`m_280003_`) of the method, so the workaround holds in the real game —
   v1.0.0 shipped with `remap = false` on the dev name only, which failed in production.

Every cross-mod symbol used is re-verified against the real dependency sources:

```bash
git clone --depth 1 https://github.com/Lightning-64/Tide-2 ~/modsrc/Tide-2
git clone --depth 1 https://github.com/talhanation/workers ~/modsrc/workers
git clone --depth 1 https://github.com/talhanation/recruits ~/modsrc/recruits
python3 verify/api_contract.py        # 56 checks: signatures, fields, mixin target
```

## Verification status (honest)

- ✅ Written against the **actual sources** of all three mods (commits in `MODLOG.md`), not guesses.
- ✅ `verify/api_contract.py` — 56/56 symbol & signature checks pass against those sources.
- ✅ All Java files parse clean (tree-sitter); all third-party imports resolve to real classes.
- ✅ Built by GitHub Actions (`.github/workflows/build-tide-workers.yml`, ForgeGradle on the
  runners where Maven/Modrinth/Mojang are reachable); the jar lands in [`dist/`](dist/).
- ⬜ **In-game test still needed on a real machine**: hire a fisherman, watch catches + journal,
  and open a recruit inventory in creative with a spawn egg (should no longer crash with
  tideworkers 1.0.1 + Villager Recruits).
- ⬜ Showcase clip not recorded (needs the running game).

If the build or the log disagrees with this README, start with `MODLOG.md`'s gotchas list.

## Known limitations

- Workers keep their fixed ~6.5 s bite timer: **bait speed bonuses don't shorten it** (bait *luck* applies).
- No minigame for NPCs (by design — both mods treat NPC fishing as automated).
- Detached hook reports `openWater = true`; open-water-conditioned fish are therefore catchable
  by workers even in snug ponds.
- Workers' own bobber only floats in water, so **lava/void catches** need the bobber to survive
  there — the medium detection supports it, but Workers' physics recasts first in lava.
- Tide advancements/triggers (e.g. "fished in lava") fire for players, not workers.

## Credits & licenses

- **Tide 2** by Lightning64 — MPL-2.0 — [CurseForge](https://www.curseforge.com/minecraft/mc-mods/tide) · [GitHub](https://github.com/Lightning-64/Tide-2)
- **Villager Workers** & **Villager Recruits** by talhanation — all rights reserved — [CurseForge](https://www.curseforge.com/minecraft/mc-mods/workers) · [GitHub](https://github.com/talhanation/workers)
- **Cloth Config API** by shedaniel; **Minecraft Forge**; mixin by SpongePowered.
- This addon: MIT (same as the universal-modder repo). **Built with AI assistance** as a
  `universal-modder` worked example — no game files, decompiled dumps or third-party assets are shipped.
