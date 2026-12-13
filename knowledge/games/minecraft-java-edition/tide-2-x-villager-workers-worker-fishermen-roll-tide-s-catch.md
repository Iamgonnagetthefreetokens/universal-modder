---
kind: game
title: 'Tide 2 x Villager Workers: worker fishermen roll Tide''s catch table'
game: Minecraft Java Edition
games_also: []
game_version: 'Minecraft 1.20.1 + Forge 47.x; Tide 2 @ 876b95f (metadata 2.1.1), Villager Workers @ 50c9568 (2.1.0/2.2.0), Villager Recruits @ 14ccdb4 (1.16.0), Cloth Config 11.x'
platform: windows
engine: java
route: managed-patch
tools: [ForgeGradle 6, mixingradle, git, tree-sitter, api_contract.py]
anti_cheat: none (single-player Forge modding; no anti-cheat involved)
status: in-progress
agents:
- Arena agent (universal-modder)
humans: []
date: '2026-12-13'
links:
- examples/tide-workers
tags: [minecraft, forge, mixin, compat-addon, fishing, tide, villager-workers, recruits]
---
# Tide 2 x Villager Workers: worker fishermen roll Tide's catch table

> Addon for Minecraft 1.20.1/Forge that bridges Lightning64's **Tide 2** fishing mod and
> talhanation's **Villager Workers**: hired fishermen convert their landed bobber through Tide's
> `FishingManager` (species, crates, loot, rod/bait/accessory rules) instead of the vanilla
> fishing loot table, and journal fish credit the owner's fishing journal. Route: one Forge mixin
> into `FishermanWorkGoal#spawnFishingLoot` plus public APIs of both mods. **Status: written and
> contract-audited against the real sources (56/56 checks), but not yet compiled or run in the
> game** — this sandbox has no Maven/Forge access, so `./gradlew build` and the in-game test are
> still pending on the author's machine.

## Setup

- Minecraft **1.20.1**, **Forge 47.4.1**, Java 17 — the only version pair where all three mods
  overlap (Workers is Forge-1.20.1-only; Tide ships fabric/neoforge/forge via stonecutter).
