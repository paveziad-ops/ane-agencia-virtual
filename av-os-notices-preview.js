'use strict';
/*
 * Agência Virtual · ocorrência na rua e aviso de serviço na rua (18/12/2026: deixa de ser prévia).
 *  - Comunicar ocorrência (com ou sem login, sem CDC): o cliente escolhe o tipo (serviços de rede liberados no
 *    VerSan para a Agência), a rua do cadastro do VerSan, o número ou referência, e informa nome e telefone.
 *    O VerSan abre a OS avulsa ou, se já houver OS aberta do mesmo serviço na mesma rua, junta o aviso a ela.
 *  - Área logada: se houver OS de rede em aberto na rua do imóvel, mostra o aviso (antes era um exemplo fixo).
 * A regra fica no VerSan (Integração: getServicosOcorrenciaAgencia, getRuasOcorrenciaAgencia,
 * setOcorrenciaAgencia e getAvisosRuaAgencia).
 */
(function(){
  const mark='__avOsNoticePreview2026';
  if(window[mark])return;
  window[mark]=true;
  const API='/api/versan/servicos-edital';
  const closed=new Set();
  let overlay=null,sourceFocus=null;
  const safe=(x)=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const titulo=(s)=>String(s||'').toLowerCase().replace(/(^|\s)(\S)/g,(m,a,b)=>a+b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E|Na|No|Nas|Nos|Em)\b/g,w=>w.toLowerCase());
  async function pub(acao,dados){
    const r=await fetch(API,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({acao},dados||{}))});
    let d;try{d=await r.json()}catch{d={mensagem:'Resposta inválida.'}}
    if(!r.ok){const e=new Error((d&&d.mensagem)||'O VerSan não respondeu agora.');e.status=r.status;throw e}
    return d;
  }
  function attach(html,cls){
    dismiss();
    sourceFocus=document.activeElement;
    overlay=document.createElement('div');
    overlay.id='av-os-overlay';overlay.className='av-os-overlay';
    overlay.innerHTML='<div class="av-os-dialog '+(cls||'')+'" role="dialog" aria-modal="true" aria-labelledby="av-os-title">'+html+'</div>';
    document.body.appendChild(overlay);
    document.body.classList.add('av-os-locked');
    const first=overlay.querySelector('[data-os-focus]')||overlay.querySelector('[data-os-close]');
    if(first)try{first.focus()}catch{}
  }
  function dismiss(){
    if(!overlay)return;
    overlay.remove();overlay=null;document.body.classList.remove('av-os-locked');
    try{sourceFocus?.focus()}catch{}
  }

  /* ------------------------------ aviso real da área logada ------------------------------ */
  const cdcKey=(cdc)=>'AVISO-RUA:'+String(cdc||'');
  const dataBR=(iso)=>{const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'/'+m[2]+'/'+m[1]:''};
  async function avisoRua(cdc){
    const key=cdcKey(cdc);
    if(closed.has(key)||typeof window.realApi!=='function')return;
    let d;
    try{d=await window.realApi('avisosRua',{})}catch{return}
    if(!d||!Array.isArray(d.avisos)||!d.avisos.length)return;
    if(!state.logged||String(state.current)!==String(cdc)||route()!=='painel'||overlay)return;
    const html='<div class="av-os-top"><span class="av-os-eyebrow">AVISO DE SERVIÇO NA SUA RUA</span><button type="button" data-os-close="aviso" class="av-os-x" aria-label="Fechar aviso">×</button></div>'+
      '<div class="av-os-hero-icon" aria-hidden="true">!</div>'+
      '<h2 id="av-os-title">Há '+(d.avisos.length>1?'serviços':'um serviço')+' da concessionária na sua rua</h2>'+
      '<p class="av-os-lead">'+(d.rua?'Em <b>'+safe(titulo(d.rua))+'</b>. ':'')+'Pode haver interrupção ou movimento de equipes enquanto o serviço acontece.</p>'+
      d.avisos.map(a=>'<div class="av-os-detail"><strong>'+safe(titulo(a.servico))+'<small>Protocolo '+safe(a.os)+(a.abertura?' · aberto em '+safe(dataBR(a.abertura)):'')+'</small></strong><span><i></i> '+safe(a.andamento)+'</span></div>').join('')+
      '<div class="av-os-actions"><button type="button" data-os-close="aviso" class="av-os-primary">Entendi</button></div>';
    attach(html,'av-os-warning');
    overlay.dataset.cdcKey=key;
  }

  /* ------------------------------ comunicar ocorrência ------------------------------ */
  function promo(){
    return '<section class="av-os-promo" aria-label="Comunicar problema na via pública">'+
       '<div class="av-os-promo-symbol" aria-hidden="true">📍</div>'+
       '<div class="av-os-promo-text"><span>ATENDIMENTO À COMUNIDADE</span><h2>Encontrou um problema na rua?</h2>'+
       '<p>Comunique um vazamento na rede de água ou de esgoto, ou um problema no calçamento depois de obra da concessionária. Não é necessário informar CDC.</p></div>'+
       '<button type="button" class="av-os-cta" data-os-open-public="1">Comunicar ocorrência <span aria-hidden="true">↗</span></button>'+
       '</section>';
  }
  const TIPOS=[
    {re:/esgoto/i,t:'Esgoto na rua',s:'Vazando, entupido ou com mau cheiro',ic:'💧'},
    {re:/paviment|recompos/i,t:'Calçamento após obra',s:'Buraco ou asfalto ruim depois de serviço',ic:'🚧'},
    {re:/vazamento|[aá]gua|rede/i,t:'Vazamento de água na rua',s:'Água saindo do chão ou do asfalto',ic:'💦'}
  ];
  const tipoDe=(srv)=>{const x=TIPOS.find(k=>k.re.test(srv.servico));return x?{t:x.t,s:x.s,ic:x.ic}:{t:titulo(srv.servico),s:'',ic:'📍'}};
  const f={servicos:null,idProduto:0,rua:null,ruas:[],busca:'',posicao:null,enviando:false,timer:null,seq:0};
  function fone(v){const d=String(v||'').replace(/\D/g,'').slice(0,11);if(d.length<3)return d;if(d.length<7)return '('+d.slice(0,2)+') '+d.slice(2);return '('+d.slice(0,2)+') '+d.slice(2,d.length-4)+'-'+d.slice(-4)}
  function nomeLogado(){const u=window.realANE&&window.realANE.user;return state.logged&&u&&typeof u.nome==='string'?titulo(u.nome):''}
  function tiposHtml(){
    if(!f.servicos)return '<p class="av-os-help">Carregando os tipos de ocorrência…</p>';
    if(!f.servicos.length)return '<p class="av-os-aviso">No momento não é possível comunicar ocorrências pela internet. Ligue para o atendimento.</p>';
    return '<div class="av-os-tipos" role="radiogroup" aria-label="Tipo de ocorrência">'+f.servicos.map(s=>{const k=tipoDe(s);const on=f.idProduto===s.id;
      return '<button type="button" role="radio" aria-checked="'+on+'" class="av-os-tipo'+(on?' on':'')+'" data-os-tipo="'+s.id+'"><span aria-hidden="true">'+k.ic+'</span><b>'+safe(k.t)+'</b>'+(k.s?'<small>'+safe(k.s)+'</small>':'')+'</button>'}).join('')+'</div>';
  }
  function ruaHtml(){
    if(f.rua)return '<div class="av-os-rua-ok"><span><b>'+safe(titulo(f.rua.logradouro))+'</b><small>'+safe(titulo(f.rua.bairro))+(f.rua.cidade?' · '+safe(titulo(f.rua.cidade)):'')+'</small></span><button type="button" data-os-trocar-rua="1">Trocar</button></div>';
    let lista='';
    if(f.busca.length>=3){
      lista=f.ruas===null?'<p class="av-os-help">Procurando…</p>':!f.ruas.length?'<p class="av-os-help">Nenhuma rua encontrada com esse nome na área atendida. Tente só uma parte do nome (ex.: “Flores”).</p>':
        '<div class="av-os-ruas" role="listbox" aria-label="Ruas encontradas">'+f.ruas.map((r,i)=>'<button type="button" role="option" data-os-rua="'+i+'"><b>'+safe(titulo(r.logradouro))+'</b><small>'+safe(titulo(r.bairro))+'</small></button>').join('')+'</div>';
    }
    return '<input id="av-os-busca" autocomplete="off" maxlength="80" placeholder="Digite o nome da rua (ex.: Flores)" value="'+safe(f.busca)+'"><div id="av-os-ruas-res">'+lista+'</div>';
  }
  function publicScreen(){
    f.idProduto=0;f.rua=null;f.ruas=[];f.busca='';f.posicao=null;f.enviando=false;
    const html='<div class="av-os-top"><span class="av-os-eyebrow">COMUNICAÇÃO DE OCORRÊNCIA</span><button type="button" data-os-close="public" class="av-os-x" aria-label="Fechar formulário">×</button></div>'+
      '<h2 id="av-os-title">O que está acontecendo?</h2>'+
      '<p class="av-os-lead">Conte o problema e o local. Se já houver atendimento aberto para ele nesta rua, juntamos o seu aviso e você recebe o mesmo protocolo.</p>'+
      '<form id="av-os-public-form" class="av-os-form" novalidate>'+
        '<span class="av-os-lbl">Tipo de ocorrência</span><div id="av-os-tipos-box">'+tiposHtml()+'</div>'+
        '<div class="av-os-loc-row"><span>Em que rua?</span><button type="button" data-os-locate="1">⌖ Enviar minha localização</button></div>'+
        '<div id="av-os-location-feedback" class="av-os-help" role="status">A localização é opcional e ajuda a equipe a achar o ponto exato.</div>'+
        '<div id="av-os-rua-box">'+ruaHtml()+'</div>'+
        '<label for="av-os-number">Número ou referência</label><input id="av-os-number" maxlength="120" placeholder="Ex.: em frente ao 250, esquina com a Rua Sete">'+
        '<label for="av-os-description">O que você está vendo (opcional)</label><textarea id="av-os-description" rows="2" maxlength="350" placeholder="Ex.: água correndo desde cedo pela sarjeta"></textarea>'+
        '<div class="av-os-fields"><div><label for="av-os-nome">Seu nome</label><input id="av-os-nome" maxlength="100" autocomplete="name" value="'+safe(nomeLogado())+'"></div>'+
        '<div><label for="av-os-tel">Telefone com DDD</label><input id="av-os-tel" maxlength="16" inputmode="tel" autocomplete="tel" placeholder="(83) 99999-0000"></div></div>'+
        '<p class="av-os-help av-os-erro" id="av-os-form-feedback" role="alert"></p>'+
        '<button type="submit" class="av-os-primary av-os-submit">Enviar ocorrência</button>'+
      '</form>';
    attach(html,'av-os-form-dialog');
    if(f.servicos===null||!f.servicos.length){
      pub('ocorrenciaServicos').then(d=>{f.servicos=(d.servicos||[]).map(s=>({id:Number(s.id),servico:String(s.servico)}))}).catch(()=>{f.servicos=[]}).finally(()=>{
        if(f.servicos.length===1)f.idProduto=f.servicos[0].id;
        const box=overlay?.querySelector('#av-os-tipos-box');if(box)box.innerHTML=tiposHtml();
      });
    }else if(f.servicos.length===1)f.idProduto=f.servicos[0].id;
  }
  function redesenhaRua(foco){
    const box=overlay?.querySelector('#av-os-rua-box');if(!box)return;
    if(foco&&!f.rua){const res=box.querySelector('#av-os-ruas-res');if(res){res.outerHTML=ruaHtml().replace(/^<input[^>]*>/,'');return}}
    box.innerHTML=ruaHtml();
    if(!f.rua){const i=box.querySelector('#av-os-busca');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}}
  }
  function buscarRua(v){
    f.busca=String(v||'').replace(/\s+/g,' ').trimStart().slice(0,80);
    clearTimeout(f.timer);
    if(f.busca.trim().length<3){f.ruas=[];redesenhaRua(true);return}
    f.ruas=null;redesenhaRua(true);
    const seq=++f.seq;
    f.timer=setTimeout(()=>{pub('ocorrenciaRuas',{busca:f.busca.trim()}).then(d=>{if(seq===f.seq){f.ruas=d.ruas||[];redesenhaRua(true)}}).catch(()=>{if(seq===f.seq){f.ruas=[];redesenhaRua(true)}})},350);
  }
  function locate(){
    const feedback=overlay?.querySelector('#av-os-location-feedback');
    if(!feedback)return;
    if(!navigator.geolocation){feedback.textContent='Este aparelho não informa a localização. Escolha a rua na lista.';return}
    feedback.textContent='Pedindo a localização ao navegador…';
    navigator.geolocation.getCurrentPosition(
      pos=>{f.posicao={latitude:pos.coords.latitude,longitude:pos.coords.longitude};if(feedback.isConnected)feedback.textContent='✓ Localização incluída. Escolha também a rua na lista.'},
      ()=>{f.posicao=null;if(feedback.isConnected)feedback.textContent='Não foi possível obter a localização. Escolha a rua na lista.'},
      {enableHighAccuracy:true,timeout:12000,maximumAge:60000}
    );
  }
  async function enviar(form){
    if(f.enviando)return;
    const out=form.querySelector('#av-os-form-feedback');
    const referencia=form.querySelector('#av-os-number').value.trim();
    const nome=form.querySelector('#av-os-nome').value.trim();
    const telefone=form.querySelector('#av-os-tel').value.replace(/\D/g,'');
    const observacao=form.querySelector('#av-os-description').value.trim();
    out.textContent='';
    if(!f.idProduto){out.textContent='Escolha o tipo de ocorrência.';return}
    if(!f.rua){out.textContent='Digite e escolha a rua na lista.';form.querySelector('#av-os-busca')?.focus();return}
    if(referencia.length<2){out.textContent='Informe o número ou uma referência do local.';form.querySelector('#av-os-number').focus();return}
    if(nome.length<3){out.textContent='Informe o seu nome.';form.querySelector('#av-os-nome').focus();return}
    if(telefone.length<10){out.textContent='Informe um telefone com DDD.';form.querySelector('#av-os-tel').focus();return}
    const btn=form.querySelector('.av-os-submit');
    f.enviando=true;btn.disabled=true;btn.textContent='Enviando…';
    try{
      const d=await pub('ocorrenciaRegistrar',Object.assign({idProduto:f.idProduto,idLogradouro:f.rua.idLogradouro,referencia,nome,telefone,observacao},f.posicao||{}));
      resultado(d);
    }catch(e){
      out.textContent=e.message||'Não foi possível registrar agora.';
      btn.disabled=false;btn.textContent='Enviar ocorrência';
    }finally{f.enviando=false}
  }
  function resultado(d){
    const html='<div class="av-os-top"><span class="av-os-eyebrow">COMUNICAÇÃO DE OCORRÊNCIA</span><button type="button" data-os-close="public" class="av-os-x" aria-label="Fechar">×</button></div>'+
      '<div class="av-os-ok-icon" aria-hidden="true">✓</div>'+
      '<h2 id="av-os-title">'+(d.existente?'Esse problema já está em atendimento':'Ocorrência registrada')+'</h2>'+
      '<p class="av-os-lead">'+(d.existente?'Já havia um atendimento aberto para isso nesta rua. Juntamos o seu aviso a ele.':'Obrigado por avisar. A equipe vai avaliar e ir ao local.')+'</p>'+
      '<div class="av-os-protocolo"><small>Protocolo</small><b>'+safe(d.protocolo)+'</b><span>'+safe(titulo(d.servico||''))+'</span></div>'+
      '<p class="av-os-help">Guarde este número. Se precisar, informe-o ao atendimento.</p>'+
      '<div class="av-os-actions"><button type="button" data-os-close="public" class="av-os-primary" data-os-focus="1">Concluir</button></div>';
    attach(html,'av-os-ok');
  }

  document.addEventListener('click',e=>{
    const close=e.target.closest?.('[data-os-close]');
    if(close&&overlay?.contains(close)){
      const key=overlay.dataset.cdcKey;
      if(key)closed.add(key);
      dismiss();return;
    }
    if(e.target.closest?.('[data-os-open-public]')){publicScreen();return}
    if(!overlay)return;
    if(e.target.closest?.('[data-os-locate]')){locate();return}
    const tipo=e.target.closest?.('[data-os-tipo]');
    if(tipo&&overlay.contains(tipo)){f.idProduto=Number(tipo.dataset.osTipo);const fb=overlay.querySelector('#av-os-form-feedback');if(fb)fb.textContent='';const box=overlay.querySelector('#av-os-tipos-box');if(box)box.innerHTML=tiposHtml();return}
    const rua=e.target.closest?.('[data-os-rua]');
    if(rua&&overlay.contains(rua)){f.rua=(f.ruas||[])[Number(rua.dataset.osRua)]||null;redesenhaRua();overlay.querySelector('#av-os-number')?.focus();return}
    if(e.target.closest?.('[data-os-trocar-rua]')){f.rua=null;redesenhaRua();return}
  });
  document.addEventListener('input',e=>{
    if(!overlay||!overlay.contains(e.target))return;
    if(e.target.id==='av-os-busca')buscarRua(e.target.value);
    if(e.target.id==='av-os-tel'){const v=fone(e.target.value);if(v!==e.target.value)e.target.value=v}
  });
  document.addEventListener('submit',e=>{
    if(e.target&&e.target.id==='av-os-public-form'){e.preventDefault();enviar(e.target)}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overlay){const key=overlay.dataset.cdcKey;if(key)closed.add(key);dismiss()}});

  const home=publicHome;
  publicHome=function(){const markup=home.apply(this,arguments);return markup.replace('</main>',promo()+'</main>')};
  const publicCatalog=publicServices;
  publicServices=function(){const markup=publicCatalog.apply(this,arguments);return markup.replace('</main>',promo()+'</main>')};
  // depois do login: o mesmo convite no catálogo de serviços
  if(typeof servicesPage==='function'){
    const logado=servicesPage;
    servicesPage=function(){const markup=logado.apply(this,arguments);return typeof markup==='string'?markup+promo():markup};
  }
  const activate=window.realANEActivate;
  if(typeof activate==='function'){
    window.realANEActivate=function(data){
      const result=activate.apply(this,arguments);
      setTimeout(()=>{if(state.logged&&route()==='painel'&&state.current)avisoRua(state.current)},400);
      return result;
    };
  }
  const select=pickProperty;
  pickProperty=async function(cdc){
    const result=await select.apply(this,arguments);
    if(state.logged&&String(state.current)===String(cdc)&&route()==='painel')setTimeout(()=>avisoRua(cdc),200);
    return result;
  };
  const previousLogout=logOut;
  logOut=async function(){
    closed.clear();f.posicao=null;dismiss();
    return previousLogout.apply(this,arguments);
  };
  // O login chega por scripts carregados depois deste: confere o aviso da rua uma vez por imóvel, no painel.
  const conferidos=new Set();
  setInterval(()=>{
    try{
      if(!state.logged||route()!=='painel'||!state.current||overlay||document.getElementById('av-os-intro-overlay'))return;
      const k=String(state.current);
      if(conferidos.has(k))return;
      conferidos.add(k);avisoRua(k);
    }catch{}
  },1200);
  const sairAntes=logOut;
  logOut=async function(){conferidos.clear();return sairAntes.apply(this,arguments)};
  window.avOSPreview={openPublic:publicScreen,avisoRua:()=>avisoRua(state.current)};
  if(!state.logged&&route()==='inicio')render();
})();
