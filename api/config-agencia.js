'use strict';
// GET /versan-config.js (arquivo api/config-agencia.js) (reescrito para cá no vercel.json) — na Vercel não há senha no navegador:
// a Agência usa o repasse do servidor (/api/versan/proxy). No S3 o arquivo real continua valendo.
module.exports = function (req, res) {
  res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = 200;
  res.end("window.VERSAN_PROXY = '/api/versan/proxy';\n");
};
