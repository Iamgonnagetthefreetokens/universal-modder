package dev.rehan.tideworkers.config;

import net.minecraftforge.common.ForgeConfigSpec;

/**
 * Server config ({@code config/tideworkers-server.toml}).
 *
 * <p>All values are read at catch time, so they follow Forge's normal server config
 * reload behaviour.</p>
 */
public final class TideWorkersConfig {

    private static final ForgeConfigSpec.Builder BUILDER = new ForgeConfigSpec.Builder();

    public static final ForgeConfigSpec.BooleanValue ENABLE_TIDE_CATCHES;
    public static final ForgeConfigSpec.BooleanValue VANILLA_FALLBACK;
    public static final ForgeConfigSpec.BooleanValue ROD_BONUS_LOOT;
    public static final ForgeConfigSpec.IntValue WORKER_LUCK_BONUS;
    public static final ForgeConfigSpec.BooleanValue CREDIT_OWNER_JOURNAL;
    public static final ForgeConfigSpec SPEC;

    static {
        BUILDER.push("fishing");
        ENABLE_TIDE_CATCHES = BUILDER
                .comment("Let hired fishermen roll Tide's catch system (fish, crates, loot) instead of the vanilla fishing loot table.",
                        "When false, Villager Workers behaves exactly like it does without this addon.")
                .define("enableTideCatches", true);
        VANILLA_FALLBACK = BUILDER
                .comment("When Tide finds no valid catch for the spot (wrong biome, fluid or conditions),",
                        "fall back to the vanilla fishing loot table instead of catching nothing.")
                .define("vanillaFallback", true);
        ROD_BONUS_LOOT = BUILDER
                .comment("Apply Tide's rod bonus rolls for worker catches (Midas rod bonus gold, Village rod bonus loot).")
                .define("rodBonusLoot", true);
        WORKER_LUCK_BONUS = BUILDER
                .comment("Extra Tide luck granted to every worker catch, on top of rod enchantments and bait luck.")
                .defineInRange("workerLuckBonus", 0, -10, 10);
        BUILDER.pop();

        BUILDER.push("journal");
        CREDIT_OWNER_JOURNAL = BUILDER
                .comment("Credit Tide fishing journal entries, stats and toasts to the worker's owner when the worker catches a journal fish.")
                .define("creditOwnerJournal", true);
        BUILDER.pop();

        SPEC = BUILDER.build();
    }

    private TideWorkersConfig() {
    }
}
