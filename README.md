# NOVA HIGH: Double Life

**By day, a student. By night, Meridian City’s last hope.**

A 3D open-world superhero game that runs entirely in the browser — walk, drive and
fly across Meridian City, attend class at Northgate High, and keep the one secret
that would end both lives. Built with Three.js and plain ES modules: no framework,
no build step for the game itself, no backend.

> **Status: playable.** The full game is in the repo: a streaming 3D city, a third-person
> hero controller with driving, the Northgate High timetable and pop quizzes, street crimes,
> the six-chapter story through The Hollow, saves, and the cinematic opening with performed
> voice acting. It deploys to GitHub Pages as a static site, and `npm run offline` bundles the
> whole thing into one self-contained HTML file that plays from a USB stick.

---

## Watch the opening

| File | What it is |
|---|---|
| [`web-openworld-game/media/cinematics/intro.mp4`](web-openworld-game/media/cinematics/intro.mp4) | **The intro movie.** 81 s, 1280×720, H.264/AAC. Eight shots from the skyline to the title card, narrated by Kai, scored with an original cue. |
| [`web-openworld-game/media/cinematics/news_bulletin.mp4`](web-openworld-game/media/cinematics/news_bulletin.mp4) | **Meridian News 9.** A 24.5 s in-world broadcast with Ada Obi, lower-third, LIVE bug and scrolling ticker. This is what plays on the TV in Apartment 4B. |

These are genuine encoded video files with recorded voice tracks, played as a
full-screen cutscene and as video textures on in-game screens — not faked in-engine.

### The cast

| Character | Voice |
|---|---|
| **Kai Cole / Nova** | Intro narration, mission barks |
| **Ada Obi** (school journalist, news anchor) | Broadcasts, hints |
| **The Hollow** | Taunts, boss fight |

Voices are recorded per line as MP3 and mixed with the synthesized score
(`tools/media/make_score.py`) inside FFmpeg. Everything is produced in-repo, so the
movies can be recut shot by shot.

---

## Play it

```bash
npm start         # http://localhost:8080 — plain static server, no build step
npm run dev       # same, with a tiny Node dev server
```

Or open the single-file build (works offline, no server at all):

```bash
npm run offline   # -> offline/NOVA-HIGH-offline.html (~940 KB, everything inlined)
```

### Controls

| Input | Action |
|---|---|
| `WASD` / arrows | Move |
| Mouse (click to lock) | Look / aim |
| `Shift` | Sprint |
| `Space` | Jump, then glide / double jump once unlocked |
| Left click | Punch (combo builds with rhythm) |
| Right click | Pulse Blast |
| `Q` | Groundbreaker slam |
| `E` | Interact — desk, bed, people, lift, fires, hostages |
| `R` | Change into / out of Nova (needs cover) |
| `F` | Enter or leave a car |
| `Tab` | Phone (status, school, powers, suits, story, map, settings) |
| `M` / `H` | Map / help |
| `F5` / `F9` | Save / load (`novahigh_save_v1` in `localStorage`) |
| `C` | Toggle first person |

Touch devices get an on-screen stick and action buttons.

---

## The code (tested)

