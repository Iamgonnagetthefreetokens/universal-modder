using NeoModLoader.api;
using NeoModLoader.General;
using NeoModLoader.General.UI.Tab;
using UnityEngine;

namespace BattleCatsBox
{
    /// <summary>
    /// The cat god powers and their tab on the power bar:
    /// spawn a cat, rain cat food, fire the Cat Cannon, spawn a cat swarm.
    /// </summary>
    public static class BattleCatsPowers
    {
        public const string SPAWN = "battlecats_spawn_cat";
        public const string FOOD = "battlecats_cat_food_rain";
        public const string BLAST = "battlecats_cannon_blast";
        public const string SWARM = "battlecats_cat_swarm";

        private const string TAB = "Tab_BattleCats";
        private static PowersTab tab;
        private static bool laid_out;

        private static readonly string[] ROSTER = new string[]
        {
            BattleCatsActors.CAT,
            BattleCatsActors.TANKCAT,
            BattleCatsActors.FASTCAT,
            BattleCatsActors.SNIPERCAT,
            BattleCatsActors.BOMBERCAT
        };

        public static void Initialize()
        {
            Powers();
            Tab();
        }

        private static void Powers()
        {
            // 1. spawn a random cat of the roster
            if (AssetManager.powers.get(SPAWN) == null)
            {
                GodPower spawn = new GodPower
                {
                    id = SPAWN,
                    name = SPAWN,
                    rank = PowerRank.Rank0_free,
                    path_icon = "ui/Icons/iconBattleCatsSpawn",
                    unselect_when_window = true,
                    show_tool_sizes = false,
                    click_action = (WorldTile pTile, string pPowerID) =>
                    {
                        if (pTile == null || World.world == null) return false;

                        string id = ROSTER[Random.Range(0, ROSTER.Length)];
                        World.world.units.spawnNewUnit(id, pTile, pSpawnSound: true, pAdultAge: true);
                        MusicBox.playSound("event:/SFX/UNIQUE/SpawnCloud", pTile.pos.x, pTile.pos.y);
                        return true;
                    }
                };
                AssetManager.powers.add(spawn);
            }

            // 2. rain cat food from the sky
            if (AssetManager.powers.get(FOOD) == null)
            {
                GodPower food = new GodPower
                {
                    id = FOOD,
                    name = FOOD,
                    rank = PowerRank.Rank0_free,
                    path_icon = "ui/Icons/iconBattleCatsFood",
                    click_action = (WorldTile pTile, string pPowerID) =>
                    {
                        if (pTile == null || World.world == null) return false;

                        World.world.drop_manager.spawn(pTile, BattleCatsDrops.CATFOOD, 15f, -1f, -1L);
                        foreach (WorldTile n in pTile.neighboursAll)
                        {
                            World.world.drop_manager.spawn(n, BattleCatsDrops.CATFOOD, 15f, -1f, -1L);
                        }
                        return true;
                    }
                };
                AssetManager.powers.add(food);
            }

            // 3. fire the Cat Cannon: a blast at the clicked tile
            if (AssetManager.powers.get(BLAST) == null)
            {
                GodPower blast = new GodPower
                {
                    id = BLAST,
                    name = BLAST,
                    rank = PowerRank.Rank0_free,
                    path_icon = "ui/Icons/iconBattleCatsBlast",
                    unselect_when_window = true,
                    show_tool_sizes = false,
                    click_action = (WorldTile pTile, string pPowerID) =>
                    {
                        if (pTile == null) return false;

                        EffectsLibrary.spawnExplosionWave(pTile.posV3, 3f, 0.5f);
                        MusicBox.playSound("event:/SFX/WEAPONS/WeaponFireballStart", pTile);
                        return true;
                    }
                };
                AssetManager.powers.add(blast);
            }

            // 4. spawn a swarm of cats
            if (AssetManager.powers.get(SWARM) == null)
            {
                GodPower swarm = new GodPower
                {
                    id = SWARM,
                    name = SWARM,
                    rank = PowerRank.Rank0_free,
                    path_icon = "ui/Icons/iconBattleCatsSwarm",
                    unselect_when_window = true,
                    show_tool_sizes = false,
                    click_action = (WorldTile pTile, string pPowerID) =>
                    {
                        if (pTile == null || World.world == null) return false;

                        World.world.units.spawnNewUnit(BattleCatsActors.CAT, pTile, pSpawnSound: true, pAdultAge: true);
                        int spawned = 1;
                        foreach (WorldTile n in pTile.neighboursAll)
                        {
                            if (spawned >= 5) break;
                            World.world.units.spawnNewUnit(BattleCatsActors.CAT, n, pSpawnSound: false, pAdultAge: true);
                            spawned++;
                        }
                        return true;
                    }
                };
                AssetManager.powers.add(swarm);
            }
        }

        private static void Tab()
        {
            if (tab != null) return;

            tab = TabManager.CreateTab(
                TAB,                              // internal tab id
                "battlecats_tab",                  // locale key for the name
                "battlecats_tab_description",     // locale key for the tooltip
                Icon("iconBattleCatsTab"));

            if (tab == null) return;   // something went wrong, don't keep going

            Buttons();
        }

        /**
         * The tab's own Start() has not run at mod load, so its parent is still
         * null and laying it out there throws. Main.Update() calls this until it
         * takes.
         */
        public static void LayoutWhenReady()
        {
            if (laid_out || tab == null) return;
            if (PowerTabController.instance == null) return;

            try
            {
                tab.recalc();       // width from the buttons inside it
                tab.sortButtons();  // and put them in order
                laid_out = true;
            }
            catch
            {
                // UI container is still initializing during the game loading screen
            }
        }

        private static void Buttons()
        {
            PowerButtonCreator.CreateGodPowerButton(SPAWN, Icon("iconBattleCatsSpawn"), tab.transform);
            PowerButtonCreator.CreateGodPowerButton(FOOD, Icon("iconBattleCatsFood"), tab.transform);
            PowerButtonCreator.CreateGodPowerButton(BLAST, Icon("iconBattleCatsBlast"), tab.transform);
            PowerButtonCreator.CreateGodPowerButton(SWARM, Icon("iconBattleCatsSwarm"), tab.transform);
        }

        // A missing sprite is an invisible button, so never hand one back.
        private static Sprite Icon(string pName)
        {
            Sprite sprite = SpriteTextureLoader.getSprite("ui/Icons/" + pName);
            if (sprite == null) sprite = SpriteTextureLoader.getSprite("ui/Icons/iconWarning");
            return sprite;
        }
    }
}
