namespace BattleCatsBox
{
    /// <summary>
    /// Two buildings, both cloned from working vanilla ones so the city logic
    /// (kingdom colors, zones, placement rules) comes for free:
    /// a Cat Base to drop into a cat town, and a Cat Cannon for the god power.
    /// </summary>
    public static class BattleCatsBuildings
    {
        public const string CATBASE = "battlecats_catbase";
        public const string CANNON = "battlecats_cannon";

        public static void Initialize()
        {
            CatBase();
            Cannon();
        }

        private static void CatBase()
        {
            if (AssetManager.buildings.has(CATBASE)) return;

            BuildingAsset catbase = AssetManager.buildings.clone(CATBASE, "house_human_0");

            // A folder, used exactly as written.
            catbase.sprite_path = "buildings/battlecats_catbase";

            // The game preloaded every building's frames during its own startup,
            // before this mod existed. Load this one now, or placing it throws
            // "Index was out of range".
            catbase.loadBuildingSprites();

            // Same story for the atlas that recolors it in the owner's colour.
            catbase.atlas_asset = AssetManager.dynamic_sprites_library.get(catbase.atlas_id);
        }

        private static void Cannon()
        {
            if (AssetManager.buildings.has(CANNON)) return;

            BuildingAsset cannon = AssetManager.buildings.clone(CANNON, "house_human_0");

            cannon.sprite_path = "buildings/battlecats_cannon";
            cannon.loadBuildingSprites();
            cannon.atlas_asset = AssetManager.dynamic_sprites_library.get(cannon.atlas_id);

            // Not housing: it is a gun, not a home. Its own type so cities count
            // it separately, and not part of any build order yet - the god power
            // is what puts cannons down.
            cannon.city_building = true;
            cannon.max_houses = 0;
            cannon.housing_slots = 0;
            cannon.type = "type_battlecats_cannon";
        }
    }
}
