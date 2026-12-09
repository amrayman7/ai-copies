# Multiplayer office on the detailed v0.5 world

Base: this app (public/world.js walking graph, public/pixel.js + /assets/chars.png sprites,
public/app.js actors/camera). Do NOT rebuild the world in a grid prototype style.

## What stays from the prototype (/downloads/office-multi/server.js)
- moderation: 60-char cap, block links/domains/@handles, block 6+ digit runs, small abuse list
- join by name + job, no login, no personal data, text auto-clears after 20s, idle players drop after 25s

## What changes here
1. server: room endpoints (join / move / say / state) behind a store module.
   Memory store for local dev; production needs a realtime backend (see below).
2. client: remote players drawn with the existing sprite walker (sprPos/walkerSVG), name pill +
   speech bubble above the head, position lerp, tap-to-move for the local player.
3. NPCs: the existing ambient staff walk the NODES/EDGES graph already in world.js. Add:
   proximity greeting (turn toward player, one line from a per-job list, cooldown),
   tap to talk, Egyptian Arabic lines, scripted only, no model call.
4. remove the AI-copies UI: copy panel, keys, tasks, model calls (server providers/, db.js copies table).

## Realtime backend decision (open with Main)
Vercel serverless cannot push, so clients must poll or use a hosted realtime service.
Upstash free = 500k commands/month. Polling every 2s for 5 players is ~6.5M/month, so polling
does not fit. Realtime websockets needed: Supabase Realtime free (200 concurrent) or
Firebase RTDB Spark free (100 concurrent). Both free, no card. Supabase also allows the
moderation to run server-side in a Postgres trigger instead of trusting the client.

## Layout fixes requested
- name pill and bubble each get their own vertical space, no overlap between characters
- floor fills the phone screen (camera fit + zoom for tall viewports)

## Integration points found in the existing code (read before editing)
- public/app.js
  - makeActor(c) / moveActor(c) / actorLayer: create and walk a figure along NODES/EDGES; reuse
    for remote players by giving each remote a pseudo-copy {id, slot, location} and driving its
    position from the room state instead of the walking graph.
  - walkerSVG(look(id), ch) + sprPos(ch, dir, f): the sprite art; dir from movement delta.
  - initStaff() / staffEls / staffAt(el, x, y): the existing ambient staff — this is where the
    virtual characters' greeting behaviour goes (proximity check in the same loop that moves them).
  - camFollow(x, y) / goFit(): camera; for the phone layout use a fit that covers the viewport height.
  - applyPose(el, pose) + POSEART: furniture poses, reusable for NPCs at the cooler, printer, pantry.
- public/world.js: WORLD 1600x1160, PLACES, NODES/EDGES walking graph, SLOTS, LABELS, SPOTS by room.
- server.js: single http handler exported for serverless (module.exports = handler). Room routes
  go next to the other /api/* routes; room.js is already written and tested.
- Deploy: ai-copies is Git-linked, so pushing to main deploys. No dashboard step, no Vercel code.

## Done on branch multiplayer (state as of 4d87cfb)
- room.js + /api/room/{join,move,say,state,ping} on the app server, moderation server-side.
- public/room-client.js: join gate (name + job), remote players via the existing sprite walker,
  speech bubbles, joystick + tap-to-walk, pinch zoom (0.45*fit .. 2.4), people panel with
  camera jump + highlight, stacked name labels (--loff from id hash), header cleaned
  (no copies controls, no duplicate title, live "N متصل").
- world.js: هالة and سامي now walk routes; every staff member greets a nearby player and
  answers a tap with an in-character line.

## Next: furniture interaction (his 9:05 ask), four objects done properly
- Objects: cooler (drink), printer (print a sheet), a desk (sit / stand), cupboard (open / close).
  Positions come from world.js PLACES + NODES; reuse POSEART/applyPose poses drink, print, sit, read.
- Server: extend room state with per-player {pose, prop, at} so the pose and carried item are
  broadcast; add POST /api/room/act {id, object} with the same validation style.
- Client: find nearest interactive object within ~90 units, show one contextual button above the
  joystick, send the act, and apply the pose locally plus for everyone in the next poll.
- Keep it to these four; do not scatter the whole floor with half-working props.

## Still queued
1. Remove the copy panel, per-copy keys and the settings route for real (UI still has the panel code).
2. Supabase: sign up via GitHub on config-h (dashboard errored on config-c), password straight to the
   vault, one table + Postgres trigger repeating the moderation, then swap room.js's memory store.
3. Push to main (Git-linked, no Vercel code needed), verify with two real browsers, send the link.

## Landscape work in progress (9:08pm ask)
Done: full-screen wrap (100dvh, no page margins), thin header in landscape, page title folded away,
joystick bottom-left and الناس bottom-right with safe-area insets, rotate prompt in portrait with
"أكمل بالطول", fullscreen requested on first pointerdown, app's own map buttons hidden.
Still wrong in the landscape screenshot at 640x360: a dark band above the map (the app's own header
wrapper keeps a fixed height/padding), the header text is not visible, and the camera frames the
players at the very bottom edge. Fix by measuring .top and .wrap computed heights at runtime and
setting the map height to the leftover, then re-framing the camera with goFit() after the first
layout in landscape.
