namespace BattleCatsBox
{
    /// <summary>
    /// The factions: a cat kingdom and its nomadic stage, plus the dog kingdom
    /// that cats are sworn enemies of. Pointing the actors at these is what
    /// keeps spawned cats out of the human kingdom and dogs fighting cats.
    /// </summary>
    public static class BattleCatsKingdoms
    {
        public const string CIV = "battlecats";
        public const string WILD = "battlecats_nomads";
        public const string DOG_CIV = "battlecats_hounds";
        public const string DOG_WILD = "battlecats_hounds_nomads";

        public static void Initialize()
        {
            Civ();
            Wild();
            DogCiv();
            DogWild();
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

        private static void DogCiv()
        {
            if (AssetManager.kingdoms.has(DOG_CIV)) return;

            KingdomAsset dogs = AssetManager.kingdoms.clone(DOG_CIV, "$TEMPLATE_CIV$");
            dogs.addTag("battlecats_dogs");
            dogs.addFriendlyTag("battlecats_dogs");
            dogs.addEnemyTag("battlecats");   // dogs hate cats, the classic rivalry
            dogs.setIcon("ui/Icons/iconBattleCatsDogKingdom");
        }

        private static void DogWild()
        {
            if (AssetManager.kingdoms.has(DOG_WILD)) return;

            KingdomAsset wild = AssetManager.kingdoms.clone(DOG_WILD, "$TEMPLATE_NOMAD$");
            wild.addTag("battlecats_dogs");
            wild.addFriendlyTag("battlecats_dogs");
            wild.addEnemyTag("battlecats");
            wild.setIcon("ui/Icons/iconBattleCatsDogKingdom");
        }
    }
}
