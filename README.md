# NOVA HIGH: Double Life

**By day, a student. By night, Meridian City’s last hope.**

A 3D open-world superhero game that runs entirely in the browser — walk, drive and
fly across Meridian City, attend class at Northgate High, and keep the one secret
that would end both lives. Built with Three.js and plain ES modules: no framework,
no build step for the game itself, no backend.

> **Status: in active development.**
> This branch lands the two things that make the game feel like a *game* rather than
> a tech demo — a real cinematic opening and a performed voice cast — plus the
> simulation core underneath it (city generation, saves, progression, timetable).
> The 3D renderer, player controller, crimes and UI are being built on top of it.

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

## The simulation core (tested)

Pure modules, no DOM, unit-tested with `node --test`:

| Module | Responsibility |
|---|---|
| `src/data.js` | All tuning: city, powers, skills, suits, enemies, crimes, timetable, quiz bank, cast, six story chapters |
| `src/util.js` | Math, deterministic RNG, time/currency formatting |
| `src/worldgen.js` | Seeded city: 7×7 street grid, 36 blocks, walkable rooftops, school/home interiors, alley cover spots, alert points, park trees, lamps, parking bays |
| `src/state.js` | New-game state, serialisation, save migrations, backup-slot recovery, day rollover |
| `src/progression.js` | XP curve, levels, skill tree, reputation tiers, public trust, friendship perks, suit unlocks |

`npm test` runs 18 tests covering the above.

```bash
npm test          # simulation core
npm run media     # rebuild the intro + news broadcast (needs python3 + ffmpeg)
```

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
  media/
    cinematics/   intro.mp4, news_bulletin.mp4, source key art (JPEG)
    audio/        recorded voice lines (MP3)
  src/            simulation core (data, util, worldgen, state, progression)
  tests/          node:test suites
tools/
  media/          score generator + cinematics builder (FFmpeg)
  dev-server.mjs  local static server
  build-offline.mjs / verify-offline.mjs  single-file offline bundler (retargeted for NOVA HIGH)
```

Three.js r170 is vendored in `web-openworld-game/vendor/` (MIT). The game runs
offline: no CDN, no account, no server calls, saves in `localStorage`
(`novahigh_save_v1`).

---

## Notes

* This branch replaces the previous MetroVenture 3D game in this repository; the old
  build, its docs and its launchers are removed (they remain in git history).
* FFmpeg is required only to rebuild the movies — the shipped MP4s are committed.
