# نسخي (ai-copies) v0.5: pixel office
Run: `cd /downloads/ai-copies && node server.js` then open http://127.0.0.1:3000 (Node >= 22.13, no npm install).
First run creates data/ with the SQLite DB, owner-password.txt (owner password), seed-keys.txt (access keys of 3 seed copies).
Env: PORT, HOST, DATA_DIR, OWNER_PASSWORD, GEMINI_BASE_URL (test mock). Test: `node test/smoke.js`.
Scene = public/pixel.js draws the whole world once onto a small canvas (floors, walls, furniture, light and clutter; 1 art pixel = 6 world px) (1 art pixel = 6 world px, `makePlan`); desks and walking figures are SVG in public/app.js (deskSVG, walkerSVG) on the same 6px grid; movement graph, room spots and the ordinary staff = public/world.js (NODES, SPOTS, PLACES, STAFF); poses (sit, drink, fill, read, print, eat, wash, badge, mop) = POSES/POSEART in public/app.js; animation = public/style.css; panel = openPanel(). Third-party art and licences: ASSETS.md.
Add a provider: providers/<name>.js (see providers/gemini.js), register in providers/index.js.
Keys encrypted AES-GCM with data/secret.key, never returned by the API. No HTTPS yet: add before hosting.
