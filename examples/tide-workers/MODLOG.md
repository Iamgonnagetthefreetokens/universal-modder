# MODLOG — Tide × Villager Workers

Working journal for `examples/tide-workers/`. Becomes the field note for the knowledge base
once the mod has been built and verified in the real game.

## 2026-12-13 — intake

- **Request:** "create a Tide 2 x villager workers mod".
- **Resolved target:** *Tide 2* = Minecraft fishing mod by Lightning64 (CurseForge project
  884685, Modrinth slug `tide`); *Villager Workers* = talhanation's hireable-worker mod
  (CurseForge 567450, slug `villager-workers`, built on *Villager Recruits*, 523860).
- **Done means:** an installable Forge 1.20.1 addon where a hired Fisherman worker's catches
  come from Tide's catch system and credit the owner's journal, with a repeatable in-game
  oracle (`/tideworkers testcatch`).
- Offline/single-player only; no game files shipped — the addon is pure code.

## Recon

- `um kb search` → no prior field notes for Minecraft/Tide/Workers (knowledge base has
  terraria, aoe2-de, gta-v only). Also fixed local env: `pip install --user --break-system-packages pyyaml`
  (the `um kb` CLI needs PyYAML).
- No game installed in this sandbox; Forge/Maven repositories are unreachable from here
  (only pypi/github/npm are allow-listed), so **compiling is deferred to the user's machine**.
- Source of truth = the mods' public GitHub sources, cloned to `~/modsrc`:

  | Repo | Commit | Version in tree |
  |---|---|---|
  | `Lightning-64/Tide-2` | `876b95f` (2026-08-03) | metadata `2.1.1`, stonecutter multi-loader (1.20.1 forge/fabric, 1.21.1 fabric/neoforge) |
  | `talhanation/workers` | `50c9568` (2026-12-13) | `build.gradle` 2.2.0, `mods.toml` 2.1.0, Forge 1.20.1, FG6 + mixingradle, official mappings, Java 17 |
  | `talhanation/recruits` | `14ccdb4` (2026-12-01) | `1.16.0`, no mandatory deps |

## Route

**Loader API + managed-code patching (Forge mixin)** — cheapest route that reaches the idea:

- Workers' `FishermanWorkGoal#spawnFishingLoot()` hardcodes `BuiltInLootTables.FISHING`
  (vanilla fishing table) and fires **no event**, so there is no API hook to subscribe to.
- One `@Inject(at = HEAD, cancellable)` on that method replaces the roll; everything else
  (context building, journal credit, bonuses) uses public APIs of the three mods.
- Alternative considered and rejected: replacing `minecraft:gameplay/fishing` via
  `LootTableLoadEvent` — not scoped to workers (would change every vanilla fishing roll).

## What the code actually does (exact names)

- Target: `com.talhanation.workers.entities.ai.FishermanWorkGoal.spawnFishingLoot()` (public,
  no-arg). Fields read: `public FishermanEntity fisherman`, `public FishingBobberEntity fishingBobber`.
- Roll: `com.li64.tide.Tide.FISHING_MANAGER` (`TideFishingManager`, set on `ServerStartedEvent`)
  → `selectCatch(FishingContext)` → `CatchResult(items, entry)`.
- `FishingContext` record components (order matters for the ctor):
  `ServerLevel level, @Nullable TideFishingHook hook, @Nullable ItemStack rod, RandomSource rng,
  Vec3 pos, BlockPos blockPos, int luck, String medium, Holder<Biome> exactBiome,
  Holder<Biome> nearestBiome, ResourceKey<Level> dimension, float temperature, int moonPhase, Season season`.
- Medium: `FishingMedium.WATER/LAVA/VOID` — `id().getPath()` gives the `"water"/"lava"/"void"`
  string `FishingMediumCondition` compares against. Detection: fluid at bobber, then below,
  then `VOID.isAt(pos, level)`.
- Luck parity with a player cast (`TideFishingRodItem#use`): `EnchantmentHelper.getFishingLuckBonus(rod)`
  + `BaitUtils.getCombinedLuck(rod)` + golden line (`CustomRodManager.getLine(rod).is(TideItems.GOLDEN_LINE)`)
  + config bonus. Context luck is `int`.
- Hook: subclass `TideFishingHook` (public ctor `(EntityType<? extends TideFishingHook>, Level)`,
  field `protected ItemStack rod`) → `WorkerTideHook` sets the worker's rod and position, never
  added to the world. Needed because `CrateData.getResult` → `context.createFishingLootParams()`
  requires a non-null hook, `EnchantmentsCondition` reads `hook().rod()`, `TimeOfDayCondition`
  reads `hook().getHook()`.
