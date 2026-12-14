package dev.rehan.tideworkers.mixin;

import com.talhanation.recruits.client.gui.DebugInvScreen;
import net.minecraft.client.gui.GuiGraphics;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Workaround for a Villager Recruits bug (present in 1.15.2 and current main).
 *
 * <p>{@code DebugInvScreen#renderLabels()} ends with a {@code popPose()} that has no
 * matching {@code pushPose()} anywhere in the method. Opening that screen (creative
 * mode + recruit spawn egg) therefore eats the {@code AbstractContainerScreen} wrapper
 * pose and then the frame's base pose; the next {@code pushPose()} - typically the
 * toast renderer - dies with {@code NoSuchElementException} at {@code ArrayDeque.getLast},
 * which is the "crash when opening the recruit inventory" report.</p>
 *
 * <p>We push one extra pose at the head of the method: the orphan pop consumes ours,
 * the vanilla wrapper pop consumes its own, and the base pose survives. If recruits
 * ever fixes the upstream bug the extra push just leaks for the lifetime of the
 * frame's {@code GuiGraphics} (created fresh every frame), which is harmless.</p>
 */
@Mixin(value = DebugInvScreen.class, remap = false)
public class DebugInvScreenPoseMixin {

    // remap = false: renderLabels is a Villager Recruits method, not an obfuscated
    // Minecraft one - the mixin AP must not look it up in the MC mappings.
    @Inject(method = "renderLabels", at = @At("HEAD"), remap = false)
    private void tideworkers$balancePoseStack(GuiGraphics guiGraphics, int mouseX, int mouseY, CallbackInfo ci) {
        guiGraphics.pose().pushPose();
    }
}
