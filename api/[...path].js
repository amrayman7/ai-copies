// Vercel catch-all for /api/*: the same handler the local server uses, with the real path intact.
const handler = require('../server');
module.exports = (req, res) => handler(req, res);