- Journal: `TideUtils.tryLogCatch(stack, owner)` (guards `isJournalFish`, unlocks, stats, toast,
  sync). Owner via `AbstractRecruitEntity.getOwner()` → `Player` resolved through
  `level.getPlayerByUUID` ⇒ already null when offline.
- Rod bonuses: `TideLootTables.Fishing.BONUS_GOLD/BONUS_VILLAGE` (`LootTableRef.getTable(server)`),
  only when medium ≠ lava, guarded against empty rolls (Tide's own helper does `.get(0)` unguarded).
- Entity type for the detached hook: `TideEntityTypes.FISHING_BOBBER` (`EntityType<TideFishingHook>`).
- Mixin config: `mixins.tideworkers.json` + `MixinConfigs` jar-manifest attribute
  (Forge's classic mechanism; mixingradle refmap `mixins.tideworkers.refmap.json`).

## Gotchas found while reading (symptom → cause → fix)

1. **Workers accept Tide rods already** — `instanceof FishingRodItem` and `TideFishingRodItem
   extends FishingRodItem`. No rod support code needed; only the *roll* was vanilla.
2. **Empty `FishingContext.hook` is not viable** — crate loot params log an error and several
   conditions short-circuit to false. Fix: detached `WorkerTideHook`.
3. **`isOpenWaterFishing()` is a cached field, updated only in the hook's tick** — a detached
   hook keeps the default `true`. Acceptable: Workers' bobber recasts on `onGround()`, so timed-out
   catches are from floating (open) water. Documented in README.
4. **Workers' original `spawnFishingLoot` ignores `addItem` remainder** — items beyond a full
   inventory would vanish. Our `giveToWorker` drops the remainder (`spawnAtLocation`).
5. **Empty Tide result ≠ no catch** — Tide's own hook falls back to the junk table; we instead
   delegate to Workers' vanilla roll (`vanillaFallback=true`) so behaviour without the addon is
   preserved when conditions fail.
6. **`Level#getMoonPhase`/`getRandom`/`getBiome` all exist in 1.20.1 official mappings** —
   verified via Tide's own 1.20.1-shared source (`level().getMoonPhase()` in `TideFishingHook`),
   not from memory.
7. **`SimpleContainer.addItem` returns the remainder** — confirmed from Workers/Recruits call
   sites (`ItemStack rest = ...addItem(...)`).
8. **PEP 668**: system pip refuses installs; `--break-system-packages --user` needed for PyYAML
   (for `um kb`) and tree-sitter (for the syntax check). `jdk4py` ships a JRE only — no `javac`
   in this sandbox, hence tree-sitter for parse-level verification.
9. **`RegisterCommandsEvent` is a Forge-bus event** (Tide's `@Mod.EventBusSubscriber` handler
   subscribes it alongside `ServerStartedEvent` etc.), so register with
   `MinecraftForge.EVENT_BUS.addListener`, not the mod bus.

## Verification done in this environment

- `python3 verify/api_contract.py` → **56/56** checks pass against the three cloned repos
  (mixin target visibility, record shapes, helper signatures, item/loot constants, entity types).
- tree-sitter-java parse of all 6 sources → clean.
- Import resolution: all 75 third-party imports map to real classes in the clones.
- `um publish check examples/tide-workers` → run at the end of this session (see below).

## Not yet done (needs the user's machine / the running game)

1. `./fetch_deps.sh && ./gradlew build` — ForgeGradle needs Maven access this sandbox lacks.
2. In-game: `runClient` → `/tideworkers testcatch` → hire a fisherman, watch catches + journal.
3. Record the 20–45 s showcase clip (`um win record`).
4. Field note in `knowledge/games/minecraft/` + PR after the human agrees (per CONTRIBUTING).

## Files

```
examples/tide-workers/
├── build.gradle settings.gradle gradle.properties gradlew* gradle/wrapper/
├── fetch_deps.sh                  # Modrinth → libs/ (tide, workers, recruits, cloth-config)
├── src/main/java/dev/rehan/tideworkers/
│   ├── TideWorkers.java           # @Mod entry, config + command registration
│   ├── config/TideWorkersConfig.java
│   ├── catchroll/CatchRoller.java       # context build, roll, bonuses, journal credit
│   ├── catchroll/WorkerTideHook.java    # detached Tide hook carrying the worker's rod
│   ├── mixin/FishermanWorkGoalMixin.java
│   └── command/TestCatchCommand.java
├── src/main/resources/            # mods.toml, pack.mcmeta, mixins json, en_us.json
├── verify/api_contract.py         # 56-check dependency audit
├── README.md
└── MODLOG.md                      # this file
```

## Field report 2026-12-13: crash opening recruit inventory (creative + spawn egg)

- **Symptom (user):** game crashes as soon as the recruit inventory opens (creative
  mode, right-click with recruit spawn egg). Crash report:
  `java.util.NoSuchElementException` at `ArrayDeque.getLast` ← `PoseStack.pushPose`
  ← `ToastComponent$ToastInstance.render` ← `GameRenderer.render`.
- **Diagnosis:** the frame's `GuiGraphics` pose starts with exactly one base pose
  (per-frame object, `Minecraft.runTick` line 1078). The exception frame is
  `ArrayDeque.getLast`, which only `pushPose()` calls (`popPose()` calls
  `removeLast`) - so the crash is a **push on an already-emptied stack**: something
  earlier in the frame popped the base pose.
- **Root cause (Villager Recruits, not this mod):** `DebugInvScreen.renderLabels()`
  (recruits `client/gui/DebugInvScreen.java`, last statement) calls
  `guiGraphics.pose().popPose()` with **no matching pushPose anywhere in the file**.
  Sequence: `AbstractContainerScreen.render` pushes its wrapper pose (line 92) ->
  orphan pop eats the wrapper -> vanilla wrapper pop (line 144) eats the base ->
  toast renderer's `pushPose` dies. The `debug_container` menu logs the same
  "opening hire container"+"Recruit is" lines as the normal inventory, which made
  the log ambiguous; the user confirmed creative + spawn egg (the only trigger for
  `openDebugScreen`, `AbstractRecruitEntity` line 1570). Verified present in the
  shipped 1.15.2 (file unchanged since the 1.15.2 release commit) and current main.
  All other recruits/workers/tide screens and toasts audited for push/pop balance -
  this orphan pop is the only imbalance.
- **Fix:** `mixin/DebugInvScreenPoseMixin.java` - `@Inject` at HEAD of
  `DebugInvScreen.renderLabels` pushes one extra pose so the orphan pop cancels
  ours and the vanilla wrapper keeps its own; the base pose survives. Registered
  under `"client"` in `mixins.tideworkers.json`. Harmless if upstream ever fixes
  the bug (a per-frame leak that dies with the frame's GuiGraphics).
- **Not the cause:** our FishermanWorkGoalMixin / WorkerTideHook / journal credit -
  none of them run during screen rendering.

## Field report 2026-12-15: recruit-inventory crash still present in production (v1.0.0 jar)

- **Symptom (user):** with the v2 `tideworkers-1.20.1-1.0.0.jar` in `mods/`, opening a recruit's
  inventory in creative with a spawn egg still crashes the real game. The workaround mixin from
  the 2026-12-13 field report only worked in a dev runtime.
- **Root cause (this mod):** `DebugInvScreenPoseMixin` targeted `DebugInvScreen.renderLabels`
  with `remap = false`, on the claim that "renderLabels is a Villager Recruits method". It is
  not: `renderLabels(GuiGraphics, int, int)` is DebugInvScreen's **override of vanilla
  `AbstractContainerScreen#renderLabels`**, and Forge reobfuscation renames mod overrides to the
  vanilla SRG name in production jars (1.20.1: `renderLabels` -> `m_280003_`). With `remap =
  false` and an empty refmap (`{"mappings": {}, "data": {}}` in the v2 jar), Mixin looked for the
  literal name `renderLabels` in the production Recruits jar, found nothing, and aborted the
  class load (defaultRequire=1) — so the screen crashed on open, just with a mixin injection
  failure instead of `NoSuchElementException`.
- **Evidence:** MCPConfig `versions/release/1.20.1/joined.tsrg` (SRG ids), Forge 1.20.1 refmap
  examples on GitHub mapping `renderLabels` -> `m_280003_` on *mod* screen classes (e.g. the
  GTOCore refmap maps it on `appeng.client.gui.AEBaseScreen`, also an `AbstractContainerScreen`
  subclass), and Mixin's `ObfuscationDataProvider.getObfEntryRecursive`, which resolves member
  mappings through the target class hierarchy exactly for this case. Production naming confirmed
  against real Forge refmaps: class names stay official, members become `m_`/`f_` SRG names.
- **Fix (v1.0.1):** `DebugInvScreenPoseMixin` now has two optional (`require = 0`) HEAD
  injectors on `renderLabels`: the normal remapped one (dev runtime + refmap-armed production)
  and a `remap = false` fallback that hard-targets the production spelling `m_280003_`. Whichever
  exists fires; if both match, one extra `pushPose` leaks per frame and dies with the frame's
  `GuiGraphics` — harmless. `FishermanWorkGoalMixin` is unchanged: `spawnFishingLoot` is a
  Villager Workers method with no vanilla counterpart, so `remap = false` is correct there.
- **Also bumped** the mod version to 1.0.1 so the fixed build is identifiable in the mods list.
