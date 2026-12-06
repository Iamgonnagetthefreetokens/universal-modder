using NeoModLoader.api;

namespace BattleCatsBox
{
    /// <summary>
    /// BattleCatsBox entry point. Registration order matters: trait groups go in
    /// before the traits that point at them, kingdoms before the actors that use
    /// them.
    /// </summary>
    public class Main : BasicMod<Main>
    {
        protected override void OnModLoad()
        {
            LogInfo("BattleCatsBox is alive!");

            BattleCatsKingdoms.Initialize();
            BattleCatsTraits.Initialize();
            BattleCatsActors.Initialize();
            BattleCatsBuildings.Initialize();
            BattleCatsDrops.Initialize();
            BattleCatsPowers.Initialize();
        }

        // BasicMod does not define Update, so this is a plain MonoBehaviour method.
        public void Update()
        {
            if (!Config.game_loaded) return;

            // The power tab's own Start() has not run yet at mod load, so laying
            // it out there throws. Lay it out on the first frame it is ready.
            BattleCatsPowers.LayoutWhenReady();
        }
    }
}
