'use strict';
/* SELETOR DE COMBUSTÍVEL do C172 (LEFT / BOTH / RIGHT), portado do projeto antigo.
   P.fuel continua sendo o total (0..1); aqui ele é dividido em dois tanques (l + r = total).
   Controles: botões na tela e toque no seletor 3D dentro do cockpit. */
(function () {
  const SEL = ['left', 'both', 'right'], NAME = { left: 'LEFT', both: 'BOTH', right: 'RIGHT' };
  let sel = 'both', l = 0.5, r = 0.5, knob = null, plate = null, bar = null;
  const piston = () => (window.DFS_CURRENT_AIRCRAFT || 'c172') !== 'pa46';

  /* mudanças feitas por fora (abastecimento, plano de voo, estado salvo) */
  function sync(P) {
    let d = P.fuel - (l + r);
    if (Math.abs(d) < 1e-9) return;
    if (d > 0) {   // abastece primeiro o tanque mais vazio
      const gap = Math.min(d, Math.abs(l - r));
      if (l < r) l += gap; else r += gap;
      d -= gap; l += d / 2; r += d / 2;
    } else {
      const k = l + r > 0 ? Math.max(0, P.fuel) / (l + r) : 0;
      l *= k; r *= k;
    }
  }
  const available = () => (sel === 'left' ? l : sel === 'right' ? r : l + r);
  function has(P) {
    if (!piston()) return P.fuel > 0;
    sync(P); return available() > 1e-7;
  }
  function burn(P, amount) {
    if (!piston()) { P.fuel = Math.max(0, P.fuel - amount); return; }
    sync(P);
    const used = Math.min(amount, available());
    if (used <= 0) return;
    if (sel === 'left') l -= used;
    else if (sel === 'right') r -= used;
    else { const k = 1 - used / (l + r); l *= k; r *= k; }
    P.fuel = Math.max(0, l + r);
  }
  function set(s) {
    if (!SEL.includes(s) || !piston()) return false;
    sel = s; paint();
    if (typeof toast === 'function') toast('Combustível: ' + NAME[s], 2);
    return true;
  }
  const cycle = () => set(SEL[(SEL.indexOf(sel) + 1) % SEL.length]);
  const levels = (P) => { sync(P); return { sel, left: l * 2, right: r * 2 }; };

  function paint() {
    if (knob) knob.rotation.z = { left: Math.PI / 2, both: 0, right: -Math.PI / 2 }[sel];
    if (bar) bar.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.s === sel;
      b.style.background = on ? '#2f7d46' : 'rgba(58,64,72,.6)';
      b.setAttribute('aria-pressed', String(on));
    });
  }

  /* ----- botões na tela ----- */
  function buildBar() {
    bar = document.createElement('div');
    bar.id = 'fuelSelBar';
    bar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 58px);z-index:14;display:none;gap:2px';
    for (const s of SEL) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.s = s;
      b.style.cssText = 'min-width:56px;height:30px;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:6px;font:700 10px system-ui,sans-serif;touch-action:manipulation';
      b.addEventListener('click', () => set(s));
      bar.appendChild(b);
    }
    document.body.appendChild(bar);
    paint();
    setInterval(() => {
      const show = piston() && typeof state !== 'undefined' && state === 'play';
      bar.style.display = show ? 'flex' : 'none';
      if (!show || typeof P === 'undefined') return;
      const v = levels(P), pct = (x) => Math.round(x * 100) + '%';
      const txt = { left: 'L ' + pct(v.left), both: 'BOTH', right: 'R ' + pct(v.right) };
      bar.querySelectorAll('button').forEach((b) => { b.textContent = txt[b.dataset.s]; });
    }, 300);
  }

  /* ----- seletor 3D no cockpit ----- */
  function install(ctx) {
    const { root, interior, Gp, S } = ctx;
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    g.fillStyle = '#15181d'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#d33'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 246);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 30px sans-serif';
    g.fillText('BOTH', 128, 42); g.fillText('L', 30, 138); g.fillText('R', 226, 138); g.fillText('FUEL', 128, 232);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    plate = new THREE.Mesh(new THREE.PlaneGeometry(0.11 * S, 0.11 * S),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    plate.name = 'seletor_combustivel';
    plate.position.copy(Gp(0.47, 1.69, 0.75));
    knob = new THREE.Group(); knob.position.z = 0.006;
    const handle = new THREE.Mesh(new THREE.PlaneGeometry(0.016 * S, 0.05 * S),
      new THREE.MeshBasicMaterial({ color: 0xe33b2e, toneMapped: false }));
    handle.position.y = 0.016 * S;
    knob.add(handle); plate.add(knob); root.add(plate);
    interior.push(plate, handle);
    paint();
  }

  /* toque curto (sem arrastar) sobre o seletor: passa para a próxima posição */
  function listen(canvas) {
    const ray = new THREE.Raycaster(), p = new THREE.Vector2();
    let down = null;
    canvas.addEventListener('pointerdown', (e) => { if (!e.isPrimary) down = null; }, true);   // pinça não é toque
    canvas.addEventListener('pointerdown', (e) => { if (e.isPrimary) down = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', (e) => {
      const d = down; down = null;
      if (!d || d.id !== e.pointerId || !plate || typeof camMode === 'undefined' || camMode !== 'cockpit') return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
      const b = canvas.getBoundingClientRect();
      p.set((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      ray.setFromCamera(p, camera);
      if (ray.intersectObject(plate, true).length) cycle();
    });
  }

  window.DFS_FUEL = { has, burn, set, cycle, levels, install };
  if (typeof document !== 'undefined' && document.body) {
    buildBar();
    const c = document.getElementById('scene');
    if (c) listen(c);
  }
})();
