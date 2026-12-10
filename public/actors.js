/* actors.js - the character rig: whole-body poses and animation.
 *
 * Owner: the animation builder. This file and actors.css are its to change; the city does not live here.
 *
 * The city (public/room-client.js) calls four things and nothing else:
 *   Actors.make({ id, name, job })  -> the actor element
 *   Actors.pose(el, name, opts)     -> set a whole-body pose (see Actors.POSES)
 *   Actors.tick(now)                -> advance frames, called every frame
 *   Actors.carry(el, itemId|null)   -> what is in his hands
 *
 * Until the rig lands, room-client hands its current implementation over once with Actors.use({...}),
 * so the four calls already work and nothing on screen changes. When the rig is real, Actors.use stops
 * being called and these functions answer directly.
 */
(function () {
  const impl = { make: null, pose: null, tick: null, carry: null };
  const noop = (what) => { try { console.warn('[Actors] ' + what + ' has no implementation yet'); } catch (e) {} };

  window.Actors = {
    version: 1,

    // the handover hook. room-client calls this once at boot with what it has today.
    use(i) {
      for (const k of Object.keys(impl)) if (i && typeof i[k] === 'function') impl[k] = i[k];
    },

    make(o) { return impl.make ? impl.make(o) : null; },

    pose(el, name, opts) {
      if (!el) return null;
      if (impl.pose) return impl.pose(el, name, opts);
      noop('pose(' + name + ')');
      return null;
    },

    tick(now) { return impl.tick ? impl.tick(now) : null; },

    carry(el, itemId) {
      if (impl.carry) return impl.carry(el, itemId);
      if (el) el.dataset.carry = itemId || '';
      return null;
    },

    // the vocabulary the rest of the game may ask for. A rig has to cover all of these; a pose it does
    // not know must fall back to 'stand' rather than freeze the body.
    POSES: [
      'stand', 'walk', 'run', 'turn', 'sit', 'getup', 'reach', 'carry', 'put',
      'eat', 'drink', 'phone', 'type', 'cook', 'stir', 'chop', 'kick',
      'sleep', 'wake', 'open', 'knock',
    ],
  };
})();
