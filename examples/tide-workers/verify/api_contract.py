#!/usr/bin/env python3
"""API contract audit for the Tide x Villager Workers addon.

The addon compiles against three third-party mods and patches one of their methods with a
mixin. This script re-checks, against the *actual sources* of those mods, every symbol and
signature the addon depends on. If a dependency updates and moves something, this fails
before a confusing compile error does.

Usage:
    python3 verify/api_contract.py                 # defaults: ~/modsrc/{Tide-2,workers,recruits}
    python3 verify/api_contract.py --tide /path/to/Tide-2 --workers /path/to/workers \
                                   --recruits /path/to/recruits

Clone the sources first:
    git clone --depth 1 https://github.com/Lightning-64/Tide-2
    git clone --depth 1 https://github.com/talhanation/workers
    git clone --depth 1 https://github.com/talhanation/recruits
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

# (repository, relative file, regex, human-readable expectation)
CHECKS: list[tuple[str, str, str, str]] = [
    # ---------------------------------------------------------------- Tide 2
    ("tide", "src/main/java/com/li64/tide/Tide.java",
     r'public static final String MOD_ID = "tide"',
     'mod id is "tide"'),
    ("tide", "src/main/java/com/li64/tide/Tide.java",
     r"public static TideFishingManager FISHING_MANAGER;",
     "Tide.FISHING_MANAGER public static field"),
    ("tide", "src/main/java/com/li64/tide/Tide.java",
     r"public static TideServerConfig SERVER_CONFIG;",
     "Tide.SERVER_CONFIG public static field"),
    ("tide", "src/main/java/com/li64/tide/data/TideFishingManager.java",
     r"public CatchResult selectCatch\(FishingContext context\)",
     "selectCatch(FishingContext) -> CatchResult"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/FishingContext.java",
     r"record FishingContext\(",
     "FishingContext is a record"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/FishingContext.java",
     r"ServerLevel level,\s*@Nullable TideFishingHook hook,\s*@Nullable ItemStack rod,\s*RandomSource rng,\s*Vec3 pos,\s*BlockPos blockPos,\s*int luck,\s*String medium,",
     "FishingContext components: level, hook, rod, rng, pos, blockPos, luck, medium"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/FishingContext.java",
     r"Holder<Biome> exactBiome,\s*Holder<Biome> nearestBiome,\s*ResourceKey<Level> dimension,\s*float temperature,\s*int moonPhase,\s*Season season",
     "FishingContext components: biomes, dimension, temperature, moonPhase, season"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/FishingContext.java",
     r"public LootParams createFishingLootParams\(\)",
     "createFishingLootParams() (needs non-null hook)"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/CatchResult.java",
     r"record CatchResult\(List<ItemStack> items, Optional<FishingEntry> entry\)",
     "CatchResult record with items + entry"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/CatchResult.java",
     r"public boolean isFish\(\)",
     "CatchResult.isFish()"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/CatchResult.java",
     r"public boolean isCrate\(\)",
     "CatchResult.isCrate()"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/CatchResult.java",
     r"public boolean isLoot\(\)",
     "CatchResult.isLoot()"),
    ("tide", "src/main/java/com/li64/tide/registries/entities/misc/fishing/TideFishingHook.java",
     r"public class TideFishingHook extends Projectile",
     "TideFishingHook is a non-final Projectile subclass"),
    ("tide", "src/main/java/com/li64/tide/registries/entities/misc/fishing/TideFishingHook.java",
     r"public TideFishingHook\(EntityType<\? extends TideFishingHook> entityType, Level level\)",
     "public (EntityType, Level) constructor for a detached hook"),
    ("tide", "src/main/java/com/li64/tide/registries/entities/misc/fishing/TideFishingHook.java",
     r"protected ItemStack rod;",
     "rod field is protected (WorkerTideHook assigns it)"),
    ("tide", "src/main/java/com/li64/tide/registries/entities/misc/fishing/TideFishingHook.java",
     r"public ItemStack rod\(\)",
     "rod() accessor"),
    ("tide", "src/main/java/com/li64/tide/registries/entities/misc/fishing/TideFishingHook.java",
     r"public boolean isOpenWaterFishing\(\)",
     "isOpenWaterFishing() (open-water conditions read it)"),
    ("tide", "src/main/java/com/li64/tide/registries/TideEntityTypes.java",
     r"EntityType<TideFishingHook> FISHING_BOBBER",
     "TideEntityTypes.FISHING_BOBBER entity type"),
    ("tide", "src/main/java/com/li64/tide/util/TideUtils.java",
     r"public static boolean tryLogCatch\(ItemStack stack, ServerPlayer player\)",
     "journal credit helper tryLogCatch"),
    ("tide", "src/main/java/com/li64/tide/util/TideUtils.java",
     r"public static float getTemperatureAt\(BlockPos pos, ServerLevel level\)",
     "temperature sampler"),
    ("tide", "src/main/java/com/li64/tide/util/TideUtils.java",
     r"public static Optional<Holder<Biome>> findClosestNonWaterBiome\(Level level, BlockPos origin, int radius, int step\)",
     "nearest non-water biome lookup"),
    ("tide", "src/main/java/com/li64/tide/util/BaitUtils.java",
     r"public static int getCombinedLuck\(ItemStack rod\)",
     "bait luck total"),
    ("tide", "src/main/java/com/li64/tide/data/rods/CustomRodManager.java",
     r"public static ItemStack getHook\(ItemStack rod\)",
     "rod hook accessory reader"),
    ("tide", "src/main/java/com/li64/tide/data/rods/CustomRodManager.java",
     r"public static ItemStack getLine\(ItemStack rod\)",
     "rod line accessory reader"),
    ("tide", "src/main/java/com/li64/tide/compat/seasons/SeasonsCompat.java",
     r"public static Season getSeason\(Level level\)",
     "season lookup (defaults to SPRING)"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/mediums/FishingMedium.java",
     r"boolean isAt\(BlockPos pos, ServerLevel level\);",
     "medium position check"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/mediums/FishingMedium.java",
     r"WaterMedium WATER = .*?\n.*?LavaMedium LAVA = .*?\n.*?VoidMedium VOID = ",
     "WATER / LAVA / VOID medium singletons"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/conditions/types/FishingMediumCondition.java",
     r"context\.medium\(\)\.equals\(mediumId\)",
     "medium condition compares context.medium() string"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/conditions/types/EnchantmentsCondition.java",
     r"context\.hook\(\)\.rod\(\)",
     "enchantment condition reads hook.rod()"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/conditions/types/TimeOfDayCondition.java",
     r"context\.hook\(\)\.getHook\(\)",
     "time condition reads hook accessory"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/conditions/types/OpenWaterCondition.java",
     r"context\.hook\(\)\.isOpenWaterFishing\(\)",
     "open-water condition reads hook state"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/CrateData.java",
     r"context\.createFishingLootParams\(\)",
     "crate loot rolls need a non-null hook in the context"),
    ("tide", "src/main/java/com/li64/tide/data/fishing/FishData.java",
     r"public static Optional<FishData> get\(ItemStack fish\)",
     "FishData lookup by item stack"),
    ("tide", "src/main/java/com/li64/tide/registries/items/TideFishingRodItem.java",
     r"public class TideFishingRodItem extends FishingRodItem",
     "Tide rods count as FishingRodItem (Workers pick them up)"),
    ("tide", "src/main/java/com/li64/tide/registries/TideItems.java",
     r"public static final Item FIERY_HOOK = ",
     "TideItems.FIERY_HOOK"),
    ("tide", "src/main/java/com/li64/tide/registries/TideItems.java",
     r"public static final Item PERMAFROST_HOOK = ",
     "TideItems.PERMAFROST_HOOK"),
    ("tide", "src/main/java/com/li64/tide/registries/TideItems.java",
     r"public static final Item GOLDEN_LINE = ",
     "TideItems.GOLDEN_LINE"),
    ("tide", "src/main/java/com/li64/tide/registries/TideItems.java",
     r"public static final Item BLAZING_FISHING_ROD = ",
     "TideItems.BLAZING_FISHING_ROD"),
    ("tide", "src/main/java/com/li64/tide/registries/TideItems.java",
     r"public static final Item MIDAS_FISHING_ROD = ",
     "TideItems.MIDAS_FISHING_ROD"),
    ("tide", "src/main/java/com/li64/tide/registries/TideItems.java",
     r"public static final Item VILLAGE_FISHING_ROD = ",
     "TideItems.VILLAGE_FISHING_ROD"),
    ("tide", "src/main/java/com/li64/tide/data/TideLootTables.java",
     r"public static class Fishing \{.*?BONUS_GOLD = .*?BONUS_VILLAGE = ",
     "TideLootTables.Fishing.BONUS_GOLD / BONUS_VILLAGE"),
    ("tide", "src/main/java/com/li64/tide/data/loot/LootTableRef.java",
     r"LootTable getTable\(MinecraftServer server\);",
     "LootTableRef.getTable(MinecraftServer)"),
    # ------------------------------------------------------ Villager Workers
    ("workers", "src/main/java/com/talhanation/workers/entities/ai/FishermanWorkGoal.java",
     r"public void spawnFishingLoot\(\)",
     "mixin target spawnFishingLoot() is public"),
    ("workers", "src/main/java/com/talhanation/workers/entities/ai/FishermanWorkGoal.java",
     r"public FishermanEntity fisherman;",
     "goal field fisherman is public"),
    ("workers", "src/main/java/com/talhanation/workers/entities/ai/FishermanWorkGoal.java",
     r"public FishingBobberEntity fishingBobber;",
     "goal field fishingBobber is public"),
    ("workers", "src/main/java/com/talhanation/workers/entities/FishingBobberEntity.java",
     r"public boolean hooked;",
     "bobber hooked flag is public"),
    ("workers", "src/main/java/com/talhanation/workers/entities/FishingBobberEntity.java",
     r"public int getWaterDepth\(\)",
     "bobber water depth reader"),
    ("workers", "src/main/java/com/talhanation/workers/entities/FishermanEntity.java",
     r"class FishermanEntity extends AbstractWorkerEntity",
     "fisherman entity hierarchy"),
    ("workers", "src/main/java/com/talhanation/workers/entities/AbstractWorkerEntity.java",
     r"class AbstractWorkerEntity extends AbstractChunkLoaderEntity",
     "worker -> recruits chunk loader -> travel -> recruit hierarchy (getOwner/getInventory)"),
    ("workers", "src/main/java/com/talhanation/workers/entities/AbstractWorkerEntity.java",
     r"public int farmedItems;",
     "farmedItems counter is public"),
    ("workers", "src/main/java/com/talhanation/workers/entities/AbstractWorkerEntity.java",
     r"public boolean hasFreeInvSlot\(\)",
     "free inventory slot check"),
    ("workers", "src/main/resources/META-INF/mods.toml",
     r'modId="workers"',
     "workers mod id"),
    # ------------------------------------------------------ Villager Recruits
    ("recruits", "src/main/java/com/talhanation/recruits/entities/AbstractRecruitEntity.java",
     r"public Player getOwner\(\)",
     "getOwner() -> online Player or null"),
    ("recruits", "src/main/java/com/talhanation/recruits/entities/AbstractRecruitEntity.java",
     r"public UUID getOwnerUUID\(\)",
     "getOwnerUUID()"),
    ("recruits", "src/main/java/com/talhanation/recruits/entities/AbstractInventoryEntity.java",
     r"public SimpleContainer getInventory\(\)",
     "getInventory() -> SimpleContainer"),
    ("recruits", "src/main/resources/META-INF/mods.toml",
     r"modId=\"recruits\"",
     "recruits mod id"),
]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tide", type=Path, default=Path.home() / "modsrc" / "Tide-2")
    parser.add_argument("--workers", type=Path, default=Path.home() / "modsrc" / "workers")
    parser.add_argument("--recruits", type=Path, default=Path.home() / "modsrc" / "recruits")
    args = parser.parse_args()

    roots = {"tide": args.tide, "workers": args.workers, "recruits": args.recruits}
    failures: list[str] = []
    checked = 0

    for repo, rel, pattern, expectation in CHECKS:
        root = roots[repo]
        path = root / rel
        checked += 1
        if not path.is_file():
            failures.append(f"[{repo}] missing file: {path}")
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        if not re.search(pattern, text, re.DOTALL):
            failures.append(f"[{repo}] {rel}: not found -> {expectation}")

    if failures:
        print(f"API contract audit: {checked - len(failures)}/{checked} passed\n")
        for failure in failures:
            print(f"  FAIL {failure}")
        print("\nThe dependency sources no longer match what the addon expects.")
        return 1

    print(f"API contract audit: {checked}/{checked} checks passed "
          f"(tide={args.tide}, workers={args.workers}, recruits={args.recruits})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
