/* npc.js - the characters themselves: routines, needs, who knows whom, relationships that build over
 * time, and reactions when the player walks up, bumps them, blocks them or talks to them.
 *
 * Owner: the character layer. This file and npc.css are its to change.
 *
 * The city (public/room-client.js) calls only this, and the call sites are frozen:
 *   NPC.make({ id, name, job, x, y })   -> the actor element for a character the layer owns
 *   NPC.tick(dt)                        -> advance routines, needs and reactions, called every frame
 *   NPC.talkTo(npcId)                   -> the player pressed «اتكلم» on him. Return true if the layer
 *                                          answered (it then owns the line), false to let the city speak
 *   NPC.react(npcId, event)             -> 'bump', 'block', 'approach', 'greet': what just happened
 *   NPC.relationship(aId, bId)          -> { known, warmth, lastSeen } between two characters
 *   NPC.snapshot() / NPC.restore(s)     -> who knows whom, and how far, across a reload
 *
 * Until the layer lands, every hook answers false/empty and the city's own behaviour runs unchanged.
 */
(function () {
  const impl = { make: null, tick: null, talkTo: null, react: null, relationship: null, snapshot: null, restore: null };
  window.NPC = {
    version: 1,
    use(i) { for (const k of Object.keys(impl)) if (i && typeof i[k] === 'function') impl[k] = i[k]; },
    make(o) { return impl.make ? impl.make(o) : null; },
    tick(dt) { return impl.tick ? impl.tick(dt) : null; },
    talkTo(id) { return impl.talkTo ? !!impl.talkTo(id) : false; },
    react(id, event) { return impl.react ? impl.react(id, event) : null; },
    relationship(a, b) { return impl.relationship ? impl.relationship(a, b) : { known: false, warmth: 0, lastSeen: null }; },
    snapshot() { return impl.snapshot ? impl.snapshot() : null; },
    restore(s) { return impl.restore ? impl.restore(s) : null; },
  };
})();
