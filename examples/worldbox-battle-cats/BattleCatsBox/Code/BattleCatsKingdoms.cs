namespace BattleCatsBox
{
    /// <summary>
    /// A cat faction: a settled kingdom plus the nomadic stage before cats
    /// found a city. Pointing the cat actors at these is what keeps spawned
    /// cats out of the human kingdom.
    /// </summary>
    public static class BattleCatsKingdoms
    {
        public const string CIV = "battlecats";
        public const string WILD = "battlecats_nomads";

        public static void Initialize()
        {
            Civ();
            Wild();
        }

        private static void Civ()
        {
            if (AssetManager.kingdoms.has(CIV)) return;

            KingdomAsset civ = AssetManager.kingdoms.clone(CIV, "$TEMPLATE_CIV$");
            civ.addTag("battlecats");
            civ.addFriendlyTag("battlecats");
            civ.addEnemyTag("wolf");
            civ.setIcon("ui/Icons/iconBattleCatsKingdom");
        }

        private static void Wild()
        {
            if (AssetManager.kingdoms.has(WILD)) return;

            // $TEMPLATE_NOMAD$ already sets nomads/civ/mobs for us.
            KingdomAsset wild = AssetManager.kingdoms.clone(WILD, "$TEMPLATE_NOMAD$");
            wild.addTag("battlecats");
            wild.addFriendlyTag("battlecats");
            wild.setIcon("ui/Icons/iconBattleCatsKingdom");
        }
    }
}
