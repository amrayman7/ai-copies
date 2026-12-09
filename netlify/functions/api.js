// Netlify function entry: the same Node handler the server uses, wrapped for Lambda-style events.
const serverless = require('serverless-http');
const handler = require('../../server');

const wrapped = serverless(handler);

exports.handler = async (event, context) => {
  const m = String(event.path || '').match(/^\/\.netlify\/functions\/api(\/.*)?$/);
  if (m) event.path = '/api' + (m[1] || '');
  return wrapped(event, context);
};
