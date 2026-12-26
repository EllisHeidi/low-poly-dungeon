# Low Poly Dungeon

A short first-person horror game for the browser. You built the locks of a prison under the kingdom, and you knew what was behind them. Now they are open. Something blind hunts by sound, and something small bites and calls it. Old handwritten pages tell what happened, and what you did. There are two endings.

## Play it on your computer
The game needs a small local web server, because browsers block code files opened by double-click.

1. Open this folder in VS Code and install the free "Live Server" extension.
2. Right-click `index.html` and choose **Open with Live Server**.

There is nothing to build or install.

## How the code is organised
| File | What it does |
| --- | --- |
| `js/config.js` | All the numbers that change how the game feels. Start here |
| `js/main.js` | The home screen, menus, and the loop that runs every frame |
| `js/loading.js` | The loading screen: the bar and the tips |
| `js/cinema.js` | The scenes you watch: dying, both endings, and the player that runs them |
| `js/intro.js`, `js/guard.js`, `js/outside.js` | The film before the first game, Warden Harrow, and the hillside at the end |
| `js/filmkit.js` | Camera, fades and light for all the scenes |
| `js/install.js`, `sw.js`, `manifest.json` | Installing it on a phone, and playing without internet |
| `api/relay.mjs` | Runs on Vercel: tells the game which relay server to use. Its login is in the Vercel settings |
| `js/lib/`, `fonts/` | three.js, PeerJS and the typefaces, kept with the game |
| `js/state.js` | Shared data: the player, the monster, the game |
| `js/map.js` | The dungeon as a grid of squares, and finding a way through it |
| `js/look.js`, `js/shine.js` | The three graphics settings: real-looking surfaces, fire and glow, or the plain low-poly look |
| `js/world.js` | Renderer, lights, the torch in your hand, low-poly building tools |
| `js/dungeon.js` | Walls, arches, floors and scenery |
| `js/objects.js` | Chests, cabinets, the gate, notes, and where they go each game |
| `js/player.js` | Walking, running, sneaking, holding your breath |
| `js/actions.js` | Lockpicking, hiding, throwing stones, opening things |
| `js/monster.js` | What the monster hears, sees and decides |
| `js/beast.js` | The monster's body and how it moves |
| `js/crawler.js` | The Crawler in the catacombs: it bites, and its scream calls the Listener |
| `js/puppet.js`, `js/stitched.js`, `js/cyclops.js`, `js/eyes.js` | Loads the creature models in `models/` and moves their bones: walking, crawling, leaping |
| `js/captives.js` | The creatures in cells and cages |
| `js/blood.js` | Blood on the floor |
| `js/doors.js` | Doors, locked doors and barred shortcuts |
| `js/water.js` | The deep water in the flooded tunnels |
| `js/dread.js` | Decides when to be quiet and when to frighten you: noises, footsteps behind you, silence |
| `js/haunt.js` | The dungeon turns on you: doors, lamps, falling things, shadows, marks on the walls |
| `js/scares.js` | The big scare when you take the key |
| `js/coop.js`, `js/team.js`, `js/friend.js`, `js/clock.js` | Playing with a friend: joining with a code, what the two games tell each other, voice chat, and how your friend looks |
| `js/mic.js` | The optional real microphone |
| `js/sound.js` | Plays sounds from the right place in 3D, with a different echo in every room |
| `js/hud.js`, `js/input.js`, `js/view.js` | On-screen information, controls, and the camera |

## How the main ideas work
- **Two players.** One player gets a code and the other types it in. The free public PeerJS service introduces the two browsers, and then they talk directly. The first player's game moves the monsters and tells the other game where they are. The voice chat gets quieter with the walking distance between you, and its loudness is also a noise the monsters can hear.
- **Hearing.** Each noise has a distance. The game measures the walking distance from the noise to the monster along the corridors, so walls matter. If it is within reach, the monster goes to look.
- **The monster's brain** is a state machine: roam, check a noise, listen, approach a cabinet, sniff, chase.
- **Finding a way.** A breadth-first search gives every square its distance to the target. The monster walks to lower numbers and cuts corners where it can walk in a straight line.
- **The microphone** is off until the player turns it on. It learns how loud your room and your voice are while you talk. The game only measures how loud it is, inside the browser. Nothing is recorded, stored or sent. Browsers only allow it on `https` pages and on `localhost`.
- **Speed.** Scenery is joined into a few large meshes, and six shared lights move to the lamps nearest the player.

See [CREDITS.md](CREDITS.md) for sounds, licences and how AI was used.
