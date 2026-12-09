# The city plan (working notes)

Target: the office room becomes a small city that is open, enterable and interactive.
Live: https://ai-copies.vercel.app  (Git-linked, push master:main, ~90s to deploy)

## Where the map is now (build 2026-12-10x)

| place | bounds (world px) | what is in it |
|---|---|---|
| office | 0..2420 x 0..1100 | five staff, desks, pantry, cafe, meeting room, manager, reception, security, bathroom |
| plaza (west of office) | -300..-40 x 300..920 | fountain, benches, lamps, trees |
| yard (behind office) | 880..1560 x -470..-20 | service door, bins, smoking corner, bikes, planters |
| street (south of office) | -1500..4460 x 1330..1546 | crossing at the front door, cars, parking bays |
| university | 2700..4180 x 240..1000 | lobby, lecture hall (16 seats), classroom, teacher + 2 students |
| park | 2700..4180 x -300..200 | paths, pond, 9 trees, 4 benches, fountain |
| hospital | 2700..4000 x -900..-420 | waiting room (10 chairs), treatment room, nurse + doctor |
| police station | -1400..-500 x -200..600 | desk, cell with bars, notice board, officer |
| laundry | -1000..-560 x 720..1100 | three machines, counter, basket, bench, folding table, owner |
| viaduct + train | x 2456..2512, full height | elevated metro line crossing the street on a bridge, four carriages on a 40s loop |

World extent: EXT = { x: -1500, y: -980, w: 5960, h: 2974 }. Player bounds B in room-client.js.
Live counts at 2026-12-10x: 162 seats, 99 wall segments, 11 animated live items.

## How the systems are wired

- **Walls**: pixel.js builds `AW` (h/v arrays) and publishes `window.ART_WALLS`. room-client builds `WALLS`
  lazily in `wallsAll()` and adds `PROP_WALLS` for furniture outside. New buildings push their segments into
  the same `UNI` object so art and collision stay one truth.
- **Seats**: the art registers a seat every time `chair()` draws one, into `window.ART_SEATS`; room-client
  merges them into `FURN` once. Occupancy is checked by distance to other players (`seatTaken`).
- **Containers**: `FURN` entries with `kind:'drawer'` open a panel (`openContainer`); contents live in
  localStorage per browser. Bag button counts what you carry.
- **Quests**: `QUESTS` in room-client, offered through the action button when near the giver, completed by
  arriving at the target. State in localStorage.
- **Things that move**: pixel.js pushes every animated rect into `LIVE` while it draws (screens via
  `tv()`/`laptop()`, the pond, the washing drums, the vending machines) and publishes `ART_LIVE`, `ART_EXT`,
  `ART_PX`. room-client puts a transparent canvas over the plan canvas and repaints only those rects each
  frame. To make something new move, push a `{k, x, y, w, h}` there and handle its `k` in `liveTick`.
- **The car**: one car parked on the road at (930,1364). Action button reads «اسوق» / «انزل». While driving
  the player sprite is hidden and the car element follows `pos` at 2.3x speed. Other players do not see the
  car yet: that needs a column on `room_players` (id, name, job, x, y, text, text_at, seen) or a fraction
  trick on y, so it was left out rather than half-done.
- **Model lines**: server-side only, `/api/room/ai-line`, GEMINI_API_KEY from the Vercel env, 1 call per 8s
  globally, 6 per visitor, 400/day, 2.5s ceiling, breaker after 3 failures, `AI_LINES=off` kill switch.
  Two characters (guard, cafe server) use it; scripted lines always show first.

## Rules that keep production alive

1. Push small. After every push, load the production URL and LOOK at the screen at phone size. A matching
   build tag is not evidence.
2. Art that uses a helper must be drawn after that helper is defined, and after the outer frame. Two crashes
   tonight came from exactly that (`F` before init, `chair()` before its definition).
3. Last known good build: see the newest entry in the report trail; roll back with `git revert` or by
   resetting the Vercel deployment.

## What Amr asked for at 00:28 (fold into the build, not a separate job)

- The bag looks like a bag, not a word; the panel shows items as icons. DONE (tiles + icons).
- Bag button sits in the same stack as the other round buttons. DONE.
- Everything reads professional and designed, not a prototype.
- Real sprite and icon art from the internet rather than everything hand-drawn, ONLY under CC0 or
  free-for-commercial licences, never ripped from a game, with source and licence recorded per asset
  (ASSETS.md). Kenney packs are already downloaded: roguelike-indoors.png (furniture, plants) is unused.
- More furniture everywhere (first pass done), many more roads (not started).
- Nothing static that should be working: screens, machines, water move now; coffee machine, traffic light,
  the metro itself could follow.

## Picking sprites out of a Kenney pack

`python3 tools/kenney-crops.py public/assets/kenney/roguelike-indoors.png` numbers every tile in the
sheet in reading order and writes a labelled contact sheet to /tmp/comps.png. From the first pass on
roguelike-indoors.png: single chairs around 26-30 and 89-91, tables 0-11, lamps 17-18 and 43-44,
shelves 66-69, plants 112-114, counters and beds from 15 up. Coordinates are 1:1 with the sheet, so
drawImage(sheet, x, y, w, h, ...) uses them directly.

## Two kinds of building (Amr, 00:43)

Walk-in interiors stay as they are. Closed buildings are new: you stand outside, an enter button appears,
and a full interior screen opens over the map where you talk, take and use things, then exit back to the
city. Build it as ONE shared interior screen driven by a room description (rooms, people, things, exit) so
each closed building is data, not a new screen. Do one closed building properly, verify the interior screen
and the exit returning to the city with a screenshot, then add the second.

Where it should live: `INTERIORS` data in room-client.js, an overlay `.rint` styled like the existing
panels, opened by a new `kind:'enter'` in the action button when the player stands at a closed door.
Needs one closed building in pixel.js with a door the player can reach.

## The city must be complete (Amr, 00:43)

"nothing random at all in a whole city": everything has a beginning and an end.
- Train: DONE as a route with three named stations, boarding and alighting. Still missing: fare, next-stop
  announcements, a platform on both sides, a carriage interior.
- Airport: a real building, a real entrance, something happening inside.
- Driving as a system: the street network should connect the places so driving takes you somewhere, not one
  car on one road.
- Kenney CC0 furniture swap: one room at a time, look at the result each time, keep the hand-drawn
  fallback until the swap is confirmed on screen.

## Next, in order

1. Swap furniture art to the Kenney indoor tiles where they beat the hand-drawn rectangles, one room at a
   time, keeping the palette; record it in ASSETS.md.
2. More roads: a second street with kerbs, crossings and parked cars, then connect the districts to it.
3. A vendor who sells food and cigarettes (needs a small money or trade loop).
4. Deeper quests: fetch an item from a container, deliver to a person, talk to two people in order.
5. Characters: more than one routine each, role swapping between two people, acquaintance that builds.
6. Cars for other players to see (needs the store change above); an ambulance that answers a call.
7. Art and animation pass: seated facing, walk cycles, doors opening.
