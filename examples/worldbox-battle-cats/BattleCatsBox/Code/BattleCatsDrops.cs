namespace BattleCatsBox
{
    /// <summary>
    /// Cat Food: the Battle Cats currency, as a falling drop. When it lands it
    /// feeds every cat nearby - a small heal and a sparkle.
    /// </summary>
    public static class BattleCatsDrops
    {
        public const string CATFOOD = "battlecats_catfood";

        public static void Initialize()
        {
            if (AssetManager.drops.has(CATFOOD)) return;

            DropAsset catfood = new DropAsset
            {
                id = CATFOOD,
                path_texture = "drops/battlecats_catfood",   // sprite in GameResources/drops/
                type = DropType.DropMagic,
                animated = true,
                animation_speed = 0.05f,
                default_scale = 0.1f,
                falling_speed = 3.0f,
                sound_drop = "event:/SFX/DROPS/DropBlessing"
            };

            // what happens the moment it touches the ground
            catfood.action_landed = (WorldTile pTile, string pDropID) =>
            {
                if (pTile == null || World.world == null) return;

                foreach (Actor a in Finder.getUnitsFromChunk(pTile, 1, 3f))
                {
                    if (a != null && a.isAlive())
                    {
                        a.restoreHealth(10);
                    }
                }

                EffectsLibrary.spawnAt("fx_lightning_small", pTile.posV3, 0.2f);
                MusicBox.playSound("event:/SFX/DROPS/DropBlessing", pTile);
            };

            AssetManager.drops.add(catfood);
        }
    }
}
