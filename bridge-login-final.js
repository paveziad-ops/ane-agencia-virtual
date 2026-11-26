'use strict';
(function(){
  // 26/11/2026 · Login refeito no molde da página inicial: mesma faixa azul (public-hero), texto à esquerda e o cartão de login
  // à direita, no formato do cartão "Acesso rápido". Sai o logo grande repetido, a gota, os triângulos e a faixa diagonal.
  // O cabeçalho é montado na hora (com "Segunda via" no menu) e o botão Entrar fica marcado como a página atual.
  function headerLogin(){
    let html=header().replace(/<span class="demo-label">[\s\S]*?<\/span>/,'');
    html=html.replace(/<button type="button" class="btn ([^"]*)" onclick="startLogin\(\)">/,
      '<button type="button" class="btn $1" onclick="startLogin()" aria-current="page" data-atual="1">');
    return html;
  }
  authPage=function(){
    const err=window.realANE?.error?'<div class="auth-final-error" role="alert">'+esc(window.realANE.error)+'</div>':'';
    const loading=Boolean(window.realANE?.busy);
    const personIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2.1a7 7 0 0 1 14 0V20"/></svg>';
    const lockIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 15v2"/></svg>';
    const eyeIcon='<svg class="eye-open" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12S5.5 6 12 6s10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="3"/></svg><svg class="eye-closed" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6.5 0 10 6 10 6a16 16 0 0 1-3.1 3.6M6 8c-2.7 1.8-4 4-4 4s3.5 6 10 6c1.9 0 3.5-.5 4.8-1.1M10 10a3 3 0 0 0 4 4"/></svg>';
    const itens=[
      ['receipt','Contas em aberto e pagas, com segunda via e Pix'],
      ['bars','Histórico de consumo de cada imóvel'],
      ['wrench','Pedidos de serviço e o andamento de cada um']
    ];
    return headerLogin()+
      '<main class="auth-final-page"><section class="public-hero auth-final-hero-band"><div class="container hero-grid">'+
      '<div class="hero-copy auth-final-copy"><div class="eyebrow">ÁREA DO CLIENTE</div>'+
      '<h1>Entre para ver<br><em>seus imóveis.</em></h1>'+
      '<p>Com o CPF ou CNPJ do titular, você encontra todos os imóveis ligados ao seu nome.</p>'+
      '<ul class="auth-final-lista">'+itens.map(i=>'<li>'+icon(i[0],'sm')+'<span>'+i[1]+'</span></li>').join('')+'</ul></div>'+
      '<section class="auth-final-card" aria-labelledby="auth-final-title">'+
      '<div class="auth-final-kicker kicker">ENTRAR</div>'+
      '<h2 id="auth-final-title">Acesse sua conta</h2>'+
      '<p class="auth-final-intro">Use o CPF ou CNPJ do titular e a senha da Agência Virtual.</p>'+
      '<form onsubmit="realANELogin(event)" class="auth-final-form">'+
      '<label for="cpf">CPF ou CNPJ</label>'+
      '<div class="auth-final-input-row">'+personIcon+
      '<input id="cpf" name="documento" type="text" inputmode="numeric" autocomplete="username" maxlength="18" placeholder="000.000.000-00" oninput="realANEFormatDocumento(this)" required>'+
      '</div>'+
      '<label for="senha">Senha</label>'+
      '<div class="auth-final-input-row">'+lockIcon+
      '<input id="senha" name="senha" type="password" placeholder="Sua senha" autocomplete="current-password" required>'+
      '<button type="button" class="auth-final-eye" aria-label="Mostrar senha" aria-pressed="false" onclick="realANEToggleSenha(this)">'+eyeIcon+'</button></div>'+
      '<div class="auth-final-links">'+
      '<button type="button" class="auth-final-link" onclick="realANEAuthHelp(&quot;recuperar&quot;)">Esqueci minha senha</button>'+
      '<button type="button" class="auth-final-link" onclick="realANEAuthHelp(&quot;primeiro&quot;)">Primeiro acesso</button>'+
      '</div>'+
      '<div class="auth-final-help" id="auth-final-help" hidden role="status" aria-live="polite"></div>'+
      err+
      '<button type="submit" id="realANEButton" class="auth-final-submit" '+(loading?'disabled':'')+'>'+
      (loading?'Entrando...':'Entrar '+icon('arrow','sm'))+'</button>'+
      '</form>'+
      '<div class="auth-final-segunda">'+icon('receipt','sm')+'<span>Só quer a segunda via? <a href="#inicio" onclick="return openPublicInvoice(event)">Consulte pela matrícula, sem login</a></span></div>'+
      '</section></div></section></main>'+footer()+bottom();
  };
  window.realANEToggleSenha=function(button){
    const input=document.getElementById('senha');
    if(!input)return;
    const visible=input.type==='password';
    input.type=visible?'text':'password';
    button.setAttribute('aria-pressed',visible?'true':'false');
    button.setAttribute('aria-label',visible?'Ocultar senha':'Mostrar senha');
  };
  window.realANEFormatDocumento=function(input){
    const before=String(input.value||'');
    const digits=before.replace(/\D/g,'').slice(0,14);
    let formatted;
    if(digits.length<=11){
      formatted=digits.replace(/^(\d{3})(\d)/,'$1.$2')
        .replace(/^(\d{3})\.(\d{3})(\d)/,'$1.$2.$3')
        .replace(/\.(\d{3})(\d)/,'.$1-$2');
    }else{
      formatted=digits.replace(/^(\d{2})(\d)/,'$1.$2')
        .replace(/^(\d{2})\.(\d{3})(\d)/,'$1.$2.$3')
        .replace(/\.(\d{3})(\d)/,'.$1/$2')
        .replace(/(\d{4})(\d)/,'$1-$2');
    }
    if(input.value!==formatted)input.value=formatted;
  };
  window.realANEAuthHelp=function(kind){
    const box=document.getElementById('auth-final-help');
    if(!box)return;
    box.textContent=kind==='recuperar'?
      'A recuperação de senha ainda não está disponível neste canal. Para orientações, procure os canais oficiais de atendimento.':
      'No primeiro acesso, use o CPF ou CNPJ do titular e a senha inicial: os quatro últimos dígitos do documento. Depois clique em Entrar.';
    box.hidden=false;
  };
  // Redesenha depois que todos os scripts carregaram (antes, o login abria com o cabeçalho e o rodapé antigos, sem "Segunda via").
  function redesenhar(){ if(route()==='entrar' && !state.logged)render(); }
  // Scripts "defer" rodam com readyState 'interactive' e antes do DOMContentLoaded: esperar por ele.
  if(document.readyState==='complete')redesenhar(); else document.addEventListener('DOMContentLoaded',redesenhar);
})();