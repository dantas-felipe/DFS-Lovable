/* Nova tela de início: fundo em tela cheia, chamada curta e três modos de voo.
   Foto opcional de fundo: assets/inicio.jpg (um print do próprio jogo). */
(function () {
  const start = document.getElementById('start'), free = document.getElementById('startBtn');
  if (!start || !free) return;
  const css = document.createElement('style');
  css.textContent = `
  #start .hm-bg{background:linear-gradient(90deg,rgba(4,10,18,.88),rgba(4,10,18,.35) 48%,rgba(4,10,18,.1)),url(assets/inicio.jpg) center/cover,linear-gradient(180deg,#0b2546 0%,#3f79b5 52%,#e6b877 66%,#5b4a30 67%,#1d1a12 100%)!important;opacity:1!important}
  #start .hm-title{margin:0 0 10px;font:800 clamp(20px,6.5vh,38px)/1.05 system-ui,sans-serif;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.5)}
  #start .hm-title em{color:#ffc247}
  #start .hm-card{background:rgba(8,18,32,.72);border:1px solid rgba(255,255,255,.14);border-radius:14px;backdrop-filter:blur(8px)}
  #start #startBtn{background:linear-gradient(90deg,#f0a020,#ffc247);color:#17110a;border:0}
  #start #startBtn *{color:#17110a;stroke:#17110a}
  #start #startBtn svg *{fill:none}
  /* os três modos precisam caber entre o logo e o rodapé sem cortar o texto */
  #start .hm-logo img{height:max(48px,calc(19 * var(--u)))}
  #start .hm-left{gap:calc(2 * var(--u))}
  #start .hm-title{margin:0;font-size:clamp(20px,5.5vh,36px)}
  #start .hm-card{flex:none;height:auto;min-height:max(46px,calc(12 * var(--u)));padding-top:6px;padding-bottom:6px}
  #start .hm-card .hm-t{white-space:normal}
  #start .hm-card:not(.hm-free) .hm-t{font-size:max(12px,calc(3.1 * var(--u)))}`;
  document.head.appendChild(css);

  const title = document.createElement('h1');
  title.className = 'hm-title';
  title.innerHTML = 'Prepare sua <em>decolagem.</em>';
  free.before(title);
  free.querySelector('.hm-t').textContent = 'Voo livre';

  const multi = start.querySelector('.hm-multi');
  const card = (name, sub, soon) => {
    const el = multi.cloneNode(true);
    el.classList.remove('hm-multi');
    el.querySelector('.hm-t').textContent = name;
    el.querySelector('.hm-s').textContent = sub;
    if (!soon) { el.removeAttribute('aria-disabled'); el.querySelector('.hm-soon').remove(); }
    multi.before(el);
    return el;
  };
  const plan = card('Plano de voo', 'Origem, destino e combustível', false);
  plan.setAttribute('role', 'button');
  plan.tabIndex = 0;
  plan.style.cursor = 'pointer';
  plan.addEventListener('click', () => {
    if (free.disabled || !(window.BR && BR.openPlan)) return;
    free.click();
    BR.openPlan();
  });
  card('Desafio de pouso', 'Final, vento e nota do toque', true);
  multi.remove();
})();
