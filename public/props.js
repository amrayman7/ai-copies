/* props.js - the object layer: one drawn sprite per item, instances in the world, containers with
 * contents, picking up, carrying, putting down, dropping, rolling, and saving where things are.
 *
 * Owner: the animation and props builder. This file and props.css are its to change.
 *
 * The city (public/room-client.js) calls only this, and it is frozen:
 *   Props.catalog()                        -> { itemId: { name, sprite, ... } }
 *   Props.spawn(itemId, x, y, opts)        -> instance id, a thing that exists in the world
 *   Props.take(id)                         -> the instance is now in the player's hands
 *   Props.put(id, surfaceId)               -> it sits on that surface from now on
 *   Props.drop(id, x, y)                   -> it lands there and stays there
 *   Props.contents(containerId)            -> what is inside that container right now
 *   Props.tick(dt)                         -> gravity, rolling, settling; called every frame
 *   Props.snapshot() / Props.restore(s)    -> the world state that has to survive a reload
 *
 * For anything that collides, ask the map for the collision world instead of copying it:
 *   window.WorldAPI.solids()  -> boxes as [x, y, w, h]
 *   window.WorldAPI.at(x, y)  -> true when a body standing at that point is inside something
 *
 * Until the object layer lands, room-client hands its current container code over once with
 * Props.use({...}): contents() and take() already answer with real data, and the rest is stubbed so a
 * caller can be written against the shape before the behaviour exists.
 */
(function () {
  const impl = { contents: null, take: null, put: null, drop: null, spawn: null, tick: null, snapshot: null, restore: null };
  const noop = (what) => { try { console.warn('[Props] ' + what + ' has no implementation yet'); } catch (e) {} return null; };

  window.Props = {
    version: 1,

    // the handover hook, called once by room-client at boot.
    use(i) {
      for (const k of Object.keys(impl)) if (i && typeof i[k] === 'function') impl[k] = i[k];
    },

    catalog() { return (window.PROPS_CATALOG = window.PROPS_CATALOG || {}); },

    spawn(itemId, x, y, opts) { return impl.spawn ? impl.spawn(itemId, x, y, opts) : noop('spawn'); },

    take(id) { return impl.take ? impl.take(id) : noop('take'); },

    put(id, surfaceId) { return impl.put ? impl.put(id, surfaceId) : noop('put'); },

    drop(id, x, y) { return impl.drop ? impl.drop(id, x, y) : noop('drop'); },

    contents(containerId) { return impl.contents ? (impl.contents(containerId) || []).slice() : []; },

    tick(dt) { return impl.tick ? impl.tick(dt) : null; },

    snapshot() { return impl.snapshot ? impl.snapshot() : null; },

    restore(state) { return impl.restore ? impl.restore(state) : null; },
  };
})();
