'use strict';
/*
 * 22/11/2026 · Itens do Módulo web e do Totem (qualidade da água, simulação de consumo,
 * declaração anual e simulação de parcelamento) e o modo totem.
 *
 * Regra combinada: tudo vem do VerSan. A qualidade da água e a declaração saem prontas do VerSan.
 * As simulações usam os mesmos dados que as telas do VerSan usam (decretos, faixas, encargos, juros,
 * leis) e fazem a mesma conta que essas telas fazem, sem gravar nada.
 */
(function () {
  const API = '/api/versan/servicos-edital';
  const st = { tela: null, totem: false, ocioso: null };

  /* ------------------------------ utilidades ------------------------------ */

  const e = v => (typeof esc === 'function' ? esc(v) : String(v == null ? '' : v));
  const n = v => { const x = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const round = (v, d) => Math.round(v * Math.pow(10, d)) / Math.pow(10, d); // mesma regra do VerSan (geralService.round)
  const sim = v => v === true || v === 1 || String(v).trim().toLowerCase() === 'true' || String(v).trim() === '1';
  const brl = v => (Math.floor(Math.abs(+v || 0) * 100 + 1e-9) / 100 * ((+v || 0) < 0 ? -1 : 1)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const m3 = v => (Math.floor(Math.abs(+v || 0) * 100 + 1e-9) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const titulo = s => String(s || '').trim().toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, x => x.toLowerCase());
  const refTexto = r => { const s = String(r || ''); return s.length === 6 ? s.slice(4) + '/' + s.slice(0, 4) : s; };
  const ico = (nome, cls) => (typeof icon === 'function' ? icon(nome, cls || '') : '');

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

  /* ------------------------------ painel de tela cheia ------------------------------ */

  function painel(kicker, tituloTela, corpo, acoes) {
    let n0 = document.getElementById('ed-painel');
    if (!n0) { n0 = document.createElement('div'); n0.id = 'ed-painel'; document.body.appendChild(n0); }
    n0.innerHTML = '<div class="ed-painel" role="dialog" aria-modal="true" aria-label="' + e(tituloTela) + '">' +
      '<div class="ed-topo"><div class="container ed-topo-in"><div><div class="kicker">' + e(kicker) + '</div><h2>' + e(tituloTela) + '</h2></div>' +
      '<div class="ed-topo-acoes">' + (acoes || '') + '<button type="button" class="btn light" onclick="editalFechar()">' + ico('x', 'sm') + ' Fechar</button></div></div></div>' +
      '<div class="container ed-corpo">' + corpo + '</div></div>';
    document.body.classList.add('ed-aberto');
    const c = n0.querySelector('.ed-painel'); if (c) c.scrollTop = 0;
  }
  function fechar() {
    st.tela = null;
    const n0 = document.getElementById('ed-painel'); if (n0) n0.remove();
    document.body.classList.remove('ed-aberto');
    if (st.totem) totemInicio();
  }
  const carregando = t => '<div class="ed-carregando"><span class="ed-roda"></span>' + e(t || 'Consultando o VerSan...') + '</div>';
  const falha = t => '<div class="ed-erro" role="alert">' + e(t) + '</div>';

  window.editalFechar = fechar;
  window.editalImprimir = function () { window.print(); };

  /* ------------------------------ qualidade da água (232 e 237) ------------------------------ */

  async function qualidade() {
    st.tela = 'qualidade';
    painel('QUALIDADE DA ÁGUA', 'Relatório da qualidade da água', carregando());
    let d;
    try { d = await apiEdital('qualidade'); } catch (err) {
      if (st.tela === 'qualidade') painel('QUALIDADE DA ÁGUA', 'Relatório da qualidade da água', falha('Não foi possível consultar a qualidade da água agora. ' + err.message));
      return;
    }
    if (st.tela !== 'qualidade') return;
    const params = {}; (d.parametros || []).forEach(p => { params[String(p.id)] = p; });
    const unidade = (d.unidade && d.unidade[0] && d.unidade[0].nome) || '';
    const lei = d.lei && d.lei[0];
    const meses = [...new Set((d.mensal || []).map(m => String(m.referencia)))].sort().reverse();
    const fontes = [...new Set((d.mensal || []).map(m => m.fonte))];
    let html = '<p class="ed-intro">Resultados das análises da água distribuída' + (unidade ? ' em <b>' + e(titulo(unidade)) + '</b>' : '') +
      ', mês a mês, conforme a ' + e(lei && lei.descricao ? lei.descricao : 'Portaria GM/MS nº 888/2021') + '. Para cada parâmetro: quantas análises eram exigidas, quantas foram feitas e quantas ficaram dentro do padrão.</p>';
    if (!meses.length) html += '<div class="ed-vazio">Ainda não há análises publicadas para os últimos 12 meses.</div>';
    for (const ref of meses) {
      html += '<section class="ed-bloco"><h3>' + e(refTexto(ref)) + '</h3>';
      for (const f of fontes) {
        const linhas = (d.mensal || []).filter(m => String(m.referencia) === ref && m.fonte === f);
        if (!linhas.length) continue;
        html += '<div class="ed-sub">' + e(titulo(f)) + '</div><div class="ed-tabela-wrap"><table class="ed-tabela"><thead><tr><th>Parâmetro</th><th>Padrão</th><th>Exigidas</th><th>Feitas</th><th>Dentro do padrão</th><th>Situação</th></tr></thead><tbody>';
        for (const l of linhas) {
          const p = params[String(l.idParametro)] || {};
          const exig = n(l.exigidas), feitas = n(l.realizadas), conf = n(l.conformes);
          const padrao = p.tipo === 'A' ? 'Ausência' : [p.minimo != null && p.minimo !== '' ? 'mín. ' + String(p.minimo).replace('.', ',') : '', p.maximo != null && p.maximo !== '' ? 'máx. ' + String(p.maximo).replace('.', ',') : ''].filter(Boolean).join(' · ') + (p.unidade ? ' ' + p.unidade : '');
          const ok = feitas > 0 && conf >= feitas && feitas >= exig;
          html += '<tr><td>' + e(p.nome || ('Parâmetro ' + l.idParametro)) + '</td><td>' + e(padrao || '—') + '</td><td>' + exig + '</td><td>' + feitas + '</td><td>' + conf + '</td><td><span class="ed-sit ' + (ok ? 'ok' : 'atencao') + '">' + (ok ? 'Atende' : 'Em verificação') + '</span></td></tr>';
        }
        html += '</tbody></table></div>';
      }
      html += '</section>';
    }
    html += '<p class="ed-nota">Informação ao consumidor sobre a qualidade da água (Decreto nº 5.440/2005). Dúvidas: fale com o atendimento.</p>';
    painel('QUALIDADE DA ÁGUA', 'Relatório da qualidade da água', html, '<button type="button" class="btn outline" onclick="editalImprimir()">Imprimir</button>');
  }

  /* ------------------------------ simulação de consumo (226) ------------------------------ */
  // Mesma conta da tela Faturamento › Simulação de conta do VerSan (simulacao-conta + cálculo de faturamento).

  const sc = { carregado: false, erro: '', unidade: null, decreto: null, categorias: [], produtos: [], tarifas: [], marcado: {}, consumo: 10, resultado: null };

  function decretoVigente(decretos) {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const data = (d, re) => {
      const k = Object.keys(d || {}).find(x => re.test(x)); if (!k || !d[k]) return null;
      const s = String(d[k]); const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
      const dt = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(s.length === 10 ? s + 'T00:00:00' : s);
      return isNaN(dt.getTime()) ? null : dt;
    };
    const aprovados = decretos.filter(d => +d.idUsuarioAprovacao > 0);
    const naVigencia = aprovados.find(d => { const ini = data(d, /vigencia.*(inic|inicio)|data.*inic/i); const fim = data(d, /vigencia.*(fin|fim)|data.*(fin|fim)/i); return ini && ini <= hoje && (!fim || fim >= hoje); });
    return naVigencia || aprovados[0] || decretos[0];
  }
  const tipoProduto = nome => { const s = semAcento(nome); return /esgoto/.test(s) ? 'esgoto' : (/agua/.test(s) ? 'agua' : 'outro'); };
  const ordemProduto = p => (p.tipo === 'agua' ? 0 : p.tipo === 'esgoto' ? 1 : 2);

  function montarEstrutura(arvore, volumeMinimo) {
    const tipoFaixa = (sc.decreto && sc.decreto.idTarifaTipoFaixa) || (sc.unidade && sc.unidade.idTarifaTipoFaixa) || null;
    const produtos = {}; sc.tarifas = []; sc.categorias = [];
    for (const nc of arvore) {
      const dc = (nc && nc.data) || {};
      const cat = { id: +dc.id, nome: titulo(dc.categoria || ('Categoria ' + dc.id)), volumeMinimo: volumeMinimo[+dc.id] || 0, economias: 0, produtos: [] };
      for (const np of (nc.children || [])) {
        const dp = (np && np.data) || {};
        const nome = titulo(dp.produto || ('Produto ' + dp.id));
        const prod = produtos[+dp.id] || (produtos[+dp.id] = { id: +dp.id, nome, tipo: tipoProduto(nome) });
        let tem = false;
        for (const nf of (np.children || [])) {
          const f = nf && nf.data; if (!f) continue;
          const r = f.rubrica || {};
          sc.tarifas.push({
            id: +f.id || 0, idCategoria: +f.idCategoria || cat.id, idProduto: +f.idProduto || prod.id,
            rubrica: { id: +(r.id || f.idRubrica) || 0, tipoRubrica: r.tipoRubrica || 'D' },
            faixaInferior: Number(f.faixaInferior), faixaSuperior: Number(f.faixaSuperior),
            valorAliquota: Number(f.valorAliquota), valorDeducao: Number(f.valorDeducao) || 0,
            tarifaFixa: sim(f.tarifaFixa), idTarifaTipoFaixa: tipoFaixa
          });
          tem = true;
        }
        if (tem) cat.produtos.push(prod);
      }
      if (cat.produtos.length) sc.categorias.push(cat);
    }
    sc.produtos = Object.keys(produtos).map(k => produtos[+k]).filter(p => sc.categorias.some(c => c.produtos.indexOf(p) >= 0)).sort((a, b) => ordemProduto(a) - ordemProduto(b));
    sc.marcado = {}; sc.produtos.forEach(p => { sc.marcado[p.id] = true; });
    if (sc.categorias.length) { const res = sc.categorias.find(c => /RESID/i.test(c.nome)) || sc.categorias[0]; res.economias = 1; }
  }

  // cálculo de faturamento (regra do VerSan): faixa pelo consumo por economia arredondado para cima
  function volumeNaFaixa(v, inf, sup, tipo) { if (tipo == 2 || inf === 0) return v >= inf && v <= sup; return v > inf && v <= sup; }
  function lancamentosProduto(idCategoria, idProduto, volume, economias, tarifaMinima) {
    const out = [], q = Number(economias), vol = Number(volume);
    if (isFinite(q) && q > 0 && isFinite(vol)) {
      const base = Math.ceil(vol / q);
      const faixa = sc.tarifas.find(t => t.idCategoria == idCategoria && t.idProduto == idProduto && !t.tarifaFixa && volumeNaFaixa(base, Number(t.faixaInferior), Number(t.faixaSuperior), t.idTarifaTipoFaixa));
      if (faixa) out.push({ rubrica: faixa.rubrica.id, fixa: false, valor: round((((vol / q) * Number(faixa.valorAliquota)) - Number(faixa.valorDeducao)) * q, 2) });
    }
    if (tarifaMinima && isFinite(q) && q > 0) {
      const fixas = sc.tarifas.filter(t => t.idCategoria == idCategoria && t.idProduto == idProduto && t.tarifaFixa && Number(t.valorAliquota) > 0);
      if (fixas.length) { const fx = fixas.reduce((a, b) => (Number(b.id) > Number(a.id) ? b : a)); out.push({ rubrica: fx.rubrica.id, fixa: true, valor: round(Number(fx.valorAliquota) * q, 2) }); }
    }
    return out;
  }
  function recalcular() {
    const cats = sc.categorias.filter(c => c.economias > 0);
    const prods = sc.produtos.filter(p => sc.marcado[p.id]);
    if (!cats.length || !prods.length || !sc.tarifas.length) { sc.resultado = null; return; }
    const totalEco = cats.reduce((s, c) => s + c.economias, 0);
    const minimo = cats.reduce((s, c) => s + c.volumeMinimo * c.economias, 0);
    const peloMinimo = minimo > 0 && minimo >= sc.consumo;
    const cobrado = peloMinimo ? minimo : sc.consumo;
    const tarifaMinima = sim(sc.unidade && sc.unidade.utilizaTarifaMinimaPorEconomia);
    const porProduto = {}; const linhas = [];
    for (const c of cats) {
      const vol = Number(((cobrado / totalEco) * c.economias).toFixed(3));
      for (const p of c.produtos) {
        if (!sc.marcado[p.id]) continue;
        const valor = round(lancamentosProduto(c.id, p.id, vol, c.economias, tarifaMinima).reduce((s, l) => s + (+l.valor || 0), 0), 2);
        porProduto[p.id] = (porProduto[p.id] || 0) + valor;
        linhas.push({ categoria: c.nome, economias: c.economias, produto: p.nome, volume: vol, valor });
      }
    }
    const total = round(linhas.reduce((s, l) => s + l.valor, 0), 2);
    sc.resultado = { total, peloMinimo, minimo, cobrado, linhas, porProduto: sc.produtos.filter(p => porProduto[p.id] !== undefined).map(p => ({ produto: p, valor: round(porProduto[p.id], 2) })) };
  }

  function telaSimulacao() {
    if (sc.erro) { painel('SIMULAÇÃO', 'Simule sua conta de água', falha(sc.erro)); return; }
    if (!sc.carregado) { painel('SIMULAÇÃO', 'Simule sua conta de água', carregando('Carregando as tarifas em vigor...')); return; }
    recalcular();
    const r = sc.resultado;
    let html = '<p class="ed-intro">Informe o consumo do mês e as economias do imóvel. A conta usa as tarifas do decreto em vigor' + (sc.decreto && sc.decreto.descricao ? ' (<b>' + e(sc.decreto.descricao) + '</b>)' : '') + ', do mesmo jeito que o VerSan calcula a fatura. É só uma estimativa: não inclui débitos, serviços nem créditos.</p>';
    html += '<div class="ed-grade"><section class="ed-bloco"><div class="field"><label for="ed-consumo">Consumo do mês (m³)</label><input id="ed-consumo" class="input ed-grande" inputmode="numeric" value="' + e(sc.consumo) + '" oninput="editalSimConsumo(this.value)"></div>' +
      '<div class="ed-sub">Economias por categoria</div>' + sc.categorias.map((c, i) =>
        '<div class="ed-eco"><span>' + e(c.nome) + '</span><div class="ed-contador"><button type="button" class="btn ghost tiny" aria-label="Menos" onclick="editalSimEco(' + i + ',-1)">−</button><b>' + c.economias + '</b><button type="button" class="btn ghost tiny" aria-label="Mais" onclick="editalSimEco(' + i + ',1)">+</button></div></div>').join('') +
      '<div class="ed-sub">Serviços do imóvel</div>' + sc.produtos.map(p =>
        '<label class="check-row"><input type="checkbox" ' + (sc.marcado[p.id] ? 'checked' : '') + ' onchange="editalSimProduto(' + p.id + ',this.checked)"> ' + e(p.nome) + '</label>').join('') +
      '</section><section class="ed-bloco ed-resultado" aria-live="polite">';
    if (!r) html += '<div class="ed-vazio">Escolha ao menos uma economia e um serviço.</div>';
    else {
      html += '<div class="kicker">VALOR ESTIMADO</div><div class="ed-total">' + brl(r.total) + '</div>' +
        (r.peloMinimo ? '<p class="ed-nota">A conta considera o consumo mínimo das economias: ' + m3(r.minimo) + ' m³.</p>' : '<p class="ed-nota">Consumo considerado: ' + m3(r.cobrado) + ' m³.</p>') +
        r.porProduto.map(x => '<div class="ed-linha"><span>' + e(x.produto.nome) + '</span><b>' + brl(x.valor) + '</b></div>').join('') +
        '<div class="ed-sub">Detalhe por categoria</div>' + r.linhas.map(l => '<div class="ed-linha mini"><span>' + e(l.categoria) + ' · ' + l.economias + ' econ. · ' + e(l.produto) + ' · ' + m3(l.volume) + ' m³</span><b>' + brl(l.valor) + '</b></div>').join('');
    }
    html += '</section></div>';
    painel('SIMULAÇÃO', 'Simule sua conta de água', html);
    const inp = document.getElementById('ed-consumo'); if (inp && document.activeElement !== inp && st.focoConsumo) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
  async function simulacao() {
    st.tela = 'simulacao'; sc.erro = '';
    if (!sc.carregado) {
      telaSimulacao();
      try {
        const u = await apiEdital('unidades'); sc.unidade = (u.unidades || [])[0] || null;
        const d = await apiEdital('decretos', { idUnidadeOperacional: sc.unidade ? sc.unidade.id : undefined });
        const volumeMinimo = {}; (d.categorias || []).forEach(c => { if (c && c.id) volumeMinimo[+c.id] = Number(c.volumeMinimo) || 0; });
        const decretos = (d.decretos || []).filter(x => x && x.id).sort((a, b) => +b.id - +a.id);
        if (!decretos.length) throw new Error('Não há decreto tarifário cadastrado.');
        sc.decreto = decretoVigente(decretos);
        const f = await apiEdital('faixas', { idUnidadeOperacional: d.idUnidadeOperacional, idTarifa: sc.decreto.id, idUsuarioAprovacao: sc.decreto.idUsuarioAprovacao });
        montarEstrutura(f.arvore || [], volumeMinimo);
        if (!sc.tarifas.length) throw new Error('O decreto em vigor não tem faixas cadastradas.');
        sc.carregado = true;
      } catch (err) { sc.erro = 'Não foi possível carregar as tarifas agora. ' + err.message; }
    }
    if (st.tela === 'simulacao') telaSimulacao();
  }
  let relogio = null;
  window.editalSimConsumo = function (v) { const x = Math.max(0, Math.floor(n(v))); sc.consumo = isFinite(x) ? x : 0; st.focoConsumo = true; clearTimeout(relogio); relogio = setTimeout(telaSimulacao, 300); };
  window.editalSimEco = function (i, d) { const c = sc.categorias[i]; if (!c) return; c.economias = Math.max(0, (c.economias || 0) + d); st.focoConsumo = false; telaSimulacao(); };
  window.editalSimProduto = function (id, on) { sc.marcado[id] = !!on; st.focoConsumo = false; telaSimulacao(); };

  /* ------------------------------ declaração anual (224) ------------------------------ */

  const dc = { ano: 'hoje', busy: false, erro: '', ok: null };
  function telaDeclaracao() {
    const anos = []; for (let a = new Date().getFullYear(); a >= 2022; a--) anos.push(a);
    const imovel = (typeof state !== 'undefined' && state.current) ? String(state.current) : '';
    let html = '<p class="ed-intro">A declaração anual de quitação de débitos é emitida pelo VerSan, igual à entregue no atendimento, para o imóvel selecionado' + (imovel ? ' (CDC <b>' + e(imovel) + '</b>)' : '') + '. A emissão fica registrada no seu histórico de atendimento.</p>' +
      '<section class="ed-bloco"><div class="field"><label for="ed-ano">Ano</label><select id="ed-ano" class="select ed-grande" onchange="editalDecAno(this.value)">' + anos.map(a => '<option ' + (a === dc.ano ? 'selected' : '') + '>' + a + '</option>').join('') + '</select></div>' +
      '<div style="margin-top:18px">' + (dc.busy ? carregando('Emitindo a declaração...') : '<button type="button" class="btn primary full" onclick="editalDecEmitir()">Emitir declaração</button>') + '</div>';
    if (dc.erro) html += falha(dc.erro);
    if (dc.ok) html += '<div class="ed-ok"><b>Declaração emitida.</b>' + (dc.ok.protocolo ? ' Registro nº ' + e(dc.ok.protocolo) + '.' : '') + (dc.ok.aviso ? '<br><span class="mini">' + e(dc.ok.aviso) + '</span>' : '') +
      '<div class="ed-acoes"><a class="btn primary" href="' + dc.ok.url + '" download="' + e(dc.ok.nome) + '">Baixar PDF</a><a class="btn outline" href="' + dc.ok.url + '" target="_blank" rel="noopener">Abrir</a></div></div>';
    html += '</section>';
    painel('DECLARAÇÕES', 'Declaração anual de quitação', html);
  }
  function declaracao() {
    if (typeof state !== 'undefined' && !state.logged) { if (typeof startLogin === 'function') startLogin(); return; }
    dc.erro = '';
    if (typeof change === 'function') { fechar(); change('documentos'); return; }
    st.tela = 'declaracao'; telaDeclaracao();
  }
  window.editalDecAno = function (v) { dc.ano = v === 'hoje' ? 'hoje' : (Number(v) || dc.ano); dc.ok = null; dc.erro = ''; redesenharDec(); };
  /* 25/11/2026 · a declaração fica dentro de Documentos (quadro compacto), sem painel por cima */
  function redesenharDec() {
    if (typeof route === 'function' && route() === 'documentos' && typeof render === 'function') render();
    else if (st.tela === 'declaracao') telaDeclaracao();
  }
  function mensagemDec(m, ano) {
    const t = String(m || '');
    if (/data do cadastro da liga/i.test(t)) return 'Não há declaração de ' + ano + ' para este imóvel: o cadastro dele começou depois desse ano.';
    if (/n[ãa]o existe fatura gerada/i.test(t)) return 'Não há contas deste imóvel em ' + ano + ', por isso não há declaração desse ano.';
    return t || 'Não foi possível emitir a declaração agora. Tente mais tarde.';
  }
  function cartaoDeclaracao() {
    const atual = new Date().getFullYear(), anos = [];
    for (let a = atual - 1; a >= 2022; a--) anos.push(a);
    if (dc.ano !== 'hoje' && anos.indexOf(dc.ano) < 0) dc.ano = 'hoje';
    let res = '';
    if (dc.erro) res = '<div class="ed-dec-msg">' + e(dc.erro) + '</div>';
    if (dc.ok && dc.ok.certidao) {
      const c = dc.ok.certidao;
      res = '<div class="ed-dec-ok"><span><b>Declaração emitida: ' + e(String(c.tipo || '').toLowerCase()) + '.</b> Código ' + e(c.codigoAutenticacao || '') +
        (c.protocolo ? ' · Registro nº ' + e(c.protocolo) : '') + '</span>' +
        '<span class="ed-dec-acoes"><button type="button" class="btn primary tiny" onclick="editalDecVer()">Ver e imprimir</button></span></div>';
    } else if (dc.ok) {
      res = '<div class="ed-dec-ok"><span><b>Declaração de ' + e(String(dc.ok.ano || dc.ano)) + ' emitida.</b>' + (dc.ok.protocolo ? ' Registro nº ' + e(dc.ok.protocolo) + '.' : '') + '</span>' +
        '<span class="ed-dec-acoes"><a class="btn primary tiny" href="' + dc.ok.url + '" download="' + e(dc.ok.nome) + '">Baixar PDF</a><a class="btn outline tiny" href="' + dc.ok.url + '" target="_blank" rel="noopener">Abrir</a></span></div>';
    }
    return '<div class="document-card ed-dec-card"><div class="row"><span class="iconbox">' + ico('file') + '</span><div><b>Declaração de quitação de débitos (mensal / anual)</b>' +
      '<p>Até hoje, ou de um ano já encerrado. Documento oficial, registrado no seu atendimento.</p></div></div>' +
      '<div class="ed-dec-form"><select class="select ed-dec-ano" aria-label="Período da declaração" onchange="editalDecAno(this.value)"' + (dc.busy ? ' disabled' : '') + '>' +
      '<option value="hoje"' + (dc.ano === 'hoje' ? ' selected' : '') + '>Até hoje</option>' +
      anos.map(a => '<option value="' + a + '"' + (a === dc.ano ? ' selected' : '') + '>Ano de ' + a + '</option>').join('') + '</select>' +
      '<button type="button" class="btn primary tiny" onclick="editalDecEmitir()"' + (dc.busy ? ' disabled' : '') + '>' + (dc.busy ? 'Emitindo…' : 'Emitir') + '</button></div>' +
      (res ? '<div class="ed-dec-res">' + res + '</div>' : '') + '</div>';
  }
  window.editalDecVer = function () { if (dc.ok && dc.ok.certidao && typeof window.editalCertidaoMostrar === 'function') window.editalCertidaoMostrar(dc.ok.certidao); };
  if (typeof documentsPage === 'function') {
    const velhoDocs = documentsPage;
    documentsPage = function () {
      let h = velhoDocs();
      if (typeof state === 'undefined' || !state.logged) return h;
      h = h.replace(/<div class="document-card"><div class="row"><span class="iconbox">[\s\S]*?<b>Declaração Anual de Quitação<\/b>[\s\S]*?<\/button><\/div>/, cartaoDeclaracao());
      h = h.replace(/<div class="document-card"><div class="row"><span class="iconbox">[\s\S]*?<b>Comprovante de Adimplência Geral<\/b>[\s\S]*?<\/button><\/div>/, '');
      h = h.replace('Consulte registros reais do VerSan. A emissão das declarações oficiais ainda depende de integração.', 'Documentos oficiais do VerSan para o imóvel selecionado.');
      return h;
    };
  }
  window.editalDecEmitir = async function () {
    if (dc.busy) return; dc.busy = true; dc.erro = ''; dc.ok = null; redesenharDec();
    try {
      if (dc.ano === 'hoje') { const c = await apiCliente('certidao'); dc.ok = { certidao: c }; return; }
      const d = await apiCliente('declaracao', { ano: dc.ano });
      const bin = atob(String(d.pdfBase64 || '')); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      if (bytes.length < 80) throw new Error('O VerSan não retornou o PDF.');
      if (dc.ok && dc.ok.url) URL.revokeObjectURL(dc.ok.url);
      dc.ok = { url: URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), nome: d.nomeArquivo || 'declaracao.pdf', protocolo: d.protocolo, aviso: d.aviso, ano: dc.ano };
    } catch (err) { dc.erro = mensagemDec(err.message, dc.ano); }
    finally { dc.busy = false; redesenharDec(); }
  };

  /* ------------------------------ simulação de parcelamento (231) ------------------------------ */
  // Mesma conta da tela Faturamento › Parcelamento do VerSan (acréscimos do encargo, desconto da lei,
  // entrada mínima da faixa, juros de financiamento SAC/Price e acerto de centavos na última parcela). Não grava.

  const pc = { busy: false, erro: '', d: null, encargo: 0, lei: null, juros: 0, sel: {}, faixa: null, parcelas: 1, entrada: null, chaveFaixa: '' };
  const lista = (v, campo) => (Array.isArray(v) ? v : (v && Array.isArray(v[campo]) ? v[campo] : []));
  function leisDe(r) {
    const ok = r && Number(r.codigo) === 0 && r.temCampo;
    return (ok ? (r.leis || []) : []).filter(l => l.ativo && l.vigente).map(l => ({
      id: l.id, nome: l.nome, padrao: !!l.padrao, temExtras: !!r.temExtras, temComplementos: !!r.temComplementos,
      tipoEntrada: l.tipoEntrada != null ? +l.tipoEntrada : null, valorPrimeiraParcela: l.valorPrimeiraParcela != null ? +l.valorPrimeiraParcela : null,
      parcelarNaoVencidos: !!l.parcelarNaoVencidos,
      descontos: (l.descontos || []).map(x => ({ parcelasAte: +x.parcelasAte, descontoMulta: +x.descontoMulta || 0, descontoJuros: +x.descontoJuros || 0 })).sort((a, b) => a.parcelasAte - b.parcelasAte),
      valorMinimoParcela: l.valorMinimoParcela != null ? +l.valorMinimoParcela : null,
      vencimentoInicial: l.vencimentoInicial || null, vencimentoFinal: l.vencimentoFinal || null, idTipoDivida: l.idTipoDivida != null ? +l.idTipoDivida : null
    }));
  }
  const leiAtual = () => (pc.d && pc.d.leis || []).find(l => l.id === pc.lei) || null;
  const isoData = v => { const t = String(v || ''); let m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t); if (m) return m[3] + '-' + m[2] + '-' + m[1]; m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); return m ? m[0] : ''; };
  function motivoBloqueio(f) {
    const l = leiAtual();
    if (f.idTipoCobranca == 2) return 'débito automático ativo';
    // mesma condição da tela do VerSan
    if (f.idNotaFiscal > 0 && (f.idNotaFiscalStatus != 1 || f.idNotaFiscalStatus != 5)) return 'nota fiscal (NFAg) não permite';
    if (l && l.temExtras && !l.parcelarNaoVencidos && !(f.diasVencido > 0)) return 'a lei não parcela conta a vencer';
    if (l && l.temComplementos) {
      const venc = isoData(f.dataVencimento);
      if (venc && l.vencimentoInicial && venc < String(l.vencimentoInicial).substring(0, 10)) return 'vence antes do período da lei';
      if (venc && l.vencimentoFinal && venc > String(l.vencimentoFinal).substring(0, 10)) return 'vence depois do período da lei';
      const tipo = f.tipoFatura && f.tipoFatura.id != null ? +f.tipoFatura.id : (f.idTipoFatura != null ? +f.idTipoFatura : null);
      if (l.idTipoDivida && tipo && tipo !== l.idTipoDivida) return 'a lei não parcela este tipo de conta';
    }
    return '';
  }
  function acrescimosFatura(f, encargo) {
    const out = [];
    for (const t of ((encargo && encargo.aDetalhe) || [])) {
      const ta = t.taxaAtraso || {}; let v = 0;
      if (+ta.idTipoCalculo === 1 && f.diasVencido > 0) v = round((((n(ta.percentual) / 100) / 30) * f.diasVencido) * n(f.valor), 2);
      else if (+ta.idTipoCalculo === 2 && f.diasVencido > 0) v = round((n(ta.percentual) / 100) * n(f.valor), 2);
      out.push({ id: ta.id, tipoCalculo: +ta.idTipoCalculo, nome: (ta.rubrica && ta.rubrica.rubrica) || (+ta.idTipoCalculo === 2 ? 'Multa' : 'Juros'), cheio: v, valor: v });
    }
    return out;
  }
  function jurosDasParcelas(valor, taxa, qtd, tipo) {
    const q = +qtd || 0, r = [];
    if (!(taxa > 0) || q <= 0 || !(valor > 0)) { for (let i = 0; i < q; i++) r.push(0); return r; }
    const t = taxa / 100; const exatos = [];
    if (+tipo === 1) { const am = valor / q; for (let k = 0; k < q; k++) exatos.push((valor - am * k) * t); }
    else if (+tipo === 2) { const pmt = valor * t / (1 - Math.pow(1 + t, -q)); const tot = pmt * q - valor; for (let k = 0; k < q; k++) exatos.push(tot / q); }
    else { const tot = financiamentoAntigo(valor, taxa, q); for (let k = 0; k < q; k++) exatos.push(tot / q); }
    const totC = Math.round(exatos.reduce((a, b) => a + b, 0) * 100); let soma = 0;
    for (let k = 0; k < q - 1; k++) { const v = Math.round(exatos[k] * 100); r.push(v / 100); soma += v; }
    r.push((totC - soma) / 100); return r;
  }
  function financiamentoAntigo(valor, taxa, q) { if (!(taxa > 0)) return 0; const vp = valor / q, jp = vp * (taxa / 100); let t = 0; for (let i = 1; i <= q; i++) t += jp * i; return t; }
  function financiamento(valor, taxa, q, tipo) { if (taxa > 0 && q > 0 && (+tipo === 1 || +tipo === 2)) return jurosDasParcelas(valor, taxa, q, tipo).reduce((a, b) => a + b, 0); return financiamentoAntigo(valor, taxa, q); }

  function calcularParcelamento() {
    const d = pc.d, encargo = lista(d.encargos)[pc.encargo], juros = lista(d.juros)[pc.juros] || null, l = leiAtual();
    const faturas = lista(d.faturas).filter(f => f && Number(f.id) > 0).map(f => Object.assign({}, f, { valor: n(f.valor), diasVencido: n(f.diasVencido) }));
    faturas.forEach(f => { f.bloqueio = motivoBloqueio(f); f.acrescimo = acrescimosFatura(f, encargo); });
    const escolhidas = faturas.filter(f => !f.bloqueio && pc.sel[f.id] !== false);
    const res = { faturas, escolhidas, valor: 0, acrescimo: 0, valorParcelar: 0, parcelas: [], juros: 0, total: 0, aviso: '', desconto: '' };
    if (!escolhidas.length) return res;
    res.valor = round(escolhidas.reduce((s, f) => s + f.valor, 0), 2);
    const acrescimoCheio = round(escolhidas.reduce((s, f) => s + f.acrescimo.reduce((x, a) => x + a.valor, 0), 0), 2);
    res.valorParcelar = round(res.valor + acrescimoCheio, 2);
    return res;
  }
  function aplicarFaixa(res) {
    // entrada mínima da faixa (getParcelas) e regra de entrada da lei
    const fx = pc.faixa || {}; const l = leiAtual(); const valor = res.valorParcelar;
    const pct = n(fx.valorMinimoEntrada);
    let minimo = pct > 0 ? Math.ceil(+(valor * pct).toFixed(6)) / 100 : 0; let maxParc = Math.max(1, +fx.numeroParcela || 1);
    if (l && l.temExtras) {
      const vp = +l.valorPrimeiraParcela || 0;
      if (l.tipoEntrada === 0) minimo = 0;
      else if (l.tipoEntrada === 2) minimo = Math.min(vp, valor);
      else if (l.tipoEntrada === 3) { minimo = 0; maxParc = 1; }
      else if (vp > 0 && vp > minimo) minimo = Math.min(vp, valor);
    }
    return { minimo: round(minimo, 2), maxParc };
  }
  function montarParcelas(res, regra) {
    const juros = lista(pc.d.juros)[pc.juros] || {}; const taxa = n(juros.taxa), tipo = juros.tipoCalculo; const l = leiAtual();
    const q = Math.min(Math.max(1, pc.parcelas), regra.maxParc);
    let entrada = pc.entrada == null ? regra.minimo : Math.max(regra.minimo, n(pc.entrada)); entrada = round(Math.min(entrada, res.valor), 2);
    // desconto da lei na multa e nos juros de atraso, pela quantidade de parcelas
    const faixaLei = l && l.temComplementos && l.descontos && l.descontos.length ? (l.descontos.find(x => q <= x.parcelasAte) || null) : null;
    let economia = 0;
    for (const f of res.escolhidas) for (const a of f.acrescimo) {
      const pct = !faixaLei ? 0 : (a.tipoCalculo === 2 ? faixaLei.descontoMulta : (a.tipoCalculo === 1 ? faixaLei.descontoJuros : 0));
      const novo = round(a.cheio * (1 - pct / 100), 2); economia += a.cheio - novo; a.valor = novo;
    }
    res.acrescimo = round(res.escolhidas.reduce((s, f) => s + f.acrescimo.reduce((x, a) => x + a.valor, 0), 0), 2);
    if (faixaLei && economia > 0) res.desconto = 'Desconto da lei: ' + [faixaLei.descontoMulta ? faixaLei.descontoMulta + '% na multa' : '', faixaLei.descontoJuros ? faixaLei.descontoJuros + '% nos juros' : ''].filter(Boolean).join(' e ') + ' (economia de ' + brl(economia) + ').';
    const parcelas = []; let global = 0, globalJuros = 0;
    if (entrada > 0) { parcelas.push({ nome: 'Entrada', principal: entrada, acrescimo: 0, juros: 0 }); global += entrada; }
    const valorParcela = +((res.valor - entrada)).toFixed(2);
    const totalJuros = financiamento(valorParcela, taxa, q, tipo) || 0;
    const jp = jurosDasParcelas(valorParcela, taxa, q, tipo);
    const somaAcr = {};
    for (let i = 0; i < q - 1; i++) {
      const principal = +(valorParcela / q).toFixed(2); let acr = 0;
      for (const f of res.escolhidas) for (const a of f.acrescimo) { const v = +((a.valor) / q).toFixed(2); const k = f.id + ':' + a.id; somaAcr[k] = (somaAcr[k] || 0) + v; acr += v; }
      const j = taxa > 0 ? jp[i] : 0;
      parcelas.push({ nome: 'Parcela ' + (i + 1), principal, acrescimo: round(acr, 2), juros: j });
      global += principal; globalJuros += j;
    }
    let acrU = 0; for (const f of res.escolhidas) for (const a of f.acrescimo) { const k = f.id + ':' + a.id; acrU += +(a.valor - (somaAcr[k] || 0)).toFixed(2); }
    parcelas.push({ nome: 'Parcela ' + q, principal: +(res.valor - global).toFixed(2), acrescimo: round(acrU, 2), juros: taxa > 0 ? +(totalJuros - globalJuros).toFixed(2) : 0 });
    parcelas.forEach(p => { p.total = round(p.principal + p.acrescimo + p.juros, 2); });
    res.parcelas = parcelas; res.entrada = entrada; res.q = q;
    res.juros = round(parcelas.reduce((s, p) => s + p.juros, 0), 2);
    res.total = +(res.valor + res.acrescimo + res.juros).toFixed(2);
    const minimo = l && l.temComplementos ? +l.valorMinimoParcela || 0 : 0;
    if (minimo > 0) { const menor = parcelas.filter(p => p.nome !== 'Entrada').reduce((m, p) => Math.min(m, p.total), Infinity); if (menor + 0.005 < minimo) res.aviso = 'Com ' + q + ' parcelas, cada uma fica em ' + brl(menor) + ', abaixo do valor mínimo da lei (' + brl(minimo) + '). Escolha menos parcelas.'; }
    return res;
  }
  async function garantirFaixa(res) {
    const chave = res.valorParcelar + '|' + pc.lei;
    if (pc.chaveFaixa === chave) return;
    pc.chaveFaixa = chave; pc.faixa = null;
    if (!(res.valorParcelar > 0)) return;
    try { pc.faixa = await apiCliente('parcelamentoFaixa', { valor: res.valorParcelar, idLeiParcelamento: pc.lei }); }
    catch (err) { pc.faixa = null; pc.erroFaixa = 'Não existe quantidade de parcela para essa faixa de valor.'; }
  }
  function bloqueioReincidencia() {
    const r = pc.d && pc.d.reincidencia; const l = leiAtual();
    if (!r || Number(r.codigo) !== 0 || !r.temCampo || !l) return '';
    const x = (r.leis || []).find(y => y.id === l.id); if (!x || x.maxReincidencias == null) return '';
    return (+x.cancelados || 0) > +x.maxReincidencias ? 'Este imóvel já teve ' + x.cancelados + ' parcelamento(s) cancelado(s) pela lei "' + l.nome + '", que permite no máximo ' + x.maxReincidencias + '. Procure o atendimento.' : '';
  }
  async function telaParcelamento() {
    const T = 'Simular parcelamento';
    if (pc.erro) { painel('PARCELAMENTO', T, falha(pc.erro)); return; }
    if (!pc.d) { painel('PARCELAMENTO', T, carregando('Carregando seus débitos...')); return; }
    const res = calcularParcelamento();
    const encargos = lista(pc.d.encargos), jurosL = lista(pc.d.juros), leis = pc.d.leis || [];
    let html = '<p class="ed-intro">Simulação pelas mesmas regras do atendimento, para o imóvel CDC <b>' + e(pc.d.cdc) + '</b>. Só simula: para fechar o acordo, procure o atendimento.</p>';
    if (!res.faturas.length) { painel('PARCELAMENTO', T, html + '<div class="ed-vazio">Não há débitos para parcelar neste imóvel.</div>'); return; }
    const bloq = bloqueioReincidencia();
    html += '<div class="ed-grade"><section class="ed-bloco"><div class="ed-sub">Contas em aberto</div>' + res.faturas.map(f =>
      '<label class="check-row"><input type="checkbox" ' + (f.bloqueio ? 'disabled' : (pc.sel[f.id] !== false ? 'checked' : '')) + ' onchange="editalParcSel(' + f.id + ',this.checked)"> <span>' + e(refTexto(f.referenciaFatura || f.referencia)) + ' · venc. ' + e(f.dataVencimento || '') + ' · <b>' + brl(f.valor) + '</b>' + (f.bloqueio ? '<br><span class="mini muted">Não entra: ' + e(f.bloqueio) + '</span>' : '') + '</span></label>').join('');
    if (encargos.length > 1) html += '<div class="field"><label>Encargos de atraso</label><select class="select" onchange="editalParcEnc(this.value)">' + encargos.map((x, i) => '<option value="' + i + '" ' + (i === pc.encargo ? 'selected' : '') + '>' + e(x.encargosAtrasos || ('Opção ' + (i + 1))) + '</option>').join('') + '</select></div>';
    if (leis.length > 1) html += '<div class="field" style="margin-top:12px"><label>Lei de parcelamento</label><select class="select" onchange="editalParcLei(this.value)">' + leis.map(x => '<option value="' + x.id + '" ' + (x.id === pc.lei ? 'selected' : '') + '>' + e(x.nome) + '</option>').join('') + '</select></div>';
    if (jurosL.length > 1) html += '<div class="field" style="margin-top:12px"><label>Juros de financiamento</label><select class="select" onchange="editalParcJuros(this.value)">' + jurosL.map((x, i) => '<option value="' + i + '" ' + (i === pc.juros ? 'selected' : '') + '>' + e(x.jurosFinanciamento || ((x.taxa || 0) + '% ao mês')) + '</option>').join('') + '</select></div>';
    html += '</section><section class="ed-bloco ed-resultado ed-parcelas" aria-live="polite">';
    if (bloq) html += falha(bloq);
    else if (!res.escolhidas.length) html += '<div class="ed-vazio">Escolha ao menos uma conta.</div>';
    else {
      await garantirFaixa(res);
      if (!pc.faixa) html += falha(pc.erroFaixa || 'Não existe quantidade de parcela para essa faixa de valor.');
      else {
        const regra = aplicarFaixa(res); montarParcelas(res, regra);
        const ops = []; for (let i = 1; i <= regra.maxParc; i++) ops.push(i);
        html += '<div class="ed-grade" style="gap:12px"><div class="field"><label>Parcelas</label><select class="select ed-grande" onchange="editalParcQtd(this.value)">' + ops.map(i => '<option ' + (i === res.q ? 'selected' : '') + '>' + i + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>Entrada (mínimo ' + brl(regra.minimo) + ')</label><input class="input ed-grande" inputmode="decimal" value="' + String(res.entrada.toFixed(2)).replace('.', ',') + '" onchange="editalParcEntrada(this.value)"></div></div>' +
          '<div class="ed-linha"><span>Débitos</span><b>' + brl(res.valor) + '</b></div><div class="ed-linha"><span>Multa e juros de atraso</span><b>' + brl(res.acrescimo) + '</b></div>' +
          '<div class="ed-linha"><span>Juros de financiamento</span><b>' + brl(res.juros) + '</b></div><div class="ed-linha"><span><b>Total</b></span><b>' + brl(res.total) + '</b></div>' +
          (res.desconto ? '<p class="ed-nota">' + e(res.desconto) + '</p>' : '') + (res.aviso ? falha(res.aviso) : '') +
          '<div class="ed-tabela-wrap" style="margin-top:12px"><table class="ed-tabela" style="min-width:420px"><thead><tr><th></th><th>Débito</th><th>Multa/juros</th><th>Financ.</th><th>Total</th></tr></thead><tbody>' +
          res.parcelas.map(p => '<tr><td>' + e(p.nome) + '</td><td>' + brl(p.principal) + '</td><td>' + brl(p.acrescimo) + '</td><td>' + brl(p.juros) + '</td><td><b>' + brl(p.total) + '</b></td></tr>').join('') + '</tbody></table></div>';
      }
    }
    html += '</section></div>';
    if (st.tela === 'parcelamento') painel('PARCELAMENTO', T, html);
  }
  async function parcelamento() {
    if (typeof state !== 'undefined' && !state.logged) { if (typeof startLogin === 'function') startLogin(); return; }
    st.tela = 'parcelamento'; pc.erro = ''; pc.d = null; pc.sel = {}; pc.entrada = null; pc.parcelas = 1; pc.chaveFaixa = ''; pc.encargo = 0; pc.juros = 0;
    telaParcelamento();
    try {
      const d = await apiCliente('parcelamentoDados');
      d.leis = leisDe(d.leis);
      pc.d = d;
      const padrao = d.leis.find(l => l.padrao) || d.leis[0]; pc.lei = padrao ? padrao.id : null;
    } catch (err) { pc.erro = 'Não foi possível carregar seus débitos agora. ' + (err.message || ''); }
    if (st.tela === 'parcelamento') telaParcelamento();
  }
  window.editalParcSel = function (id, on) { pc.sel[id] = !!on; pc.entrada = null; telaParcelamento(); };
  window.editalParcEnc = function (i) { pc.encargo = +i || 0; pc.entrada = null; telaParcelamento(); };
  window.editalParcLei = function (id) { pc.lei = +id; pc.entrada = null; telaParcelamento(); };
  window.editalParcJuros = function (i) { pc.juros = +i || 0; telaParcelamento(); };
  window.editalParcQtd = function (q) { pc.parcelas = Math.max(1, +q || 1); telaParcelamento(); };
  window.editalParcEntrada = function (v) { pc.entrada = n(v); telaParcelamento(); };
  window.editalParcelamento = parcelamento;

  /* ------------------------------ entradas nas telas existentes ------------------------------ */

  function blocoServicos(logado) {
    const itens = [
      ['editalQualidade()', 'droplet', 'Qualidade da água', 'Análises dos últimos 12 meses'],
      ['editalSimulacao()', 'bars', 'Simular conta de água', 'Estimativa pelas tarifas em vigor']
    ];
    if (logado) {
      itens.push(['editalParcelamento()', 'receipt', 'Simular parcelamento', 'Parcelas para os débitos do imóvel']);
    }
    return '<section class="ed-servicos container"><div class="kicker">CONSULTAS E SIMULAÇÕES</div><div class="ed-tiles">' +
      itens.map(([acao, ic, t, s]) => '<button type="button" class="tile" onclick="' + acao + '"><span class="iconbox">' + ico(ic, 'lg') + '</span><strong>' + e(t) + '</strong><small>' + e(s) + '</small></button>').join('') + '</div></section>';
  }
  function antesDoRodape(html, bloco) { const i = html.lastIndexOf('<footer'); return i < 0 ? html + bloco : html.slice(0, i) + bloco + html.slice(i); }

  if (typeof publicHome === 'function') { const velho = publicHome; publicHome = function () { return antesDoRodape(velho(), blocoServicos(false)); }; }
  if (typeof servicesPage === 'function') { const velho = servicesPage; servicesPage = function () { return antesDoRodape(velho(), blocoServicos(true)); }; }
  if (typeof dashboardPage === 'function') { const velho = dashboardPage; dashboardPage = function () { return antesDoRodape(velho(), blocoServicos(true)); }; }
  if (typeof documentsPage === 'function') { const velho = documentsPage; documentsPage = function () { return antesDoRodape(velho(), blocoServicos(true)); }; }

  window.editalQualidade = qualidade;
  window.editalSimulacao = simulacao;
  window.editalDeclaracao = declaracao;

  /* ------------------------------ modo totem (234 a 237) ------------------------------ */
  // 25/11/2026 · Botão "Totem" no topo da agência (ou ?totem=1): tela cheia só com os 4 itens do edital
  // (234 débitos, 235 certidão, 236 tópicos, 237 qualidade da água), botão Voltar e retorno ao início após 60 s sem uso.

  function totemInicio() {
    let t = document.getElementById('ed-totem');
    if (!t) { t = document.createElement('div'); t.id = 'ed-totem'; document.body.appendChild(t); }
    t.innerHTML = '<div class="ed-totem"><div class="ed-totem-topo">' + (typeof logo === 'function' ? logo(true) : '') +
      '<div class="ed-totem-direita"><div class="ed-totem-hora" id="ed-totem-hora"></div>' +
      '<button type="button" class="ed-totem-sair" onclick="editalSairTotem()">' + '<span class="ed-seta-volta">' + ico('arrow', 'sm') + '</span>' + ' Voltar</button></div></div>' +
      '<h1>Como podemos ajudar?</h1><p>Toque em uma opção.</p><div class="ed-totem-grade">' +
      '<button type="button" onclick="editalTotemDebitos()">' + ico('receipt', 'lg') + '<b>Consultar débitos</b><small>Pelo número da matrícula (CDC)</small></button>' +
      '<button type="button" onclick="editalCertidao()">' + ico('file', 'lg') + '<b>Certidão de débitos</b><small>Pela matrícula (CDC)</small></button>' +
      '<button type="button" onclick="editalTopicos()">' + ico('info', 'lg') + '<b>Dúvidas frequentes</b><small>Tópicos de ajuda</small></button>' +
      '<button type="button" onclick="editalQualidade()">' + ico('droplet', 'lg') + '<b>Qualidade da água</b><small>Relatório dos últimos 12 meses</small></button>' +
      '</div><div class="ed-totem-rodape">Seus dados aparecem protegidos. A tela volta ao início sozinha depois de 1 minuto sem uso.</div></div>';
    t.style.display = '';
    document.body.classList.remove('ed-totem-fora');
    const h = document.getElementById('ed-totem-hora'); if (h) { const t0 = new Date().toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' }); h.textContent = t0.charAt(0).toUpperCase() + t0.slice(1); }
  }
  // Fora da grade (consulta de débitos), um botão fixo leva de volta ao início do totem.
  function botaoVoltarTotem() {
    if (document.getElementById('ed-totem-voltar')) return;
    const b0 = document.createElement('button');
    b0.type = 'button'; b0.id = 'ed-totem-voltar'; b0.className = 'ed-totem-voltar';
    b0.innerHTML = '<span class="ed-seta-volta">' + ico('arrow', 'sm') + '</span>' + ' Voltar ao totem';
    b0.onclick = function () { voltarInicioTotem(); };
    document.body.appendChild(b0);
  }
  window.editalTotemDebitos = function () {
    const t = document.getElementById('ed-totem'); if (t) t.style.display = 'none';
    document.body.classList.add('ed-totem-fora');
    if (typeof gotoPublic === 'function') gotoPublic();
  };
  function voltarInicioTotem() {
    const n0 = document.getElementById('ed-painel'); if (n0) n0.remove();
    document.body.classList.remove('ed-aberto');
    st.tela = null;
    try { if (typeof change === 'function') change('inicio'); } catch (err) { /* segue */ }
    totemInicio();
    window.scrollTo(0, 0);
  }
  function reiniciarOcioso() {
    clearTimeout(st.ocioso);
    st.ocioso = setTimeout(() => { if (st.totem) voltarInicioTotem(); }, 60000);
  }
  const eventosOcioso = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
  function iniciarTotem(viaBotao) {
    if (st.totem) return;
    st.totem = true;
    st.totemViaBotao = !!viaBotao;
    document.body.classList.add('modo-totem');
    botaoVoltarTotem();
    totemInicio();
    eventosOcioso.forEach(ev => document.addEventListener(ev, reiniciarOcioso, { passive: true }));
    reiniciarOcioso();
    if (viaBotao) { try { const r = document.documentElement; if (r.requestFullscreen) r.requestFullscreen().catch(() => {}); } catch (err) { /* sem tela cheia */ } }
  }
  function sairTotem() {
    clearTimeout(st.ocioso);
    eventosOcioso.forEach(ev => document.removeEventListener(ev, reiniciarOcioso));
    st.totem = false;
    const n0 = document.getElementById('ed-painel'); if (n0) n0.remove();
    document.body.classList.remove('ed-aberto', 'modo-totem', 'ed-totem-fora');
    const t = document.getElementById('ed-totem'); if (t) t.remove();
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (err) { /* segue */ }
    if (!st.totemViaBotao) {   // aberto pelo endereço ?totem=1: volta para a agência normal
      try { history.replaceState(null, '', location.pathname + '#inicio'); } catch (err) { /* segue */ }
    }
    try { if (typeof change === 'function') change('inicio'); else if (typeof render === 'function') render(); } catch (err) { /* segue */ }
    window.scrollTo(0, 0);
  }
  window.editalTotem = function () { iniciarTotem(true); };
  window.editalSairTotem = sairTotem;

  // Link "Abrir no modo totem" dentro do card Acesso rápido (antes do login), sem ocupar o topo da marca do cliente
  if (typeof publicHome === 'function') {
    const h0 = publicHome;
    publicHome = function () {
      const html = h0();
      if (st.totem || html.indexOf('ed-link-totem') >= 0) return html;
      return html.replace('Não precisa fazer login</div>', 'Não precisa fazer login</div>' +
        '<button type="button" class="ed-link-totem" onclick="editalTotem()" title="Tela cheia para o atendimento no balcão">' + ico('home', 'sm') + ' Abrir no modo totem</button>');
    };
  }

  try { if (new URLSearchParams(location.search).get('totem') === '1') iniciarTotem(false); } catch (err) { /* sem modo totem */ }

  // A tela inicial já foi desenhada antes deste arquivo carregar: redesenha para mostrar as novas entradas.
  try { if (typeof render === 'function' && typeof route === 'function' && ['inicio', 'painel', 'servicos', 'documentos'].includes(route())) render(); } catch (err) { /* segue */ }
})();
