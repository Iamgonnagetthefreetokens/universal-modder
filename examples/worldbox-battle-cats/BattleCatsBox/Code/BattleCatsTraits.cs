namespace BattleCatsBox
{
    /// <summary>
    /// Cat traits in their own tab of the trait book: catnip (stamina regen and
    /// mood), bomb fur (explodes on death) and purr (a healing welcome gift).
    /// </summary>
    public static class BattleCatsTraits
    {
        public const string GROUP = "battlecats_traits";
        public const string CATNIP = "battlecats_catnip";
        public const string BOMB_FUR = "battlecats_bomb_fur";
        public const string PURR = "battlecats_purr";

        public static void Initialize()
        {
            Group();
            Catnip();
            BombFur();
            Purr();
        }

        // Groups before the traits that point at them.
        private static void Group()
        {
            if (AssetManager.trait_groups.has(GROUP)) return;

            AssetManager.trait_groups.add(new ActorTraitGroupAsset
            {
                id = GROUP,
                name = "trait_group_" + GROUP,   // the locale key, not the text
                color = "#F0A83C"
            });
        }

        private static void Catnip()
        {
            if (AssetManager.traits.has(CATNIP)) return;

            ActorTrait catnip = new ActorTrait
            {
                id = CATNIP,
                needs_to_be_explored = false,
                path_icon = "ui/Icons/iconBattleCatsCatnip",
                group_id = GROUP,
                rate_birth = 0,
                can_be_given = true,
                can_be_removed = true,
                can_be_cured = false
            };

            // add() registers the trait AND allocates its stat block.
            AssetManager.traits.add(catnip);

            catnip.base_stats["happiness"] = 20f;
            catnip.base_stats["stamina"] = 20f;

            // every few seconds, while the unit is alive
            catnip.special_effect_interval = 3f;
            catnip.action_special_effect = (BaseSimObject pSelf, WorldTile pTile) =>
            {
                Actor actor = pSelf as Actor;
                if (actor == null || !actor.isAlive()) return false;

                actor.restoreStamina(5);
                return true;
            };
        }

        private static void BombFur()
        {
            if (AssetManager.traits.has(BOMB_FUR)) return;

            ActorTrait bombFur = new ActorTrait
            {
                id = BOMB_FUR,
                needs_to_be_explored = false,
                path_icon = "ui/Icons/iconBattleCatsBomb",
                group_id = GROUP,
                rate_birth = 0,
                can_be_given = true,
                can_be_removed = true,
                can_be_cured = false
            };

            AssetManager.traits.add(bombFur);

            bombFur.base_stats["damage"] = 4f;
            bombFur.base_stats["area_of_effect"] = 2f;

            // when the unit dies: go out in a bang
            bombFur.action_death = (BaseSimObject pSelf, WorldTile pTile) =>
            {
                Actor actor = pSelf as Actor;
                if (actor == null || pTile == null) return false;

                EffectsLibrary.spawnExplosionWave(pTile.posV3, 2.5f, 0.4f);
                MusicBox.playSound("event:/SFX/WEAPONS/WeaponFireballStart", pTile);
                return true;
            };
        }

        private static void Purr()
        {
            if (AssetManager.traits.has(PURR)) return;

            ActorTrait purr = new ActorTrait
            {
                id = PURR,
                needs_to_be_explored = false,
                path_icon = "ui/Icons/iconBattleCatsPurr",
                group_id = GROUP,
                rate_birth = 0,
                can_be_given = true,
                can_be_removed = true,
                can_be_cured = false
            };

            AssetManager.traits.add(purr);

            purr.base_stats["happiness"] = 10f;

            // once, the moment addTrait() puts it on a unit
            purr.action_on_augmentation_add = (NanoObject pTarget, BaseAugmentationAsset pTrait) =>
            {
                Actor actor = pTarget as Actor;
                if (actor == null || !actor.isAlive()) return false;

                actor.restoreHealth(actor.getMaxHealth());   // a welcome gift, once
                return true;
            };
        }
    }
}
