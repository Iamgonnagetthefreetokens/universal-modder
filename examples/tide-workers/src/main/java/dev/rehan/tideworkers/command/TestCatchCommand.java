package dev.rehan.tideworkers.command;

import com.li64.tide.Tide;
import com.li64.tide.data.fishing.CatchResult;
import com.li64.tide.data.fishing.FishingContext;
import dev.rehan.tideworkers.catchroll.CatchRoller;
import net.minecraft.commands.CommandDispatcher;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.item.FishingRodItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;

import java.util.stream.Collectors;

/**
 * {@code /tideworkers testcatch} - a dry run of the worker catch roll at the sender's
 * position. It builds the exact {@link FishingContext} a hired fisherman would use and
 * prints what Tide would hand over, without giving or crediting anything. This is the
 * in-game oracle for the addon: if this prints plausible fish, the bridge is alive.
 */
public final class TestCatchCommand {

    private TestCatchCommand() {
    }

    public static void register(CommandDispatcher<CommandSourceStack> dispatcher) {
        dispatcher.register(Commands.literal("tideworkers")
                .requires(source -> source.hasPermission(2))
                .then(Commands.literal("testcatch")
                        .executes(context -> testCatch(context.getSource()))));
    }

    private static int testCatch(CommandSourceStack source) {
        ServerPlayer player;
        try {
            player = source.getPlayerOrException();
        } catch (Exception e) {
            source.sendSuccess(() -> Component.translatable("tideworkers.command.players_only"), false);
            return 0;
        }

        if (Tide.FISHING_MANAGER == null) {
            source.sendSuccess(() -> Component.translatable("tideworkers.command.no_tide"), false);
            return 0;
        }

        ServerLevel level = source.getLevel();
        ItemStack rod = player.getMainHandItem();
        if (!(rod.getItem() instanceof FishingRodItem)) rod = Items.FISHING_ROD.getDefaultInstance();

        BlockPos blockPos = player.blockPosition();
        FishingContext context = CatchRoller.buildContext(level, player.position(), blockPos, rod);

        CatchResult result;
        try {
            result = Tide.FISHING_MANAGER.selectCatch(context);
        } catch (Exception e) {
            String message = String.valueOf(e.getMessage());
            source.sendSuccess(() -> Component.translatable("tideworkers.command.error", message), false);
            return 0;
        }

        if (result.isEmpty()) {
            source.sendSuccess(() -> Component.translatable("tideworkers.command.testcatch.empty"), false);
            return 0;
        }

        String kind = result.isFish() ? "fish" : result.isCrate() ? "crate" : result.isLoot() ? "loot" : "other";
        String items = result.items().stream()
                .filter(stack -> !stack.isEmpty())
                .map(stack -> stack.getCount() + "x " + stack.getHoverName().getString())
                .collect(Collectors.joining(", "));
        source.sendSuccess(() -> Component.translatable("tideworkers.command.testcatch.result", kind, items), false);
        return 1;
    }
}
