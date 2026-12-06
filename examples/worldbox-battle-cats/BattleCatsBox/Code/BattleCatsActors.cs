using System.Collections.Generic;

namespace BattleCatsBox
{
    /// <summary>
    /// The cat roster. The base cat is cloned from a finished civ creature so it
    /// inherits cities, kingdoms and war, then gets its own pixel art. The other
    /// four are cloned from the base cat: same wiring, different stats, colors
    /// and art folders.
    /// </summary>
    public static class BattleCatsActors
    {
        public const string CAT = "battlecats_cat";
        public const string TANKCAT = "battlecats_tankcat";
        public const string FASTCAT = "battlecats_fastcat";
        public const string SNIPERCAT = "battlecats_snipercat";
        public const string BOMBERCAT = "battlecats_bombercat";

        private struct Def
        {
            public string Id;
            public string From;
            public string Color;
            public string Icon;
            public string Name;
            public string Species;
            public float Health;
            public float Damage;
            public float Speed;
            public float AttackSpeed;
            public float Armor;
            public float Range;
        }

        private static readonly Def[] Defs = new Def[]
        {
            new Def { Id = CAT, From = "human", Color = "#F0A83C", Icon = "iconBattleCatsCat",
                     Name = "Battle Cat", Species = "cattus",
                     Health = 70, Damage = 10, Speed = 34f, AttackSpeed = 10f, Armor = 2f, Range = 0f },
            new Def { Id = TANKCAT, From = CAT, Color = "#9AA3AB", Icon = "iconBattleCatsTankcat",
                     Name = "Tank Cat", Species = "armoratus",
                     Health = 190, Damage = 12, Speed = 20f, AttackSpeed = 8f, Armor = 10f, Range = 0f },
            new Def { Id = FASTCAT, From = CAT, Color = "#F5F0E6", Icon = "iconBattleCatsFastcat",
                     Name = "Lunge Cat", Species = "velox",
                     Health = 45, Damage = 9, Speed = 58f, AttackSpeed = 14f, Armor = 0f, Range = 0f },
            new Def { Id = SNIPERCAT, From = CAT, Color = "#5A5F66", Icon = "iconBattleCatsSnipercat",
                     Name = "Sniper Cat", Species = "sagittarius",
                     Health = 50, Damage = 18, Speed = 30f, AttackSpeed = 8f, Armor = 1f, Range = 6f },
            new Def { Id = BOMBERCAT, From = CAT, Color = "#F0A83C", Icon = "iconBattleCatsBombercat",
                     Name = "Bomber Cat", Species = "pyrocatus",
                     Health = 65, Damage = 13, Speed = 32f, AttackSpeed = 11f, Armor = 1f, Range = 0f },
        };

        public static void Initialize()
        {
            for (int i = 0; i < Defs.Length; i++)
            {
                Register(Defs[i]);
            }
        }

        private static void Register(Def pDef)
        {
            if (AssetManager.actor_library.has(pDef.Id)) return;
            if (!AssetManager.actor_library.has(pDef.From)) return;   // donor missing, skip quietly

            ActorAsset asset = AssetManager.actor_library.clone(pDef.Id, pDef.From);

            asset.name_locale = pDef.Name;
            asset.civ = true;
            asset.auto_civ = true;
            asset.can_have_subspecies = true;
            asset.actor_size = ActorSize.S13_Human;
            asset.color_hex = pDef.Color;
            asset.icon = pDef.Icon;

            // visible immediately: no need to discover them first
            asset.needs_to_be_explored = false;

            // Taxonomy: what the knowledge window shows.
            asset.name_taxonomic_genus = "felis";
            asset.name_taxonomic_species = pDef.Species;
            asset.collective_term = "a clowder";

            // Stats. clone() already ran add(), so base_stats exists here.
            asset.base_stats["health"] = pDef.Health;
            asset.base_stats["damage"] = pDef.Damage;
            asset.base_stats["speed"] = pDef.Speed;
            asset.base_stats["attack_speed"] = pDef.AttackSpeed;
            asset.base_stats["armor"] = pDef.Armor;
            if (pDef.Range > 0f)
            {
                asset.base_stats["range"] = pDef.Range;
            }

            // Cat art: each cat gets its own folder of walk/swim frames.
            asset.texture_asset = new ActorTextureSubAsset("actors/species/other/" + pDef.Id + "/", false);
            asset.has_advanced_textures = false;
            asset.animation_walk = ActorAnimationSequences.walk_0_3;
            asset.animation_swim = ActorAnimationSequences.swim_0_3;
            asset.animation_idle = ActorAnimationSequences.walk_0;

            // No shadow art shipped; skip the shadow load or the game logs an
            // asset error for every cat.
            asset.shadow = false;

            // Wire the cat into its own kingdom instead of the donor's.
            asset.kingdom_id_wild = BattleCatsKingdoms.WILD;
            asset.kingdom_id_civilization = BattleCatsKingdoms.CIV;
            asset.banner_id = "human";
            asset.architecture_id = "human";
            asset.build_order_template_id = "build_order_advanced";
            asset.name_template_sets = new string[] { "human_default_set" };
            asset.civ_base_cities = 3;
            asset.family_limit = 20;

            asset.addPreferredColors("teal", "lime");
            asset.addResource("meat", 1, pNewList: true);
            asset.addResource("bones", 1);

            asset.addGenome(
                ("health", 70f), ("stamina", 150f), ("lifespan", 300f),
                ("damage", 10f), ("speed", 34f), ("offspring", 2f),
                ("intelligence", 5f), ("diplomacy", 4f), ("warfare", 3f),
                ("stewardship", 3f));
        }
    }
}
