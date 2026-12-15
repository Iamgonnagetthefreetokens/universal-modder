package dev.rehan.tideworkers;

import dev.rehan.tideworkers.command.TestCatchCommand;
import dev.rehan.tideworkers.config.TideWorkersConfig;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.event.RegisterCommandsEvent;
import net.minecraftforge.fml.ModLoadingContext;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.config.ModConfig;
import net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

/**
 * Tide x Villager Workers - a compatibility addon that makes hired fishermen fish with
 * Tide 2's catch system (fish, crates and loot) instead of the vanilla fishing loot table,
 * and credits catches to the owner's fishing journal.
 *
 * <p>Requires Forge 1.20.1 plus the mods Tide 2, Villager Workers and Villager Recruits.</p>
 */
@Mod(TideWorkers.MOD_ID)
public class TideWorkers {
    public static final String MOD_ID = "tideworkers";
    public static final Logger LOGGER = LogManager.getLogger(MOD_ID);

    public TideWorkers() {
        ModLoadingContext.get().registerConfig(ModConfig.Type.SERVER, TideWorkersConfig.SPEC);

        // RegisterCommandsEvent is a Forge (game) bus event, not a mod bus event.
        MinecraftForge.EVENT_BUS.addListener(this::onRegisterCommands);
    }

    private void onRegisterCommands(RegisterCommandsEvent event) {
        TestCatchCommand.register(event.getDispatcher());
    }
}
