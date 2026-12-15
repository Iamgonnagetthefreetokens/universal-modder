package dev.rehan.tideworkers.mixin;

import com.talhanation.recruits.client.gui.DebugInvScreen;
import net.minecraft.client.gui.GuiGraphics;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Workaround for a Villager Recruits bug (present in the shipped 1.15.2 and current main).
 *
 * <p>Shipped recruits-1.15.2's {@code DebugInvScreen#renderLabels()} spans lines 267-425 and
 * ends with an orphan {@code popPose()} at line 423 that has no matching {@code pushPose()}
 * anywhere in the method. Opening that screen (creative mode + recruit spawn egg) therefore
 * eats the {@code AbstractContainerScreen} wrapper pose; the frame's next {@code pushPose()} -
 * typically the toast renderer - dies with {@code NoSuchElementException} at
 * {@code ArrayDeque.getLast} ("Missing base pose stack element"), which is the reported
 * "crash when opening the recruit inventory" report.</p>
 *
 * <p>We push one extra pose at the head of the method: the orphan pop consumes ours, the
 * vanilla wrapper pop consumes its own, and the base pose survives. If recruits ever fixes
 * the upstream bug the extra push just leaks for the lifetime of the frame's
 * {@code GuiGraphics} (created fresh every frame), which is harmless.</p>
 *
 * <p><b>REMAPPING:</b> {@code renderLabels} is a vanilla (mojang-mapping) method name, so
 * Forge's reobf renames it to its SRG name (m_...) in the shipped Recruits jar - a literal
 * {@code remap = false} lookup finds nothing and hard-crashes the game at startup
 * ("could not find any targets matching 'renderLabels'" - seen with an earlier build of this
 * mixin). The default {@code remap = true} makes the mixin AP emit the mojmap-&gt;SRG refmap
 * entry so the injection resolves at runtime. (Contrast: {@code spawnFishingLoot} in the
 * WorkGoal mixin is NOT a vanilla name, which is why that one needs {@code remap = false}.)</p>
 */
@Mixin(DebugInvScreen.class)
public class DebugInvScreenPoseMixin {

    // No remap = false here: remapping must stay ON so "renderLabels" resolves to the
    // SRG name Recruits' shipped class actually carries.
    @Inject(method = "renderLabels", at = @At("HEAD"))
    private void tideworkers$balancePoseStack(GuiGraphics guiGraphics, int mouseX, int mouseY, CallbackInfo ci) {
        guiGraphics.pose().pushPose();
    }
}
