package dev.rehan.tideworkers.catchroll;

import com.li64.tide.Tide;
import com.li64.tide.compat.seasons.SeasonsCompat;
import com.li64.tide.data.fishing.CatchResult;
import com.li64.tide.data.fishing.FishingContext;
import com.li64.tide.data.fishing.mediums.FishingMedium;
import com.li64.tide.data.loot.LootTableRef;
import com.li64.tide.data.rods.CustomRodManager;
import com.li64.tide.data.TideLootTables;
import com.li64.tide.registries.TideItems;
import com.li64.tide.util.BaitUtils;
import com.li64.tide.util.TideUtils;
import com.talhanation.workers.entities.FishermanEntity;
import com.talhanation.workers.entities.FishingBobberEntity;
import dev.rehan.tideworkers.TideWorkers;
import dev.rehan.tideworkers.config.TideWorkersConfig;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.tags.FluidTags;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.FishingRodItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.material.FluidState;
import net.minecraft.world.level.storage.loot.LootParams;
import net.minecraft.world.level.storage.loot.LootTable;
import net.minecraft.world.item.enchantment.EnchantmentHelper;
import net.minecraft.world.phys.Vec3;

import java.util.ArrayList;
import java.util.List;

/**
 * The bridge between a Villager Workers fisherman and Tide's fishing system.
 *
 * <p>Everything here is driven by public APIs of the three mods, verified against their
 * sources (see {@code verify/api_contract.py}). The only patch point is a HEAD injection
 * into {@code FishermanWorkGoal#spawnFishingLoot}, which is otherwise untouched.</p>
 */
public final class CatchRoller {

    private CatchRoller() {
    }

    /**
     * Called from the {@code FishermanWorkGoal} mixin while a worker is landing a catch.
     *
     * @return {@code true} when the catch was handled here and the caller should skip the
     *         original (vanilla loot table) roll; {@code false} lets Villager Workers run
     *         its own roll unchanged.
     */
    public static boolean tryRollTideCatch(FishermanEntity fisherman, FishingBobberEntity bobber) {
        if (!TideWorkersConfig.ENABLE_TIDE_CATCHES.get()) return false;
        // Tide populates these on config setup / ServerStartedEvent; before that, vanilla wins.
        if (Tide.SERVER_CONFIG == null || Tide.FISHING_MANAGER == null) return false;
        if (bobber == null || !bobber.isAlive()) return false;
        if (!(fisherman.getCommandSenderWorld() instanceof ServerLevel level)) return false;

        ItemStack rod = fisherman.getMainHandItem();
        if (!(rod.getItem() instanceof FishingRodItem)) return false;

        FishingContext context = buildContext(level, bobber.position(), bobber.blockPosition(), rod);

        CatchResult result;
        try {
            result = Tide.FISHING_MANAGER.selectCatch(context);
        } catch (Exception e) {
            // Never let a compat bug stop the worker fishing: hand back to the vanilla roll.
            TideWorkers.LOGGER.error("Tide catch roll failed for {}, falling back to vanilla fishing loot", fisherman.getName().getString(), e);
            return false;
        }

        if (result.isEmpty()) {
            // Tide has no valid catch here (conditions failed). With the fallback on we do not
            // cancel, so Villager Workers' own vanilla loot roll runs; with it off the worker
            // simply catches nothing.
            return !TideWorkersConfig.VANILLA_FALLBACK.get();
        }

        List<ItemStack> drops = new ArrayList<>(result.items());
        if (TideWorkersConfig.ROD_BONUS_LOOT.get()) addRodBonuses(level, context, rod, drops);

        giveToWorker(fisherman, drops);
        if (TideWorkersConfig.CREDIT_OWNER_JOURNAL.get()) creditOwnerJournal(fisherman, drops);
        return true;
    }

