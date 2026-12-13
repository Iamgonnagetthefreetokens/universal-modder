package dev.rehan.tideworkers.catchroll;

import com.li64.tide.registries.TideEntityTypes;
import com.li64.tide.registries.entities.misc.fishing.TideFishingHook;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.phys.Vec3;

/**
 * A Tide fishing hook that never joins the world.
 *
 * <p>Tide's {@code FishingContext} wants a non-null hook: crate loot rolls go through
 * {@code FishingContext#createFishingLootParams()}, which reads the hook's position and
 * uses it as the loot {@code THIS_ENTITY}, and several fishing conditions query the hook's
 * rod accessories. Workers fish with their own bobber entity, so instead of forcing Tide's
 * hook into the world we create a detached one that carries the worker's rod and sits at the
 * bobber's position.</p>
 *
 * <p>Because the hook never ticks, {@code isOpenWaterFishing()} keeps its default value of
 * {@code true} (workers' bobber only times out while afloat, i.e. in open water anyway).</p>
 */
public class WorkerTideHook extends TideFishingHook {

    public WorkerTideHook(ServerLevel level, BlockPos pos, ItemStack rod) {
        super(TideEntityTypes.FISHING_BOBBER.get(), level);
        this.rod = rod;
        this.setPos(Vec3.atBottomCenterOf(pos));
    }
}
