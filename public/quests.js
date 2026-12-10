/* quests.js - quests that come out of a situation rather than a list: an offer from a character who has
 * a reason, stages that check the act and not the arrival, and chains that carry state between stages.
 *
 * Owner: the quest layer. This file and quests.css are its to change.
 *
 * The city (public/room-client.js) calls only this, and the call sites are frozen:
 *   Quests.offer(npcId)          -> a character has something to ask. Return true if the layer offered
 *                                   something (it then owns the card and the line), false to let the
 *                                   city's own chain run.
 *   Quests.accept(id)            -> the player took it
 *   Quests.progress(id, event)   -> an act happened: { act: 'hand-in', item: 'عيش' } and so on. Return
 *                                   true if the layer consumed the event, false to let the city finish it
 *   Quests.state(id)             -> 'offered' | 'active' | 'done' | 'failed' | null
 *   Quests.snapshot() / restore(s)
 *
 * And the city hands the layer the bag itself, because a quest that asks for a bottle has to take it
 * out of the player's hand, not just look at it:
 *   Quests.city({ bag(), setBag(inv), say(npcId, text, ms), bubbleMe(text, ms) })
 *
 * Until the layer lands every hook answers false/empty, so the chain that exists today is untouched.
 */
(function () {
  const impl = { offer: null, accept: null, progress: null, state: null, snapshot: null, restore: null, city: null };
  let CITY = null;
  window.Quests = {
    version: 1,
    use(i) { for (const k of Object.keys(impl)) if (i && typeof i[k] === 'function') impl[k] = i[k]; },
    offer(npcId) { return impl.offer ? !!impl.offer(npcId) : false; },
    accept(id) { return impl.accept ? impl.accept(id) : false; },
    progress(id, event) { return impl.progress ? !!impl.progress(id, event) : false; },
    state(id) { return impl.state ? impl.state(id) : null; },
    snapshot() { return impl.snapshot ? impl.snapshot() : null; },
    restore(s) { return impl.restore ? impl.restore(s) : null; },
    city(api) { CITY = api; if (impl.city) impl.city(api); },
    get bag() { return CITY && CITY.bag ? CITY.bag() : {}; },
    setBag(inv) { return CITY && CITY.setBag ? CITY.setBag(inv) : false; },
    say(id, text, ms) { return CITY && CITY.say ? CITY.say(id, text, ms) : false; },
    bubbleMe(text, ms) { return CITY && CITY.bubbleMe ? CITY.bubbleMe(text, ms) : false; },
  };
})();