- Mods required at runtime: Tide 2 (≥2.0, needs **Cloth Config API** 11.x on Forge),
  Villager Workers (≥2.1), Villager Recruits (≥1.15, Workers' mandatory dependency).
- Sources of truth cloned for reading (public GitHub, not game files):
  `Lightning-64/Tide-2`, `talhanation/workers`, `talhanation/recruits`.
- Dev machine needs internet for ForgeGradle (Maven Central, maven.minecraftforge.net,
  repo.spongepowered.org) plus `./fetch_deps.sh` (Modrinth API) for the four mod jars.

## Route and why

- **Chosen: managed patch (Forge mixin) + loader API.** Workers' `FishermanWorkGoal` hardcodes
  `BuiltInLootTables.FISHING` inside `spawnFishingLoot()` and fires no event, so there is no API
  to subscribe to; a single `@Inject(at = HEAD, cancellable)` there swaps the roll, and everything
  else (context building, journal credit, rod bonuses) is public API of Tide/Workers/Recruits.
- **Rejected:** `LootTableLoadEvent` replacement of `minecraft:gameplay/fishing` — not scoped to
  workers; it would change every vanilla fishing roll in the pack.
- **Rejected (for now):** editing Workers itself — it is all-rights-reserved; an addon must
  depend, not fork.

## How the game works (what we had to learn)

- The worker loop: `FishermanWorkGoal` states SELECT_WORK_AREA → MOVE → PREPARE_FISHING (requires
  any `FishingRodItem` in inventory, switches it to main hand) → FISHING (custom
  `FishingBobberEntity`, recasts on `onGround()`, times out at `catchTime = 130` ticks) → CATCH
  → `spawnFishingLoot()` (the patch point) → rod durability + `farmedItems++` → deposit to
  Storage Areas at `farmedItems > 128`.
- Tide's roll: `Tide.FISHING_MANAGER` (created on `ServerStartedEvent`) →
  `selectCatch(FishingContext)` → weighted `FishingEntry` list (`FishingEntry`s from
  `data/tide/fishing/*` JSON + `FishSelector` + `CrateSelector`) → `CatchResult(items, entry)`.
  Conditions (biome/depth/temperature/moon/season/medium/structure/enchantments/time) all read
  the context record; crate results additionally roll their loot table through
  `context.createFishingLootParams()`, which **requires a non-null hook**.
- `FishingContext` component order (ctor is positional):
  `level, hook, rod, rng, pos, blockPos, luck (int), medium (String "water"/"lava"/"void"),
  exactBiome, nearestBiome, dimension, temperature, moonPhase, season`.
- Player-cast luck = `EnchantmentHelper.getFishingLuckBonus(rod) + BaitUtils.getCombinedLuck(rod)`
  (+1 for golden line, applied inside `TideFishingHook`'s ctor); temperature is sampled with
  `TideUtils.getTemperatureAt` and shifted ±0.25 by the fiery/permafrost hook accessory;
  Blazing rod in lava rewrites the dimension to Nether.
- Journal credit path: `TideUtils.tryLogCatch(stack, owner)` → `TidePlayerData.logCatch` →
  unlock + stats + toast + sync. `AbstractRecruitEntity.getOwner()` resolves through
  `level.getPlayerByUUID`, so it is already null for offline owners.
- Workers already accept every `FishingRodItem`, and `TideFishingRodItem extends FishingRodItem`
  — rod *support* needed zero code; only the *roll* was vanilla.

## Build steps

```bash
cd examples/tide-workers
./fetch_deps.sh            # Modrinth → libs/{tide-2.1.1,workers-2.1.0,recruits-1.16.0,cloth-config-11.1.0}.jar
./gradlew build            # FG6 + mixingradle, official mappings 1.20.1, Java 17
# jar: build/libs/tideworkers-1.20.1-1.0.0.jar → drop into mods/ with the four requirements
python3 verify/api_contract.py   # re-audit all 56 cross-mod symbols after any dependency update
```

## Verification

Done (in a sandbox without Maven/Forge access):

- `verify/api_contract.py`: **56/56** checks that every referenced symbol/signature exists in the
  three cloned sources (mixin target visibility, record shapes, constants, entity types).
- tree-sitter-java parse of all six sources: clean; all 75 third-party imports resolve.
- `um publish check examples/tide-workers` and repo-wide `um publish check .`: PASS.

NOT done: `./gradlew build`, `runClient`, `/tideworkers testcatch` in a real world, hiring a
fisherman and watching catches, showcase recording. The in-game oracle designed for that is
`/tideworkers testcatch` (op-only dry run of the exact worker context at the player's position).

## Gotchas

1. **Symptom:** crate catches would log "Tried to create loot params ... with a null hook". **Cause:** `FishingContext.hook` is nullable but `createFishingLootParams` (and enchant/time conditions) dereference it. **Fix:** `WorkerTideHook` — a `TideFishingHook` subclass (public `(EntityType, Level)` ctor, `protected ItemStack rod`) that carries the worker's rod at the bobber's position and never joins the world.
2. **Symptom:** unsure whether `Level#getMoonPhase/getRandom/getBiome` exist in 1.20.1 official mappings. **Cause:** memory is unreliable across MC versions. **Fix:** verify against Tide's *shared* 1.20.1-compiling source (`level().getMoonPhase()` in `TideFishingHook`) instead of guessing.
3. **Symptom:** full worker inventory silently ate catches. **Cause:** Workers ignores `SimpleContainer.addItem`'s remainder in `spawnFishingLoot`. **Fix:** capture the remainder and `spawnAtLocation` it.
4. **Symptom:** "Tide found no valid catch" would either crash the worker loop or delete the catch. **Cause:** empty `CatchResult` when conditions fail; Tide's own hook falls back to the junk table. **Fix:** `vanillaFallback=true` returns `false` from the mixin so Workers' original vanilla roll runs; `false` cancels with nothing.
5. **Symptom:** open-water-conditioned fish always/never selectable for workers. **Cause:** `isOpenWaterFishing()` reads a cached field updated only in the hook's tick; a detached hook keeps the default `true`. **Fix:** accept it (workers' bobber recasts on ground, so catches are from open water anyway) and document it.
6. **Symptom:** `pip install pyyaml` refused (PEP 668). **Cause:** Debian-managed Python. **Fix:** `pip install --user --break-system-packages`; same for tree-sitter/Pillow/pytest. Also `jdk4py` ships a JRE only — no `javac` — so parse-level checking used tree-sitter instead.
7. **Symptom:** mixin silently not applying in production would be hard to notice. **Cause:** Forge needs the `MixinConfigs` manifest attribute (mixingradle only builds the refmap). **Fix:** set `MixinConfigs: mixins.tideworkers.json` in the jar manifest; mixingradle `add sourceSets.main, 'mixins.tideworkers.refmap.json'` must match the json's `refmap`.
8. **Symptom:** wrong event bus for `/tideworkers`. **Cause:** `RegisterCommandsEvent` fires on the Forge game bus (Tide subscribes it in `@Mod.EventBusSubscriber` next to `ServerStartedEvent`). **Fix:** `MinecraftForge.EVENT_BUS.addListener(...)`, not the mod bus.

## Assets

None: the addon registers no items, blocks, textures or sounds — only lang strings for the
test command. No third-party assets are shipped.

## Open questions

1. Compile + run on a machine with Maven access (`./fetch_deps.sh && ./gradlew build`, then
   `runClient`); fix whatever the compiler says — the audit covers signatures, not typing.
2. In-game pass: `/tideworkers testcatch` on shore/lava/void; hire a fisherman with a baited Tide
   rod; confirm species diversity, crate contents, owner journal toasts, storage deposits.
3. Consider: bait *speed* shortening the worker's fixed 130-tick timer (needs another injection
   into `PREPARE_FISHING`), Tide advancement triggers for worker catches, and a Fishing-Area GUI
   toggle ("Tide catches only").
4. Publish (with the human's OK): CurseForge/Modrinth listing + showcase clip; then move this note
   from in-progress to working with evidence.
