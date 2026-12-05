# Tales of the Tag

A fan-made first-person **Phasmophobia-style ghost investigation** that looks and plays
like **Gorilla Tag**, built around the community's ghost folklore. Something is haunting
your private **Forest** or **Canyon** lobby. Take your gear out into the map, collect evidence,
and figure out **which ghost it is** before it learns your name.

*Fan project. Not affiliated with Another Axiom or Kinetic Games.*

## Play

**Easiest:** download **`TalesOfTheTag.html`** and double-click it. It is the whole game in a single
file (Three.js included). It runs offline in Chrome, Edge or Firefox with no server. Rebuild it after
changing the source with `./build-single.sh` (needs Node).

**From source:** the ES modules need an HTTP server (`index.html` won't load from `file://`):

```sh
cd examples/tales-of-the-tag
python3 -m http.server 8000
# open http://localhost:8000/
```

Headphones are recommended, because every ghost sound is positioned in 3D.

Press **ESC** to pause. The pause screen has settings for mouse sensitivity, volume, field of view and
invert-Y. They're saved in your browser.

## How a contract works

1. **Pick a difficulty**, then start the contract. One random ghost is picked from the 9 types.
2. It has a **favorite area** (the gazebo, treehouse, bridge, siren clearing, tutorial,
   fallen log or north rocks). The HUD shows which area you're in. Its evidence shows up there.
3. Use your **gear** (keys 1–5) to find its **3 evidences**:

   | Evidence | How to find it |
   |---|---|
   | EMF LEVEL 5 | The EMF reader spikes to 5 where the ghost touched something (listen for knocks) |
   | SPIRIT BOX | Press **F** in its area to ask a question. A voice answers. |
   | UV HANDPRINTS | Glowing monke handprints, visible only under the UV light |
   | GHOST ORBS | Floating lights, visible only through the night-vision video camera |
   | FREEZING TEMPS | The thermometer reads below 0 °C (you might see your breath) |
   | LEADERBOARD GLITCH | A garbled name joins the leaderboard in the stump |
   | SIREN BROADCAST | The siren plays something on its own while its lamp blinks |

4. Open the **journal (J)**. Tick ✔ the evidence you found and ✖ what you've ruled out.
   The ghost list filters itself. Click a ghost to mark your guess.
5. Walk through the **mirror in the stump** to end the contract. The results screen
   tells you what it really was.

**It's on a clock.** The meter *"IT IS LEARNING YOUR NAME"* fills over time, faster at
low sanity and inside its area. At 34%, 67% and 90% it whispers your name. At 100% the
**final hunt** starts: it won't stop, it can get into the stump, and your only way out
is the mirror.

**Hunts and chases.** Sanity drains over time, faster in its area. Once sanity falls
below the ghost's threshold, it can **hunt**. The siren screams and the birds go quiet
(the Warning Bot sends an Emergency Alert instead). Then the sky turns red and the ghost
flickers toward you. Break line of sight and hide; the **stump is safe** during normal
hunts. Your gear is electronic, so holding it during a hunt helps the ghost find you.
Getting caught costs a life. **Bananas** restore sanity.

| Difficulty | Time until it knows your name | Lives | Notes |
|---|---|---|---|
| Amateur | ~13 min | 3 | Evidence you find is logged in the journal automatically |
| Intermediate | ~10 min | 3 | |
| Professional | ~7 min | 2 | Faster sanity drain, earlier hunts |

## Controls

| Input | Action |
|---|---|
| **Hold LMB / RMB** (or **Q / R**) | Grab with your left or right hand: the ground, a tree trunk, a wall, a rock |
| **Drag the mouse DOWN while holding** | On the ground, shove yourself forward. On a tree or wall, pull yourself up. |
| **Let go while moving** | Fling yourself, like in the real game |
| **WASD** | Knuckle-walk. Your hands plant on the ground as you go. |
| **SHIFT** | Sprint (uses stamina) |
| **Hold + release SPACE** | Crouch, then leap |
| **1 – 5** | Take out gear: EMF reader · spirit box · UV light · video camera · thermometer (press again to put it away) |
| **F** | Use the gear: ask the spirit box a question / switch the UV light on or off |
| **J** | Open the journal: tick evidence, rule out ghosts, mark your guess |
| **E** | Use the computer, or mute/unmute the siren |
| **M** / **ESC** | Mute / pause |

To climb, use alternating hands: grab with one, pull down, grab higher with the
other, then let go of the first.

## The Forest

These landmarks are laid out like the classic map:
- **The Stump**: where you spawn. Inside are the **computer** (set your name and a 0–9 RGB color code, like in GT), the **leaderboard** (a ghost can glitch its own name onto it: that's evidence), and a working **mirror** that shows your monke.
- The **ramp** from the stump roof down to the **gazebo**.
- The big **treehouse**, the **rope bridge**, and the far platform.
- The **siren** pole, the **tutorial** fence, the fallen log, and the north rocks.

## The Canyon

Pick **CANYON** on the menu (or open `index.html?map=canyon`). The map is modelled on the real Canyon,
which is based on Antelope Canyon:

- **Walls:** banded orange and red sandstone with flowing stripes.
- **Floor:** a lower slot maze of narrow corridors (wall-jump or climb out).
- **Upper level:** mesas reached by ramps.
- **Props:** clay huts with octagonal tables and salt lamps cut into the west wall, wooden mine scaffolding in the middle, a rope bridge, overhead ropes and blue ziplines on the rim, cacti, crates, barrels and gas lamps, and the tunnel at the back.
- **Sound:** the ambience swaps birds for gusting wind, a whistling draft, falling pebbles and a distant hawk.

Every ghost works here. Each one has a canyon haunt:

| Ghost | Canyon haunt |
|---|---|
| Banshee | the huts |
| PBBV | the bridge |
| Daisy | the arch |
| J3VU | the tunnel |
| Statue / RUN | the slot maze |
| Warning Bot | the siren |

## Sightings (the uncanny part)

Sightings follow the patterns from real ghost videos. **It looks like a normal player in its real
colour, but it moves wrong.**

**Every ghost**
- **Stillness:** arms hang dead at its sides. Its body never moves, but its head follows you, all the way around if you circle it. If you stare back, the head slowly tilts and the neck starts to stretch.
- **Name and lobby:** its name tag is scrambled. Walk up to it and you hear *"it left the lobby"*. Look away and it's simply gone.
- **Lag and glitches:** lag waves freeze your screen with a stuck-audio buzz. When it's near, the world goes quiet and your ears ring.
- **Generic sightings:**
  - a figure stands right behind you
  - it copies your arm movements
  - a T-pose
  - a head spin
  - it sinks into the ground and reloads
  - it walks with frame skips
  - it perches high up, watching

**Per-ghost sightings**
- **Daisy09:** walks its route singing in a computer voice, then points.
- **PBBV:**
  - walks to the siren and holds up a hand triangle, then paces the bridge back and forth *as if waiting*
  - mutters in a deep, raspy voice
  - answers the spirit box with **head nods**
  - its catch screen is the **red-eyed loading monke**, which can also flash up for a split second during sightings
- **J3VU:** closer every time you look away, then your monke's colour changes on its own.
- **Banshee:** stands with its back to you, then says your name and where you are.
- **Warning Bot:** stands at the siren with its arms bent at right angles.
- **Tiptoe:** fake-crashes your game, and when you "reconnect", it's standing there.
- **Statue:** creeps closer between your blinks.
- **J3VU / Statue (sometimes PBBV and RUN):** teleport around you in a triangle, faster each lap.
- **RUN:** a black shape that crosses at the edge of your vision. Getting caught shows a ban screen.
- **Echo:** stands in the mirror behind you.

During a leaderboard glitch, the ghost's name joins the lobby, leaves, and rejoins (with the join and
leave sounds). Its real name occasionally shows through the scramble.

The leaderboard and siren evidence now log themselves when you witness them. Be in the stump during
a leaderboard glitch, or within earshot of a self-triggered siren.

## The ghosts

| Ghost | Evidence | Folklore tells (manifestations and hunts) |
|---|---|---|
| **DAISY09** | Siren · EMF 5 · Orbs | Pink, long arms, shifts color. A computer voice sings "Daisy Bell" (public domain, 1892). Moves in jerky steps and **glitches closer** when you're far away. |
| **PBBV** | Leaderboard · Spirit box · Freezing | Salmon with red eyes, hands in a triangle. His leaderboard glitch **erases every other name**. In a hunt he's **slow while you look at him** and fast when you don't. |
| **J3VU** | Spirit box · Siren · UV | Neon green. "I am not PBBV." **Teleports** toward you in blinks. Plays the rabbit song slowed down. |
| **BANSHEE** | UV · Orbs · Freezing | A white monke **with no face**, often at the treehouse. **Look at her and she screams**, louder each time. Whispers your name behind you. |
| **WARNING BOT** | EMF 5 · Leaderboard · Siren | Orange "official bot". Hunts start with an **Emergency Alert broadcast**. It **always knows where you are**, but it's slow. |
| **TIPTOE** | UV · EMF 5 · Freezing | Too tall, arms too long. Its hunts are **almost silent**: you only hear a faint tune when it's close, and then it speeds up. |
| **STATUE** | Orbs · Leaderboard · UV | Grey as stone. **It can't move while you look at it.** Look away and it lurches closer with a grinding sound. |
| **ECHO** | Spirit box · Orbs · Freezing | Cyan. **Repeats your questions** through the spirit box and shows up **in the mirror** behind you. Its hunts copy other ghosts, but the music box gives it away. |
| **RUN** | EMF 5 · Spirit box · UV | A black monke with long arms. Slow when it can't see you, **terrifyingly fast** once it can. Break line of sight! |
| *LUCY* | (not a suspect) | The skeleton from the real game. **Stand in one spot too long** and she comes for you and lifts you into the sky, in any contract. |

Every ghost has a unique set of 3 evidences. Two evidences narrow it down to 1–2
ghosts, and three always give a single answer. Ghosts show up as **dark shadow figures**;
their real colors only flicker through. The 8 lore **tapes** are still hidden around
the map as an optional bonus. Using a ghost's name on the stump computer is a bad idea.

All music is synthesized in the browser. The tunes are original except "Daisy Bell".

## Files

| File | Contents |
|---|---|
| `index.html` | Page, HUD, and menus |
| `game.js` | Player, arm locomotion, hands, mirror, HUD, game loop |
| `world.js` | The Forest map (meshes and colliders) |
| `physics.js` | Signed-distance collision (boxes, ramps, trunks, the stump ring) |
| `monke.js` | Gorilla Tag-style monke models, hands, and pixel name tags |
| `ghosts.js` | Investigation director: favorite room, evidence, manifestations, hunts, per-ghost chase behavior |
| `ghostdata.js` | The evidence types, the 9 ghost types (3 evidences each) and the difficulty settings |
| `equipment.js` | The gear (EMF, spirit box, UV light, camera, thermometer), handprints and ghost orbs |
| `audio.js` | All sound: 3D audio, the computer-voice songs, TTS, ambience |
| `lore.js` | The 8 tapes |
| `three.module.js` | Three.js r170 (local copy, so the game works offline) |
| `index-city.html`, `index2d.html` | Earlier versions (night city in 3D, top-down 2D) |

The game lowers its own graphics quality (resolution first, then shadows) on slower machines.