    /**
     * Builds the {@link FishingContext} a worker catch rolls against: medium, biome,
     * temperature, dimension, moon phase, season and luck, all sampled at the bobber.
     *
     * <p>Also used by {@code /tideworkers testcatch}, so the command exercises exactly the
     * same code path as an in-game worker catch.</p>
     */
    public static FishingContext buildContext(ServerLevel level, Vec3 pos, BlockPos blockPos, ItemStack rod) {
        FishingMedium medium = detectMedium(level, blockPos);
        WorkerTideHook hook = new WorkerTideHook(level, blockPos, rod);

        int luck = computeLuck(rod);

        Holder<Biome> exactBiome = level.getBiome(blockPos);
        Holder<Biome> nearestBiome = TideUtils.findClosestNonWaterBiome(level, blockPos, 12, 2).orElse(exactBiome);

        // Mirror Tide's own hook: accessory hook shifts the sampled temperature.
        float temperatureAddition = 0f;
        ItemStack accessory = CustomRodManager.getHook(rod);
        if (accessory.is(TideItems.FIERY_HOOK)) temperatureAddition = 0.25f;
        if (accessory.is(TideItems.PERMAFROST_HOOK)) temperatureAddition = -0.25f;
        float temperature = Mth.clamp(TideUtils.getTemperatureAt(blockPos, level) + temperatureAddition, -1.0f, 1.0f);

        // The Blazing rod makes lava fishing count as the Nether dimension for Tide.
        boolean netherOverride = rod.is(TideItems.BLAZING_FISHING_ROD) && medium == FishingMedium.LAVA;
        ResourceKey<Level> dimension = netherOverride ? Level.NETHER : level.dimension();

        return new FishingContext(
                level,
                hook,
                rod,
                level.getRandom(),
                pos,
                blockPos,
                luck,
                medium.id().getPath(),
                exactBiome,
                nearestBiome,
                dimension,
                temperature,
                level.getMoonPhase(),
                SeasonsCompat.getSeason(level)
        );
    }

    /** Water, lava or void at the bobber - the same medium detection Tide's hook does. */
    public static FishingMedium detectMedium(ServerLevel level, BlockPos pos) {
        FluidState fluid = level.getFluidState(pos);
        if (fluid.isEmpty()) fluid = level.getFluidState(pos.below());
        if (fluid.is(FluidTags.LAVA)) return FishingMedium.LAVA;
        if (fluid.is(FluidTags.WATER)) return FishingMedium.WATER;
        if (FishingMedium.VOID.isAt(pos, level)) return FishingMedium.VOID;
        // Nothing recognisable (mid-air timeout): treat it as ordinary water fishing.
        return FishingMedium.WATER;
    }

    /**
     * Tide's luck for a cast, recomputed for an NPC: rod enchantments + bait luck on the
     * rod the worker is holding, plus the golden line bonus and the config bonus.
     */
    public static int computeLuck(ItemStack rod) {
        int luck = EnchantmentHelper.getFishingLuckBonus(rod);
        luck += BaitUtils.getCombinedLuck(rod);
        if (CustomRodManager.getLine(rod).is(TideItems.GOLDEN_LINE)) luck += 1;
        luck += TideWorkersConfig.WORKER_LUCK_BONUS.get();
        return luck;
    }

    /** Tide's rod bonuses (Midas gold, Village loot), guarded against empty rolls. */
    private static void addRodBonuses(ServerLevel level, FishingContext context, ItemStack rod, List<ItemStack> drops) {
        MinecraftServer server = level.getServer();
        if (server == null) return;
        if ("lava".equals(context.medium())) return;

        LootParams params = context.createFishingLootParams();
        if (rod.is(TideItems.MIDAS_FISHING_ROD)) {
            addFirstRoll(TideLootTables.Fishing.BONUS_GOLD, server, params, drops);
        }
        if (rod.is(TideItems.VILLAGE_FISHING_ROD)) {
            addFirstRoll(TideLootTables.Fishing.BONUS_VILLAGE, server, params, drops);
        }
    }

    private static void addFirstRoll(LootTableRef ref, MinecraftServer server, LootParams params, List<ItemStack> drops) {
        LootTable table = ref.getTable(server);
        if (table == null || table == LootTable.EMPTY) return;
        List<ItemStack> rolls = table.getRandomItems(params);
        if (!rolls.isEmpty() && !rolls.get(0).isEmpty()) drops.add(rolls.get(0));
    }

    /**
     * Hands the catch to the worker's inventory. Unlike the original Workers code, anything
     * that does not fit is dropped next to the worker instead of vanishing.
     */
    private static void giveToWorker(FishermanEntity fisherman, List<ItemStack> drops) {
        for (ItemStack stack : drops) {
            if (stack.isEmpty()) continue;
            ItemStack remainder = fisherman.getInventory().addItem(stack);
            if (!remainder.isEmpty()) fisherman.spawnAtLocation(remainder);
        }
    }

    /**
     * Credits journal fish to the worker's owner: unlocks journal entries, logs stats and
     * shows the catch toast, exactly as if the owner had reeled the fish in themselves.
     * {@code getOwner()} only returns online players (it resolves through the level's player
     * list), so a disconnecting owner simply misses the credit.
     */
    private static void creditOwnerJournal(FishermanEntity fisherman, List<ItemStack> drops) {
        Player owner = fisherman.getOwner();
        if (!(owner instanceof ServerPlayer player)) return;

        for (ItemStack stack : drops) {
            if (stack.isEmpty()) continue;
            try {
                TideUtils.tryLogCatch(stack.copy(), player);
            } catch (Exception e) {
                TideWorkers.LOGGER.debug("Could not credit journal catch {} to {}", stack, player.getName().getString(), e);
            }
        }
    }
}
