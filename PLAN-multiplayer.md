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
