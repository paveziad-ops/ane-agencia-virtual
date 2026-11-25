'use strict';
/*
 * 22/11/2026 · Itens do Módulo web e do Totem (Gestão · Americana): certidão de débitos (228 e 235), autenticação de documentos (229),
 * lista de tópicos (230 e 236), serviços do dia (233) e pedido de serviço (227). Tudo vem do VerSan pelo repasse (Cadastro): a certidão é registrada no VerSan
 * com um código de autenticação; os tópicos são cadastrados em Cadastro › Tópicos da Agência.
 * Usa o painel e as utilidades do bridge-edital.js (mesmo visual).
 */
(function () {
  const API = '/api/versan/servicos-edital';
  const e = v => (typeof esc === 'function' ? esc(v) : String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
  const ico = (nome, cls) => (typeof icon === 'function' ? icon(nome, cls || '') : '');
  const brl = v => (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dataBr = s => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' ' + m[4] : '') : String(s || ''); };
  const logado = () => typeof state !== 'undefined' && !!state.logged;
  const totem = () => document.body.classList.contains('modo-totem');
  const st = { tela: null };

  async function apiEdital(acao, dados) {
    const r = await fetch(API, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ acao }, dados || {})) });
    let d; try { d = await r.json(); } catch { d = { mensagem: 'Resposta inválida.' }; }
    if (!r.ok) throw new Error((d && d.mensagem) || 'O VerSan não respondeu agora.');
    return d;
  }
  async function apiCliente(acao, dados) {
    if (typeof window.realApi === 'function') return window.realApi(acao, dados || {});
    const r = await fetch('/api/versan/cliente', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ acao }, dados || {})) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.mensagem || 'O VerSan não concluiu a operação.');
    return d;
  }
  function painel(kicker, titulo, corpo) {
    let n0 = document.getElementById('ed-painel');
    if (!n0) { n0 = document.createElement('div'); n0.id = 'ed-painel'; document.body.appendChild(n0); }
    n0.innerHTML = '<div class="ed-painel" role="dialog" aria-modal="true" aria-label="' + e(titulo) + '">' +
      '<div class="ed-topo"><div class="container ed-topo-in"><div><div class="kicker">' + e(kicker) + '</div><h2>' + e(titulo) + '</h2></div>' +
      '<div class="ed-topo-acoes"><button type="button" class="btn light" onclick="editalFechar()">' + ico('x', 'sm') + ' Fechar</button></div></div></div>' +
      '<div class="container ed-corpo">' + corpo + '</div></div>';
    document.body.classList.add('ed-aberto');
  }
  const carregando = t => '<div class="ed-carregando"><span class="ed-roda"></span>' + e(t || 'Consultando o VerSan...') + '</div>';
  const falha = t => '<div class="ed-erro" role="alert">' + e(t) + '</div>';

  /* ------------------------------ certidão de débitos (228 e 235) ------------------------------ */

  function nomeAgencia() { return (typeof AGENCIA_NOME !== 'undefined' && AGENCIA_NOME) ? AGENCIA_NOME + ' · Agência Virtual' : (document.title || 'Agência Virtual'); }
  const cd = { busy: false, erro: '', d: null, cdc: '' };
  function documentoCertidao(d) {
    const cor = d.tipo === 'POSITIVA' ? 'atencao' : 'ok';
    return '<section class="ed-bloco ed-doc" id="ed-certidao-doc">' +
      '<div class="ed-sub">' + e(nomeAgencia()) + '</div>' +
      '<h3>Certidão de débitos <span class="ed-sit ' + cor + '">' + e(d.tipo) + '</span></h3>' +
      '<div class="ed-linha"><span>Matrícula (CDC)</span><b>' + e(d.cdc) + '</b></div>' +
      '<div class="ed-linha"><span>Titular</span><b>' + e(d.titular) + '</b></div>' +
      '<div class="ed-linha"><span>Endereço</span><b>' + e(d.endereco) + (d.cidade ? ' · ' + e(d.cidade) : '') + '</b></div>' +
      (d.tipo === 'POSITIVA' ? '<div class="ed-linha"><span>Contas vencidas</span><b>' + e(d.vencidas) + ' · ' + brl(d.valorVencido) + '</b></div>' : '') +
      '<p style="margin:16px 0;font-size:15px;line-height:1.5">' + e(d.texto) + '</p>' +
      '<div class="ed-linha"><span>Emitida em</span><b>' + e(dataBr(d.emissao)) + '</b></div>' +
      '<div class="ed-linha"><span>Válida até</span><b>' + e(dataBr(d.validade)) + '</b></div>' +
      '<div class="ed-linha"><span>Código de autenticação</span><b style="font-size:18px;letter-spacing:.08em">' + e(d.codigoAutenticacao) + '</b></div>' +
      '<p class="ed-nota">Confira a autenticidade em "Autenticar documento", na Agência Virtual, digitando o código acima.</p></section>';
  }
  function telaCertidao() {
    const doImovel = logado() && !totem();
    let html = '<p class="ed-intro">A certidão mostra se a matrícula tem contas vencidas. Ela é registrada no VerSan com um código de autenticação e vale 30 dias.</p>';
    if (!cd.d) {
      html += '<section class="ed-bloco">' + (doImovel
        ? '<p>Imóvel selecionado: <b>CDC ' + e(String((typeof state !== 'undefined' && state.current) || '')) + '</b></p>'
        : '<div class="field"><label for="ed-cd-cdc">Matrícula (CDC)</label><input id="ed-cd-cdc" class="input ed-grande" inputmode="numeric" maxlength="12" value="' + e(cd.cdc) + '" placeholder="Número da matrícula, como está na conta"></div>') +
        '<div style="margin-top:18px">' + (cd.busy ? carregando('Emitindo a certidão...') : '<button type="button" class="btn primary full" onclick="editalCertidaoEmitir()">Emitir certidão</button>') + '</div>' +
        (cd.erro ? falha(cd.erro) : '') + '</section>';
    } else {
      html += documentoCertidao(cd.d) + '<div class="ed-acoes"><button type="button" class="btn primary" onclick="editalImprimir()">' + ico('download', 'sm') + ' Imprimir ou salvar em PDF</button>' +
        '<button type="button" class="btn outline" onclick="editalCertidaoNova()">Emitir outra</button></div>';
    }
    painel('DOCUMENTOS', 'Certidão de débitos', html);
  }
  window.editalCertidao = function () { st.tela = 'certidao'; cd.d = null; cd.erro = ''; telaCertidao(); };
  /* 25/11/2026 · item 224: a declaração "até hoje" (emitida em Documentos) abre aqui para ver e imprimir */
  window.editalCertidaoMostrar = function (d) { st.tela = 'certidao'; cd.d = d; cd.erro = ''; telaCertidao(); };
  window.editalCertidaoNova = function () { cd.d = null; cd.erro = ''; telaCertidao(); };
  window.editalCertidaoEmitir = async function () {
    if (cd.busy) return;
    const doImovel = logado() && !totem();
    if (!doImovel) {
      const i = document.getElementById('ed-cd-cdc'); cd.cdc = String(i ? i.value : cd.cdc).replace(/\D/g, '');
      if (!cd.cdc) { cd.erro = 'Digite a matrícula (CDC).'; telaCertidao(); return; }
    }
    cd.busy = true; cd.erro = ''; telaCertidao();
    try { cd.d = doImovel ? await apiCliente('certidao') : await apiEdital('certidao', { cdc: cd.cdc, totem: totem() }); }
    catch (err) { cd.erro = err.message || 'Não foi possível emitir a certidão.'; }
    finally { cd.busy = false; if (st.tela === 'certidao') telaCertidao(); }
  };

  /* ------------------------------ autenticação de documentos (229) ------------------------------ */

  const au = { busy: false, erro: '', d: null, codigo: '' };
  function telaAutenticar() {
    let html = '<p class="ed-intro">Digite o código de autenticação impresso no documento (certidão de débitos) para conferir se ele foi emitido pela ' + e(nomeAgencia()) + ' e se ainda vale.</p>' +
      '<section class="ed-bloco"><div class="field"><label for="ed-au-cod">Código de autenticação</label><input id="ed-au-cod" class="input ed-grande" maxlength="14" value="' + e(au.codigo) + '" placeholder="ABCD-EFGH-2345" style="text-transform:uppercase;letter-spacing:.08em"></div>' +
      '<div style="margin-top:18px">' + (au.busy ? carregando('Conferindo...') : '<button type="button" class="btn primary full" onclick="editalAutenticarConferir()">Conferir documento</button>') + '</div>' +
      (au.erro ? falha(au.erro) : '');
    if (au.d) {
      const d = au.d;
      if (d.situacao === 'NAO_ENCONTRADO') html += '<div class="ed-erro" role="alert">Nenhum documento com o código ' + e(d.codigoAutenticacao) + '. Confira se digitou certo.</div>';
      else html += '<div class="ed-ok"><b>' + (d.valido ? 'Documento autêntico e válido.' : 'Documento autêntico, mas vencido em ' + e(dataBr(d.validade)) + '.') + '</b>' +
        '<div class="ed-linha"><span>Documento</span><b>' + e(d.documento) + ' · ' + e(d.tipo) + '</b></div>' +
        '<div class="ed-linha"><span>Matrícula (CDC)</span><b>' + e(d.cdc) + '</b></div>' +
        '<div class="ed-linha"><span>Emitido em</span><b>' + e(dataBr(d.emissao)) + '</b></div>' +
        '<div class="ed-linha"><span>Válido até</span><b>' + e(dataBr(d.validade)) + '</b></div>' +
        '<p class="ed-nota">' + e(d.texto) + '</p></div>';
    }
    html += '</section>';
    painel('DOCUMENTOS', 'Autenticar documento', html);
  }
  window.editalAutenticar = function () { st.tela = 'autenticar'; au.d = null; au.erro = ''; telaAutenticar(); };
  window.editalAutenticarConferir = async function () {
    if (au.busy) return;
    const i = document.getElementById('ed-au-cod'); au.codigo = String(i ? i.value : au.codigo).toUpperCase();
    if (au.codigo.replace(/[^A-Z0-9]/g, '').length !== 12) { au.erro = 'O código tem 12 letras e números (ex.: ABCD-EFGH-2345).'; au.d = null; telaAutenticar(); return; }
    au.busy = true; au.erro = ''; au.d = null; telaAutenticar();
    try { au.d = await apiEdital('autenticar', { codigo: au.codigo }); }
    catch (err) { au.erro = err.message || 'Não foi possível conferir.'; }
    finally { au.busy = false; if (st.tela === 'autenticar') telaAutenticar(); }
  };

  /* ------------------------------ tópicos (230 e 236) ------------------------------ */

  const tp = { busy: false, erro: '', lista: null, aberto: null, busca: '' };
  function telaTopicos() {
    let html = '<p class="ed-intro">Dúvidas frequentes. Toque em uma pergunta para ver a resposta.</p>';
    if (tp.busy) html += carregando('Carregando os tópicos...');
    else if (tp.erro) html += falha(tp.erro);
    else if (tp.lista && !tp.lista.length) html += '<div class="ed-vazio">Nenhum tópico cadastrado ainda.</div>';
    else if (tp.lista) {
      const grupos = {}; tp.lista.forEach(t => { const g = t.grupo || 'Outros assuntos'; (grupos[g] = grupos[g] || []).push(t); });
      Object.keys(grupos).forEach(g => {
        html += '<section class="ed-bloco"><h3>' + e(g) + '</h3>' + grupos[g].map(t =>
          '<div class="ed-topico"><button type="button" class="ed-topico-p" aria-expanded="' + (tp.aberto === t.id) + '" onclick="editalTopico(' + Number(t.id) + ')">' + e(t.titulo) + '<span>' + (tp.aberto === t.id ? '−' : '+') + '</span></button>' +
          (tp.aberto === t.id ? '<div class="ed-topico-r">' + e(t.texto).replace(/\n/g, '<br>') + '</div>' : '') + '</div>').join('') + '</section>';
      });
    }
    painel('AJUDA', 'Tópicos e dúvidas frequentes', html);
  }
  window.editalTopicos = async function () {
    st.tela = 'topicos'; tp.aberto = null;
    if (!tp.lista) { tp.busy = true; tp.erro = ''; telaTopicos();
      try { const d = await apiEdital('topicos'); tp.lista = d.topicos || []; } catch (err) { tp.erro = 'Não foi possível carregar os tópicos agora. ' + (err.message || ''); }
      tp.busy = false; }
    if (st.tela === 'topicos') telaTopicos();
  };
  window.editalTopico = function (id) { tp.aberto = tp.aberto === id ? null : id; telaTopicos(); };

  /* ------------------------------ serviços do dia (233) ------------------------------ */

  const sd = { busy: false, erro: '', d: null };
  function linhaOs(o) {
    return '<tr><td>' + e(o.os) + '/' + e(o.item) + '</td><td>' + e(o.servico) + '</td><td>' + e(o.andamento) + (o.inicio ? ' (desde ' + e(o.inicio) + ')' : '') + '</td><td>' + e(dataBr(o.programacao || o.abertura)) + '</td></tr>';
  }
  function telaServicosDia() {
    let html = '<p class="ed-intro">Serviços pedidos para o seu imóvel que serão feitos hoje e os que ainda estão em aberto.</p>';
    if (sd.busy) html += carregando();
    else if (sd.erro) html += falha(sd.erro);
    else if (sd.d) {
      const cab = '<div class="ed-tabela-wrap"><table class="ed-tabela"><thead><tr><th>Protocolo</th><th>Serviço</th><th>Andamento</th><th>Data</th></tr></thead><tbody>';
      html += '<section class="ed-bloco"><h3>Hoje</h3>' + (sd.d.hoje.length ? cab + sd.d.hoje.map(linhaOs).join('') + '</tbody></table></div>' : '<div class="ed-vazio">Nenhum serviço programado para hoje neste imóvel.</div>') + '</section>';
      html += '<section class="ed-bloco"><h3>Em aberto</h3>' + (sd.d.abertos.length ? cab + sd.d.abertos.map(linhaOs).join('') + '</tbody></table></div>' : '<div class="ed-vazio">Nenhum outro serviço em aberto.</div>') + '</section>';
    }
    painel('SERVIÇOS', 'Serviços do dia', html);
  }
  window.editalServicosDia = async function () {
    if (!logado()) { if (typeof startLogin === 'function') startLogin(); return; }
    st.tela = 'servicosDia'; sd.busy = true; sd.erro = ''; sd.d = null; telaServicosDia();
    try { sd.d = await apiCliente('servicosDia'); } catch (err) { sd.erro = err.message || 'Não foi possível consultar os serviços.'; }
    sd.busy = false; if (st.tela === 'servicosDia') telaServicosDia();
  };

  /* ------------------------------ pedido de serviço (227) ------------------------------ */
  // Só os serviços liberados no VerSan para a Agência (Produto › Configuração do serviço › Agência Virtual). Abre a OS com origem
  // "Agência Virtual" e devolve o protocolo; o andamento aparece em Serviços do dia.

  const ps = { busy: false, erro: '', lista: null, sel: '', obs: '', tel: '', ok: null, filtro: null, titulo: '' };
  // 25/11/2026 · item 227: os cartões de Solicitar serviços abrem o pedido real, só com os serviços daquele assunto
  const visiveis = () => (ps.lista || []).filter(x => !ps.filtro || ps.filtro.test(x.servico));
  function telaPedido() {
    let html = '<p class="ed-intro">Escolha o serviço e descreva o pedido. Ele entra direto no VerSan, para o imóvel selecionado (CDC <b>' + e(String((typeof state !== 'undefined' && state.current) || '')) + '</b>), e você recebe o número do protocolo.</p>';
    if (ps.ok) {
      html += '<div class="ed-ok"><b>Pedido registrado. Protocolo nº ' + e(ps.ok) + '.</b><br><span class="mini">Acompanhe em Serviços do dia.</span>' +
        '<div class="ed-acoes"><button type="button" class="btn primary" onclick="editalServicosDia()">Ver serviços do dia</button><button type="button" class="btn outline" onclick="editalPedidoNovo()">Fazer outro pedido</button></div></div>';
    } else if (!ps.lista) html += carregando('Buscando os serviços...');
    else if (!visiveis().length) html += '<div class="ed-vazio">' + (ps.filtro ? 'Este pedido ainda não pode ser feito pela Agência Virtual.' : 'Nenhum serviço liberado para pedido pela Agência Virtual.') +
      ' Procure o atendimento: <b>0800 400 1030</b> ou a loja.</div>';
    else {
      html += '<section class="ed-bloco ed-compacto"><div class="field"><label for="ed-ps-srv">Serviço</label><select id="ed-ps-srv" class="select"><option value="">Escolha…</option>' +
        visiveis().map(x => '<option value="' + Number(x.id) + '"' + (String(x.id) === String(ps.sel) ? ' selected' : '') + '>' + e(x.servico) + (x.valor > 0 ? ' · ' + brl(x.valor) : '') + '</option>').join('') + '</select></div>' +
        '<div class="field" style="margin-top:14px"><label for="ed-ps-obs">Descreva o pedido</label><textarea id="ed-ps-obs" class="input" rows="3" maxlength="500" placeholder="Ex.: vazamento no cavalete desde ontem">' + e(ps.obs) + '</textarea></div>' +
        '<div class="field" style="margin-top:14px"><label for="ed-ps-tel">Telefone para contato (opcional)</label><input id="ed-ps-tel" class="input" inputmode="tel" maxlength="20" value="' + e(ps.tel) + '"></div>' +
        '<p class="ed-nota">Serviços com valor são cobrados na conta, conforme a tabela do VerSan.</p>' +
        '<div style="margin-top:18px">' + (ps.busy ? carregando('Registrando o pedido...') : '<button type="button" class="btn primary" onclick="editalPedidoEnviar()">Enviar pedido</button>') + '</div>' +
        (ps.erro ? falha(ps.erro) : '') + '</section>';
    }
    if (ps.erro && !ps.lista) html += falha(ps.erro);
    painel('SERVIÇOS', ps.titulo || 'Pedir um serviço', html);
  }
  window.editalPedido = async function (filtro, titulo) {
    if (!logado()) { if (typeof startLogin === 'function') startLogin(); return; }
    st.tela = 'pedido'; ps.ok = null; ps.erro = ''; ps.filtro = filtro instanceof RegExp ? filtro : null; ps.titulo = titulo || ''; ps.sel = ''; telaPedido();
    if (!ps.lista) { try { const d = await apiCliente('servicosDisponiveis'); ps.lista = d.servicos || []; } catch (err) { ps.erro = err.message || 'Não foi possível buscar os serviços.'; } }
    const v = visiveis(); if (v.length === 1) ps.sel = String(v[0].id);
    if (st.tela === 'pedido') telaPedido();
  };
  // Cartões da página Solicitar serviços: os de campo viram pedido real; os que pedem documento ou cobrança orientam o atendimento.
  const CARTOES = {
    'Vazamento': [/vazamento/i, 'Vazamento'],
    'Falta de água': [/falta de [áa]gua|sem [áa]gua|abastecimento/i, 'Falta de água'],
    'Religação': [/religa/i, 'Religação']
  };
  const BALCAO = ['Nova ligação', 'Troca de titularidade', 'Encerramento contratual', 'Negociação de débitos'];
  // "Outros serviços" no grupo de abastecimento: abre a lista completa liberada no VerSan
  try {
    if (typeof services !== 'undefined' && Array.isArray(services)) {
      const g = services.find(x => x && /Abastecimento/i.test(x.group || ''));
      if (g && Array.isArray(g.items) && !g.items.some(i => i[0] === 'Outros serviços')) g.items.push(['Outros serviços', 'Verificação de consumo, esgoto, hidrômetro…', 'wrench']);
    }
  } catch (err) { /* catálogo fixo indisponível */ }
  if (typeof serviceOpen === 'function') {
    const velhoServico = serviceOpen;
    serviceOpen = function (nome) {
      if (CARTOES[nome]) { window.editalPedido(CARTOES[nome][0], CARTOES[nome][1]); return; }
      if (nome === 'Outros serviços') { window.editalPedido(null, 'Pedir um serviço'); return; }
      if (BALCAO.indexOf(nome) >= 0 && typeof showModal === 'function') {
        showModal(nome, '<p>Este pedido precisa de documentos ou tem cobrança, por isso é feito no atendimento.</p><p>Ligue <b>0800 400 1030</b> ou procure a loja de atendimento.</p>');
        const k = document.querySelector('#dialog-slot .kicker'); if (k) k.textContent = 'ATENDIMENTO';
        return;
      }
      return velhoServico.apply(this, arguments);
    };
  }
  window.editalPedidoNovo = function () { ps.ok = null; ps.sel = ''; ps.obs = ''; ps.erro = ''; telaPedido(); };
  window.editalPedidoEnviar = async function () {
    if (ps.busy) return;
    const g = id => document.getElementById(id);
    ps.sel = g('ed-ps-srv') ? g('ed-ps-srv').value : ps.sel; ps.obs = g('ed-ps-obs') ? g('ed-ps-obs').value.trim() : ps.obs; ps.tel = g('ed-ps-tel') ? g('ed-ps-tel').value.trim() : ps.tel;
    if (!ps.sel) { ps.erro = 'Escolha o serviço.'; telaPedido(); return; }
    if (ps.obs.length < 5) { ps.erro = 'Descreva o pedido em poucas palavras.'; telaPedido(); return; }
    ps.busy = true; ps.erro = ''; telaPedido();
    try { const d = await apiCliente('solicitarServico', { idProduto: Number(ps.sel), observacao: ps.obs, telefone: ps.tel }); ps.ok = d.protocolo; ps.obs = ''; }
    catch (err) { ps.erro = err.message || 'Não foi possível registrar o pedido.'; }
    finally { ps.busy = false; if (st.tela === 'pedido') telaPedido(); }
  };

  /* ------------------------------ entradas nas telas e no totem ------------------------------ */

  function bloco(logadoAgora) {
    const itens = [
      ['editalCertidao()', 'file', 'Certidão de débitos', logadoAgora ? 'Do imóvel selecionado, com código' : 'Pela matrícula (CDC), com código'],
      ['editalAutenticar()', 'check', 'Autenticar documento', 'Confira um documento pelo código'],
      ['editalTopicos()', 'info', 'Dúvidas frequentes', 'Tópicos de ajuda']
    ];
    if (logadoAgora) itens.push(['editalServicosDia()', 'clock', 'Serviços do dia', 'O que será feito hoje no imóvel']);
    return '<section class="ed-servicos container"><div class="kicker">DOCUMENTOS E AJUDA</div><div class="ed-tiles">' +
      itens.map(([acao, ic, t, s]) => '<button type="button" class="tile" onclick="' + acao + '"><span class="iconbox">' + ico(ic, 'lg') + '</span><strong>' + e(t) + '</strong><small>' + e(s) + '</small></button>').join('') + '</div></section>';
  }
  function antesDoRodape(html, b) { const i = html.lastIndexOf('<footer'); return i < 0 ? html + b : html.slice(0, i) + b + html.slice(i); }
  if (typeof publicHome === 'function') { const v = publicHome; publicHome = function () { return antesDoRodape(v(), bloco(false)); }; }
  if (typeof servicesPage === 'function') { const v = servicesPage; servicesPage = function () { return antesDoRodape(v(), bloco(true)); }; }
  if (typeof dashboardPage === 'function') { const v = dashboardPage; dashboardPage = function () { return antesDoRodape(v(), bloco(true)); }; }
  if (typeof documentsPage === 'function') { const v = documentsPage; documentsPage = function () { return antesDoRodape(v(), bloco(true)); }; }

  // Totem: certidão (235) e tópicos (236) já estão na grade do totem (bridge-edital.js, 25/11/2026).

  try { if (typeof render === 'function' && typeof route === 'function' && ['inicio', 'painel', 'servicos', 'documentos'].includes(route())) render(); } catch (err) { /* segue */ }
})();
