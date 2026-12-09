// Vercel serverless entry: hands every request to the same handler the server uses.
const handler = require('../server');
module.exports = (req, res) => handler(req, res);
