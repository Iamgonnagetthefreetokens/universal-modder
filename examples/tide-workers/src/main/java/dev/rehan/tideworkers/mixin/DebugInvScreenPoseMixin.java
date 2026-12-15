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
 *
 * <p><b>Why two injectors:</b> {@code renderLabels} is DebugInvScreen's override of the
 * vanilla {@code AbstractContainerScreen#renderLabels}, so in Recruits' reobfuscated
 * production jar the method is spelled with its 1.20.1 SRG name, {@code m_280003_}.
 * v1.0.0 of this mixin used {@code remap = false} on the dev name only, which matched
 * in a dev workspace but found no target in the real game - the screen kept crashing
 * (with a mixin injection failure instead of the pose-stack error). The first injector
 * below takes the normal remapped route (the annotation processor resolves the name up
 * the class hierarchy to the vanilla declaration and records the dev-to-SRG mapping in
 * {@code mixins.tideworkers.refmap.json}); the second hard-targets the production
 * spelling so the fix holds even if the refmap is empty. Both are optional
 * ({@code require = 0}): whichever spelling exists fires, and if both match we push
 * twice - one leaked push that dies with the frame's {@code GuiGraphics}.</p>
 */
@Mixin(DebugInvScreen.class)
public class DebugInvScreenPoseMixin {

    // Dev runtimes (official names) and production runtimes with a working refmap.
    @Inject(method = "renderLabels", at = @At("HEAD"), require = 0)
    private void tideworkers$balancePoseStack(GuiGraphics guiGraphics, int mouseX, int mouseY, CallbackInfo ci) {
        guiGraphics.pose().pushPose();
    }

    // Production fallback (reobfuscated Recruits jar): the 1.20.1 SRG name of
    // AbstractContainerScreen#renderLabels. remap = false keeps the literal spelling.
    @Inject(method = "m_280003_", at = @At("HEAD"), remap = false, require = 0)
    private void tideworkers$balancePoseStackSrg(GuiGraphics guiGraphics, int mouseX, int mouseY, CallbackInfo ci) {
        guiGraphics.pose().pushPose();
    }
}
