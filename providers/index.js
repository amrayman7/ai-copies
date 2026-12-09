// Provider registry. To add a provider: create providers/<name>.js exporting
// { id, label, models: [{id,label}], async chat({apiKey, model, system, messages}) -> string }
// then list it here.
const gemini = require('./gemini');
const demo = require('./demo');
const all = { [gemini.id]: gemini };
module.exports = {
  all,
  demo,
  get(id) { return all[id] || null; },
  list() { return Object.values(all).map(p => ({ id: p.id, label: p.label, models: p.models })); },
};
