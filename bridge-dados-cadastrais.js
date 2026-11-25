'use strict';
/*
 * 25/11/2026 · Item 222 · Dados cadastrais na área logada.
 * No canto superior esquerdo (bloco do nome, no menu lateral) entram CPF/CNPJ, hidrômetro, situação, categoria e
 * próxima leitura; "Ver todos os dados" abre o restante (ligação, hidrômetro, contato/entrega e titularidade).
 * Tudo vem do VerSan (Cadastro › getDadosCadastraisAgencia, pelo repasse), que confere o documento de quem entrou.
 */
(function () {
  if (typeof aside !== 'function') return;
  const e = v => (typeof esc === 'function' ? esc(v) : String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
  const cache = {};        // cdc → { carregando, erro, d }
  let aberto = false;      // "Ver todos os dados" continua aberto entre as telas

  const logado = () => typeof state !== 'undefined' && !!state.logged;
  const cdcAtual = () => String((typeof state !== 'undefined' && state.current) || '');
  const txt = v => (v === null || v === undefined ? '' : String(v).trim());

  async function api(acao) {
    if (typeof window.realApi === 'function') return window.realApi(acao, {});
    const r = await fetch('/api/versan/cliente', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.mensagem || 'Não foi possível ler os dados cadastrais agora.');
    return d;
  }

  function linha(rotulo, valor) {
    const v = txt(valor);
    return v ? '<div class="ed-dc-l"><span>' + e(rotulo) + '</span><b>' + e(v) + '</b></div>' : '';
  }
  function grupo(titulo, conteudo) { return conteudo ? '<div class="ed-dc-g"><em>' + e(titulo) + '</em>' + conteudo + '</div>' : ''; }

  function corpo(d) {
    const h = d.hidrometro || null;
    const sit = (d.situacoes || []).map(s => txt(s.produto) ? txt(s.produto) + ': ' + txt(s.situacao) : txt(s.situacao)).filter(Boolean).join(' · ');
    const dataLig = ((d.situacoes || []).find(s => txt(s.dataLigacao)) || {}).dataLigacao || d.dataCadastro;
    const cats = (d.categorias || []).map(c => [txt(c.categoria), txt(c.subcategoria) && txt(c.subcategoria) !== txt(c.categoria) ? txt(c.subcategoria) : '']
      .filter(Boolean).join(' / ') + (c.economias != null ? ' · ' + c.economias + (Number(c.economias) === 1 ? ' economia' : ' economias') : '')).join('; ');
    const tels = (d.telefones || []).map(t => (txt(t.ddd) ? '(' + txt(t.ddd) + ') ' : '') + txt(t.telefone)).filter(Boolean).join(' · ');
    const mails = (d.emails || []).map(m => txt(m.email)).filter(Boolean).join(' · ');
    const entrega = (d.entregas || []).map(x => txt(x.entrega)).filter(Boolean).join(' · ');
    const da = d.debitoAutomatico;
    const debito = da ? [txt(da.banco), txt(da.agencia) ? 'Ag. ' + txt(da.agencia) : '', txt(da.conta) ? 'Conta ' + txt(da.conta) : ''].filter(Boolean).join(' · ') : 'Não cadastrado';
    const grupoRota = [txt(d.grupo) ? 'Grupo ' + txt(d.grupo) : '', txt(d.rota) ? 'Rota ' + txt(d.rota) : ''].filter(Boolean).join(' · ');
    const end = [[txt(d.logradouro), txt(d.numero)].filter(Boolean).join(', '), txt(d.complemento), txt(d.bairro), txt(d.cidade), txt(d.cep) ? 'CEP ' + txt(d.cep) : ''].filter(Boolean).join(' · ');

    const resumo = linha(String(d.documento || '').replace(/\D/g, '').length > 11 ? 'CNPJ' : 'CPF', d.documento) +
      linha('Hidrômetro', h ? [txt(h.numero), txt(h.marca)].filter(Boolean).join(' · ') : 'Sem hidrômetro ativo') +
      linha('Situação', sit) + linha('Categoria', cats) + linha('Próxima leitura', d.proximaLeitura);

    const todos =
      grupo('Ligação e consumo', linha('Endereço', end) + linha('Categoria e economias', cats) + linha('Situação da ligação', sit) +
        linha('Data da ligação', dataLig) + linha('Grupo e rota', grupoRota) + linha('Próxima leitura', d.proximaLeitura)) +
      grupo('Hidrômetro', h ? linha('Número', h.numero) + linha('Marca', h.marca) + linha('Ano de fabricação', h.anoFabricacao) +
        linha('Data de instalação', h.dataInstalacao) + linha('Leitura de instalação', h.leituraInstalacao) + linha('Lacre', h.lacre) + linha('Situação', h.situacao)
        : linha('Número', 'Sem hidrômetro ativo')) +
      grupo('Contato e entrega', linha('Telefones', tels || 'Não cadastrado') + linha('E-mails', mails || 'Não cadastrado') +
        linha('Entrega da fatura', entrega) + linha('Débito automático', debito)) +
      grupo('Titularidade', linha('Seu vínculo', d.vinculo) + linha('Titular (inquilino)', d.titular) + linha('Proprietário', d.proprietario) +
        linha('Situação de cobrança', d.situacaoCobranca));

    return '<div class="ed-dc-resumo">' + resumo + '</div>' +
      '<details class="ed-dc-todos"' + (aberto ? ' open' : '') + ' ontoggle="editalDadosToggle(this.open)"><summary>Ver todos os dados</summary>' + todos + '</details>';
  }

  function conteudo(cdc) {
    const c = cache[cdc];
    if (!c || c.carregando) return '<div class="ed-dc-msg" role="status">Carregando dados cadastrais…</div>';
    if (c.erro) return '<div class="ed-dc-msg">' + e(c.erro) + ' <button type="button" class="ed-dc-de-novo" onclick="editalDadosRecarregar()">Tentar de novo</button></div>';
    return corpo(c.d);
  }
  function pintar(cdc) {
    document.querySelectorAll('.ed-dc[data-cdc="' + cdc.replace(/"/g, '') + '"]').forEach(n => { n.innerHTML = conteudo(cdc); });
  }
  async function carregar(cdc) {
    if (cache[cdc] && (cache[cdc].carregando || cache[cdc].d)) return;
    cache[cdc] = { carregando: true };
    try {
      const d = await api('dados');
      cache[cdc] = String(d.cdc) === cdc ? { d } : { erro: 'Os dados vieram de outro imóvel. Atualize a página.' };
    } catch (err) {
      cache[cdc] = { erro: (err && err.message) || 'Não foi possível ler os dados cadastrais agora.' };
    }
    pintar(cdc);
  }

  window.editalDadosToggle = v => { aberto = !!v; };
  window.editalDadosRecarregar = () => { const cdc = cdcAtual(); delete cache[cdc]; pintar(cdc); carregar(cdc); };

  const anterior = aside;
  aside = function () {
    const html = anterior.apply(this, arguments);
    if (!logado()) return html;
    const cdc = cdcAtual();
    if (!cdc) return html;
    if (!cache[cdc]) setTimeout(() => carregar(cdc), 0);
    // Logo depois da linha "endereço · CDC", dentro do mesmo bloco do nome.
    return html.replace(/(<div class="user-brief">[\s\S]*?<\/span>)/, (m) => m + '<div class="ed-dc" data-cdc="' + e(cdc) + '">' + conteudo(cdc) + '</div>');
  };

  // Ao sair da conta, nada fica guardado na página.
  const sair = typeof logOut === 'function' ? logOut : null;
  if (sair) logOut = function () { Object.keys(cache).forEach(k => delete cache[k]); aberto = false; return sair.apply(this, arguments); };
})();
