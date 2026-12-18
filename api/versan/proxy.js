'use strict';
/*
 * POST /api/versan/proxy — repassa ao VerSan as mesmas chamadas que o modo direto (versan-direto.js)
 * faz do navegador, mas com o login do integrador guardado no servidor (variáveis da Vercel).
 *   { metodo, params } -> a resposta do VerSan, sem mudança.
 * Assim a Agência funciona igual nos dois lugares: S3 (modo direto) e Vercel (modo repasse).
 * Só os métodos da lista abaixo passam; a autenticação da aplicação nunca é exposta.
 */
const V = require('../_lib/versan');
const H = require('../_lib/http');

const LIBERADOS = new Set([
  'getAutenticacaoPessoa', 'getFaturaEmDebito', 'getFaturaPaga', 'getHistoricoConsumo',
  'getCodigoBarras', 'getCodigoPixEstatico', 'getSegundaVia', 'getSegundaViaOfuscada',
  'getVerificaEmailExistente', 'setEmailPessoa',
  'getRepasseAgencia', 'getDeclaracaoQuitacaoAnualAgencia', 'getServicos', 'setServico',
  // 18/12/2026 · ocorrência na rua, sem CDC
  'getServicosOcorrenciaAgencia', 'getRuasOcorrenciaAgencia', 'setOcorrenciaAgencia', 'getAvisosRuaAgencia'
]);

module.exports = async function (req, res) {
  if (!H.guard(req, res)) return;
  try {
    const body = await H.readBody(req);
    const metodo = String(body.metodo || '');
    if (!LIBERADOS.has(metodo)) return H.send(res, 400, { mensagem: 'Método não liberado para a Agência.' });
    const params = body.params && typeof body.params === 'object' && !Array.isArray(body.params) ? body.params : {};
    delete params.dataSource;
    const max = metodo === 'getAutenticacaoPessoa' ? 30 : metodo === 'setServico' || metodo === 'setEmailPessoa' || metodo === 'setOcorrenciaAgencia' ? 20 : 400;
    if (!H.rateLimit('proxy:' + metodo + ':' + H.clientIp(req), max, 10 * 60 * 1000)) {
      return H.send(res, 429, { mensagem: 'Muitas consultas seguidas. Aguarde alguns minutos.' });
    }
    return H.send(res, 200, { ok: true, dados: await V.call(metodo, params) });
  } catch (e) {
    return H.fail(res, e);
  }
};
