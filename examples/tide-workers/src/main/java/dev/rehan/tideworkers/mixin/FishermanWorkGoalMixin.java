package dev.rehan.tideworkers.mixin;

import com.talhanation.workers.entities.FishermanEntity;
import com.talhanation.workers.entities.FishingBobberEntity;
import com.talhanation.workers.entities.ai.FishermanWorkGoal;
import dev.rehan.tideworkers.catchroll.CatchRoller;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * The single patch point of this addon.
 *
 * <p>{@code FishermanWorkGoal#spawnFishingLoot()} is where a Villager Workers fisherman
 * rolls the vanilla {@code minecraft:gameplay/fishing} loot table into its inventory. We run
 * first: if Tide's catch system handles the catch we cancel the original method; otherwise
 * it runs completely unchanged (disabled, Tide not ready, or the vanilla fallback).</p>
 */
@Mixin(FishermanWorkGoal.class)
public class FishermanWorkGoalMixin {

    // remap = false: spawnFishingLoot is a Villager Workers method, not an obfuscated
    // Minecraft one - the mixin AP must not look it up in the MC mappings.
    @Inject(method = "spawnFishingLoot", at = @At("HEAD"), cancellable = true, remap = false)
    private void tideworkers$rollTideCatch(CallbackInfo ci) {
        FishermanWorkGoal goal = (FishermanWorkGoal) (Object) this;
        FishermanEntity fisherman = goal.fisherman;
        FishingBobberEntity bobber = goal.fishingBobber;

        if (fisherman == null) return;
        if (CatchRoller.tryRollTideCatch(fisherman, bobber)) {
            ci.cancel();
        }
    }
}
