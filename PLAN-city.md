# The city plan (working notes)

Target: the office room becomes a small city that is open, enterable and interactive.
Live: https://ai-copies.vercel.app  (Git-linked, push master:main, ~90s to deploy)

## Where the map is now (build 2026-12-10k)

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
| laundry | -1000..-560 x 720..1100 | three machines, counter, basket, owner |

World extent: EXT = { x: -1500, y: -980, w: 5960, h: 2974 }. Player bounds B in room-client.js.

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

## Next, in order

1. Drivable cars (enter/exit, drive with the joystick, camera follows, no wall clipping, other players see it).
2. Elevated train line across the map with a moving train.
3. A vendor who sells food and cigarettes (needs a small money or trade loop).
4. Deeper quests: fetch an item from a container, deliver to a person, talk to two people in order.
5. Characters: more than one routine each, role swapping between two people, acquaintance that builds
   (remember how often you talked to each person).
6. Art and animation pass: seated facing, walk cycles, doors opening, richer furniture.
