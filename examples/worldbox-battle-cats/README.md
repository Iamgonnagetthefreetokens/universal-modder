# BattleCatsBox — Battle Cats as a WorldBox mod

A [NeoModLoader (NML)](https://github.com/WorldBoxOpenMods/ModLoader) source mod that brings
**Battle Cats** into **WorldBox**: a whole cat civilization plus the cat-fighting toolkit, in the
style of the mods built by the universal-modder loop.

## What's in it

**Seven cat unit types** (civ creatures — they found cities, join the cat kingdom and go to war):

| Actor id | Name | Role |
|---|---|---|
| `battlecats_cat` | Battle Cat | balanced all-rounder |
| `battlecats_tankcat` | Tank Cat | high health, heavy armor, slow |
| `battlecats_fastcat` | Lunge Cat | very fast, fragile |
| `battlecats_snipercat` | Sniper Cat | long range, high damage |
| `battlecats_bombercat` | Bomber Cat | medium stat all-rounder |
| `battlecats_megacat` | Mega Cat | big, tough, hits hard |
| `battlecats_ninjacat` | Ninja Cat | very fast attacker |

**A dog enemy roster** — the classic rivals. Cloned from the wolf, so they are wild animals that
hate cats:

| Actor id | Name | Role |
|---|---|---|
| `battlecats_dog_hound` | Hound | balanced dog |
| `battlecats_dog_bulldog` | Bulldog | tanky, armored |
| `battlecats_dog_greyhound` | Greyhound | very fast |

**Two factions** — `battlecats` + `battlecats_nomads` (cats) and `battlecats_hounds` +
`battlecats_hounds_nomads` (dogs). Cats and dogs are sworn enemies, so drop both on the map and
watch the wars start.

**Two buildings**, cloned from working vanilla buildings and re-skinned with custom pixel art:

- `battlecats_catbase` — the Cat Base (cloned from a vanilla house, so cities accept it).
- `battlecats_cannon` — the Cat Cannon (non-housing, its own type; place it with the god power).

**Cat Food** — a falling drop (the Battle Cats currency). When it lands it heals every cat nearby.

**Three cat traits** in their own "Battle Cats" tab of the trait book:

- `battlecats_catnip` — stamina regen + happiness, ticking every 3 s.
- `battlecats_bomb_fur` — the cat explodes on death.
- `battlecats_purr` — heals to full once, the moment it's added.

**Six god powers** on a dedicated "Battle Cats" power tab:

- **Spawn Cat** — summons a random cat of the roster.
- **Summon Mega Cat** — calls the Mega Cat to the tile.
- **Cat Food Rain** — drops Cat Food on the tile and its neighbours.
- **Cat Cannon** — a blast at the clicked tile.
- **Cat Cannon Barrage** — hold to paint the map with blasts (pick a brush size first).
- **Cat Swarm** — five cats at your cursor.

## Install

1. Own **WorldBox** on Steam (PC). Modding needs the PC version, not mobile.
2. Enable **Experimental Mode** in the game's settings (it flips off after game updates — check it
   again after every update).
3. Install **NeoModLoader**: drop `NeoModLoader.dll` into
   `<worldbox>/worldbox_Data/StreamingAssets/Mods/` (delete any NCMS files first). See the
   [NML repo](https://github.com/WorldBoxOpenMods/ModLoader) for the current release.
4. Copy the **`BattleCatsBox/`** folder from this repo into `<worldbox>/Mods/`:

   ```text
   <worldbox>/Mods/BattleCatsBox/
   ├── mod.json
   ├── icon.png
   ├── Code/          # NML compiles these .cs files at launch
   ├── Locales/
   └── GameResources/ # custom pixel art
   ```

5. Launch WorldBox, open the **Mods** window, enable **BattleCatsBox**, and start a world.

## Use

- Pick the **Battle Cats** tab at the bottom of the screen and arm a power, then click the map.
- **Spawn Cat / Cat Swarm** put cats down; leave them alone and `auto_civ` means they settle, build
  and form kingdoms. Give them a **Cat Base** to anchor a town.
- **Cat Food Rain** then let the cats walk over the food — they heal.
- **Cat Cannon** for artillery.
- In the trait editor (inspect a cat → traits), add **Catnip**, **Bomb Fur** or **Purr** to any cat.

## Develop / regenerate the art

All art is procedurally generated pixel art (no external assets), by `tools/make_sprites.py`
(Pillow only):

```bash
pip install pillow
python3 tools/make_sprites.py     # rewrites GameResources/ and icon.png, rebuilds preview.png
```

`preview.png` is a contact sheet of everything generated. The C# follows the WorldBox Modding-Box
guide's NML API (see `MODLOG.md` and the field note for the gotchas).

## Status

Built against the documented NML API (WorldBox Modding-Box guide, NML 1.2.x era). **Not yet
verified in a live WorldBox** — this environment had no WorldBox install, so the code has not been
executed in-game. See `MODLOG.md` for exactly what was and wasn't checked.

## Credits

- WorldBox and its modding community; NeoModLoader (NML) — the loader and its API.
- Battle Cats (PONOS) — this is an homage mod for a game the user owns; all art is original
  pixel art generated for this mod, no game assets redistributed.
- Built with AI via universal-modder.
