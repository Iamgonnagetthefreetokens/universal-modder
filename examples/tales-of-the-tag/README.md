# Tales of the Tag

A fan-made **first-person 3D** horror-exploration game inspired by the Gorilla Tag
ghost folktales (Daisy09, J3CU, and friends). You are the newest player in a cursed
lobby called **THE_CITY**. Find the 8 lost lore tapes, learn the truth, and escape
through the mirror — before the ghosts tag you.

## Play

Serve this folder (ES modules need http, not `file://`):

```sh
python3 -m http.server 8000
# then open http://localhost:8000/
```

Click the screen to lock the mouse.

- **MOUSE**: look around (your flashlight follows your view)
- **WASD / Arrows**: move. Movement has momentum, so you speed up, coast, and slide along walls.
- **SHIFT**: sprint (drains stamina)
- **Hold SPACE, release**: crouch, then **push off**. You launch forward like a real gorilla and glide.
- **E / Enter**: close a tape after reading it
- **M**: mute
- **ESC**: release the mouse

Your gorilla arms are visible and swing with your speed. The camera bobs as you
knuckle-walk, dips when you crouch, and the field of view widens during launches.

## The ghosts

| Ghost | Behavior |
|---|---|
| **DAISY09** | Drifts toward you and phases through buildings. Slow, relentless. |
| **J3CU** | A glitch that blinks to a spot near you every few seconds, then charges. |
| **THE WATCHER** | A tall shadow that only moves when it's **not** in your flashlight beam. |

Every ghost has a floating name tag. If one tags you, you lose one of your 3 hearts
and get a jumpscare. The ghost is then banished, and you get 3 seconds of mercy.
Ghosts speed up a little with each tape you find. Find all 8 tapes to unseal the
exit mirror. The minimap only shows ghosts that are close to you.

## Files

- `index.html`: the 3D game. All graphics and sound are generated in code.
- `three.module.js`: a local copy of Three.js r170, so the game works offline.
- `index2d.html`: the original top-down 2D version.