| Module | Responsibility |
|---|---|
| `src/data.js` | All tuning: city, powers, skills, suits, enemies, crimes, timetable, quiz bank, cast, six story chapters |
| `src/util.js` | Math, deterministic RNG, time/currency formatting |
| `src/worldgen.js` | Seeded city: street grid, blocks, walkable rooftops, school/home interiors, alley cover, alert points, trees, lamps, parking |
| `src/state.js` | New-game state, serialisation, save migrations, backup-slot recovery, day rollover |
| `src/progression.js` | XP curve, levels, skill tree, reputation tiers, public trust, friendship perks, suit unlocks |
| `src/world.js` | Buildings, roads, interiors, colliders, street lamps, TV wall, rooftop helipad, collision + ground queries |
| `src/player.js` | Third-person controller: movement, dash, jump/glide, camera, attacks, health/energy, car hand-off |
| `src/character.js` | Procedural rigs for Kai, Nova, classmates, teachers, thugs, gunners, brutes, the Hollow |
| `src/enemies.js` | AI, ranged projectiles, boss phases, hit tests, damage to the player |
| `src/vehicles.js` | Traffic, parked cars, getaway cars, arcade driving with collision |
| `src/crimes.js` | Ten crime types: timers, hostages, fires, getaways, rewards, escalation |
| `src/school.js` | Timetable, bells, quizzes, grading, GPA, attendance, suspicion |
| `src/story.js` | Six chapters of event-driven objectives and rewards |
| `src/ui.js` | HUD, minimap, phone, dialogs, quizzes, cinema player, end screens, touch controls |
| `src/audio.js` | WebAudio score + SFX and the recorded voice cast |
| `src/fx.js` | Blast rings, sparks, beams, dust, fire and explosions |

Two gates keep it honest:

```bash
npm test          # 18 unit tests over the simulation core
npm run smoke     # boots the REAL game headlessly and plays it (see below)
npm run offline   # bundle + verify the single-file build
```

`npm run smoke` (`tools/smoke-game.mjs`) runs `game.js` in Node with a stubbed WebGL
renderer and a minimal DOM, then drives real frames with real key/mouse events: walking,
jumping, changing identity, the phone, a full pop quiz, punching a thug until it drops,
clearing the crime, stealing and driving a car, riding the tower lift to fight The Hollow,
sleeping to roll the day, saving/loading, and getting exposed. Any runtime error fails the
build — it catches things a syntax check never will.

---

## Design

**The double life is the game.** A clock runs at one in-game minute per second.
Northgate High has a real timetable — Advisory, Science, Literature, lunch,
Mathematics, Phys Ed — and sitting at your desk during a period earns attendance,
a pop quiz and grade points. Skipping class to stop a bank heist is always an
option, and always costs you.

**Suspicion** tracks how close the city is to working out who you are. Change in
front of civilians, use powers on campus, miss a bell: it climbs. Perfect classes,
quiet alley changes and a night at home bring it down. At 100 you are exposed.

**Powers** unlock with level: Skybound Leap, Afterimage Dash, Air Step, Pulse Blast,
Wind Rider, Groundbreaker, Overdrive. Skill points buy damage, vitality, stamina,
energy, agility, stealth, quick-change and shockwave.

**The city calls.** Street robberies, bank heists, tenement fires, getaway cars,
arms deals, hostage crises, drone swarms — each on a timer, each with a reputation
reward and a public-trust cost if you fail. Six story chapters run from *First Bell*
to a rooftop fight with **The Hollow** who is draining the Meridian grid.

**People matter.** Befriending Ada, Tobenna and Zainab unlocks permanent perks
(earlier alerts, faster blasts, more stamina), and those friendships are also the
people most likely to notice you keep disappearing.

---

## Layout

```
web-openworld-game/
  index.html, style.css, game.js   the game shell and entry point
  src/            simulation core + all game systems
  tests/          node:test suites
  vendor/         three.module.min.js (r170, MIT)
  media/
    cinematics/   intro.mp4, news_bulletin.mp4, source key art (JPEG)
    audio/        recorded voice lines (MP3)
  sw.js, manifest.webmanifest, icons/   installable, offline-first
tools/
  media/          score generator + cinematics builder (FFmpeg)
  dev-server.mjs  local static server
  smoke-game.mjs + smoke/  headless play-through (real game in Node)
  build-offline.mjs / verify-offline.mjs  single-file offline bundler
```

Three.js r170 is vendored in `web-openworld-game/vendor/` (MIT). The game runs
offline: no CDN, no account, no server calls, saves in `localStorage`
(`novahigh_save_v1`).

---

## Notes

* This branch replaces the previous MetroVenture 3D game in this repository; the old
  build, its docs and its launchers are removed (they remain in git history).
* FFmpeg is required only to rebuild the movies — the shipped MP4s are committed.
