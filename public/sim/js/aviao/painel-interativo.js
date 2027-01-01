'use strict';
/* PAINEL INTERATIVO: luz do painel e dos botões, lupa do cockpit e toque nos mostradores para ampliar. */
(function () {
  const NIVEL = [0, 0.35, 0.7, 1], NOME = ['desligada', 'fraca', 'média', 'forte'];
  let nivel = 0, lupa = false, menuLuzes = false, aberto = null, timer = 0, root = null, mostradores = [], botoes = [];
  const luz = new THREE.PointLight(0xffc98a, 0, 2.5);   // sempre na cena (intensidade 0) para não recompilar materiais
  scene.add(luz);
  const frente = new THREE.Vector3();

  const css = document.createElement('style');
  css.textContent = `
  #pnBar{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 6px);transform:translateX(-50%);display:none;z-index:40}
  #pnBar button{min-width:76px;min-height:40px;border-radius:8px;border:1px solid #ffffff33;background:#090e16e8;color:#e9f2ff;font:600 13px sans-serif;padding:0 12px}
  #pnBar button[aria-pressed=true]{border-color:#ffb347;color:#ffcf8a;box-shadow:0 0 10px #ff9a2a99}
  #pnMenu{display:none;position:absolute;top:46px;left:50%;transform:translateX(-50%);min-width:176px;padding:7px;gap:6px;flex-direction:column;border:1px solid #ffffff2b;border-radius:10px;background:#090e16ed;box-shadow:0 8px 24px #0009}
  #pnMenu.open{display:flex}
  #pnMenu button{width:100%;text-align:left}
  body.pn-luz button{text-shadow:0 0 6px #ffb347}
  #pnZoom{position:fixed;inset:0;display:none;place-items:center;background:#000b;z-index:60}
  #pnZoom canvas{max-width:92vw;max-height:80vh;border-radius:12px}`;
  document.head.appendChild(css);
  const bar = document.createElement('div'); bar.id = 'pnBar';
  bar.innerHTML = '<button id="pnLightsToggle" type="button" aria-expanded="false">Luzes ▾</button><div id="pnMenu"><button id="pnPanelLight" type="button" aria-pressed="false">Iluminação do painel</button><button id="pnCockpitZoom" type="button" aria-pressed="false">Zoom do cockpit</button></div>';
  const zoom = document.createElement('div'); zoom.id = 'pnZoom';
  const tela = document.createElement('canvas'); zoom.appendChild(tela);
  document.body.append(bar, zoom);
  const bLuz = bar.querySelector('#pnLightsToggle');
  const menu = bar.querySelector('#pnMenu');
  const bPanelLight = bar.querySelector('#pnPanelLight');
  const bCockpitZoom = bar.querySelector('#pnCockpitZoom');

  function setLuz(n) {
    nivel = n; bPanelLight.setAttribute('aria-pressed', n > 0); bPanelLight.textContent = n ? 'Iluminação do painel · ' + NOME[n] : 'Iluminação do painel';
    document.body.classList.toggle('pn-luz', n > 0);
    botoes.forEach((m) => { m.emissive.setHex(0xff8a20); m.emissiveIntensity = NIVEL[n] * 0.6; });
    if (typeof toast === 'function') toast('Luz do painel: ' + NOME[n], 2);
  }
  function setLupa(v) {
    lupa = v; bCockpitZoom.setAttribute('aria-pressed', v);
    camera.zoom = v ? 1.8 : 1; camera.updateProjectionMatrix();
  }
  bLuz.onclick = () => {
    menuLuzes = !menuLuzes;
    menu.classList.toggle('open', menuLuzes);
    bLuz.setAttribute('aria-expanded', menuLuzes);
  };
  bPanelLight.onclick = () => setLuz((nivel + 1) % 4);
  bCockpitZoom.onclick = () => setLupa(!lupa);
  document.addEventListener('pointerdown', (e) => {
    if (!bar.contains(e.target) && menuLuzes) {
      menuLuzes = false; menu.classList.remove('open'); bLuz.setAttribute('aria-expanded', 'false');
    }
  });

  /* reúne mostradores (C172 e King Air) e peças que são botões/chaves */
  function varrer() {
    if (!AV.root) return;
    if (root !== AV.root) { root = AV.root; botoes = []; }
    const mats = new Set(Object.values(AV.gauges || {}).map((g) => g.mat));
    mostradores = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (mats.has(o.material) || o.name.startsWith('ckg_')) mostradores.push(o);
      let p = o, botao = false;
      while (p && p !== root && !botao) { botao = /Dynamic_Switch|^cksw|^ck(flap|gear)$/.test(p.name); p = p.parent; }
      if (botao && !o.userData.pnLuz && o.material && o.material.emissive) {
        o.material = o.material.clone(); o.userData.pnLuz = true; botoes.push(o.material);
        o.material.emissive.setHex(0xff8a20); o.material.emissiveIntensity = NIVEL[nivel] * 0.6;
      }
    });
  }

  /* ajusta o brilho logo antes de desenhar (o ciclo dia/noite escreve a cor a cada quadro) */
  const desenhar = renderer.render.bind(renderer);
  renderer.render = (s, c) => {
    if (s === scene) {
      const dentro = camMode === 'cockpit';
      luz.intensity = dentro ? NIVEL[nivel] * 0.8 : 0;
      if (dentro) {
        camera.getWorldDirection(frente);
        luz.position.copy(camera.position).addScaledVector(frente, 0.35);
        if (nivel) mostradores.forEach((m) => m.material.color.setRGB(1, 1 - 0.1 * NIVEL[nivel], 1 - 0.25 * NIVEL[nivel]));
      }
    }
    desenhar(s, c);
  };

  /* toque num mostrador: abre ampliado e ao vivo; toque de novo: fecha */
  function fechar() { aberto = null; clearInterval(timer); zoom.style.display = 'none'; }
  function pintar() {
    const img = aberto && aberto.material.map && aberto.material.map.image;
    if (!img || camMode !== 'cockpit') return fechar();
    if (tela.width !== img.width || tela.height !== img.height) { tela.width = img.width; tela.height = img.height; }
    const g = tela.getContext('2d'); g.fillStyle = '#05070a'; g.fillRect(0, 0, tela.width, tela.height); g.drawImage(img, 0, 0);
    const k = Math.min(innerWidth * 0.92 / img.width, innerHeight * 0.8 / img.height);
    tela.style.width = img.width * k + 'px'; tela.style.height = img.height * k + 'px';
  }
  zoom.onclick = fechar;
  const ray = new THREE.Raycaster(), ponto = new THREE.Vector2();
  let ini = null;
  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { ini = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  cv.addEventListener('pointerup', (e) => {
    const d = ini; ini = null;
    if (!d || camMode !== 'cockpit' || performance.now() - d.t > 500 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
    const b = cv.getBoundingClientRect();
    ponto.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
    ray.setFromCamera(ponto, camera);
    const hit = ray.intersectObjects(mostradores.filter((m) => m.visible), false)[0];
    if (!hit) return;
    aberto = hit.object; zoom.style.display = 'grid'; pintar(); timer = setInterval(pintar, 100);
  });

  setInterval(() => {
    const dentro = state === 'play' && camMode === 'cockpit';
    bar.style.display = dentro ? 'flex' : 'none';
    if (!dentro && lupa) setLupa(false);
    if (!dentro && menuLuzes) { menuLuzes = false; menu.classList.remove('open'); bLuz.setAttribute('aria-expanded', 'false'); }
    if (dentro) varrer();
  }, 500);
})();
