# Tales of the Tag

A fan-made first-person horror game that looks and plays like **Gorilla Tag**, built
around the community's ghost folklore. You're alone in a private **Forest** lobby.
Find the 8 lost tapes, learn each ghost's story, and escape through the mirror in
the stump.

*Fan project. Not affiliated with Another Axiom.*

## Play

ES modules need an HTTP server (opening the file with `file://` won't work):

```sh
cd examples/tales-of-the-tag
python3 -m http.server 8000
# open http://localhost:8000/
```

Headphones are recommended, because every ghost sound is positioned in 3D.

## Controls

| Input | Action |
|---|---|
| **Hold LMB / RMB** (or **Q / R**) | Grab with your left or right hand: the ground, a tree trunk, a wall, a rock |
| **Drag the mouse DOWN while holding** | On the ground, shove yourself forward. On a tree or wall, pull yourself up. |
| **Let go while moving** | Fling yourself, like in the real game |
| **WASD** | Knuckle-walk. Your hands plant on the ground as you go. |
| **SHIFT** | Sprint (uses stamina) |
| **Hold + release SPACE** | Crouch, then leap |
| **E** | Use the computer, or mute/unmute the siren |
| **M** / **ESC** | Mute / pause |

To climb, use alternating hands: grab with one, pull down, grab higher with the
other, then let go of the first.

## The Forest

These landmarks are laid out like the classic map:
- **The Stump**: where you spawn. Inside are the **computer** (set your name and a 0–9 RGB color code, like in GT), the **leaderboard** (it lists everyone in the lobby, including ghosts), and a working **mirror** that shows your monke.
- The **ramp** from the stump roof down to the **gazebo**.
- The big **treehouse**, the **rope bridge**, and the far platform.
- The **siren** pole, the **tutorial** fence, the fallen log, and the north rocks.

## The ghosts (Phasmophobia-style)

Ghosts are **not** around all the time. A director rolls random events: sightings,
songs broadcast through the siren, hand taps behind you, and, once your **sanity**
is low enough, **hunts**. Before every hunt the siren screams and the birds go
quiet. Then the sky turns red and a ghost comes for you.

| Ghost | Folklore behavior |
|---|---|
| **DAISY09** | Pink (color code 9,6,9), long arms, shifts color as she walks. A distorted computer voice sings "Daisy Bell". She walks stiffly down the stump ramp to the gazebo and **points** at someone. In a hunt she moves in jerky steps and glitches closer. |
| **PBBV** | The first ghost. Salmon fur, red eyes, hands held in a triangle. Paces the bridge in static, rasping "P… B… B… V…". Get too close and you hear "PBBV is watching. PBBV is here." While he's in the lobby, only his name shows on the leaderboard. In a hunt he's slow while you **look** at him and fast when you don't. |
| **J3VU** | Neon green (0,9,0), long arms. A deep TTS voice says "I just want to be heard. I am not PBBV. I am J3VU", then a slowed-down "Run Rabbit" plays. He shows up at the tutorial edge or the stump and **blinks** toward you. |
| **ECHO** | Cyan, with a music-box "Run Rabbit". Mostly seen **in the mirror**, standing right behind you. |
| **LUCY** | The ghost that's actually in the real game: a skeleton monke. **Stand still too long** and she runs at you, picks you up, and lifts you into the sky. |

The folklore test works here too: mute the siren, and a real ghost's broadcast stops.

**Bananas** restore sanity. Getting caught costs one of your 3 lives. Names and color
codes that belong to ghosts are a bad idea.

## Files

| File | Contents |
|---|---|
| `index.html` | Page, HUD, and menus |
| `game.js` | Player, arm locomotion, hands, mirror, HUD, game loop |
| `world.js` | The Forest map (meshes and colliders) |
| `physics.js` | Signed-distance collision (boxes, ramps, trunks, the stump ring) |
| `monke.js` | Gorilla Tag-style monke models, hands, and pixel name tags |
| `ghosts.js` | Phasmophobia-style ghost director and per-ghost behaviors |
| `audio.js` | All sound: 3D audio, the computer-voice songs, TTS, ambience |
| `lore.js` | The 8 tapes |
| `three.module.js` | Three.js r170 (local copy, so the game works offline) |
| `index-city.html`, `index2d.html` | Earlier versions (night city in 3D, top-down 2D) |

The game lowers its own graphics quality (resolution first, then shadows) on slower machines.
