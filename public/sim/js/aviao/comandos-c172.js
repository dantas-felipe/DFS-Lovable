/* Comandos clicáveis do C172: peças Dynamic_Switch_00x do interior original.
   Identificação estimada pela posição no modelo; para trocar, mude o número abaixo. */
(function () {
  const IDS = { master: 1, key: 3, thr: 5, mix: 6, flaps: 7 };
  const ctl = {}, v = new THREE.Vector3(), c = new THREE.Vector3();
  let drag = null;
  function build() {
    const root = AV.root;
    if (!root || !window.DFS_ENGINE_CTL || !DFS_ENGINE_CTL.available()) return false;
    const found = {};
    root.traverse((o) => { const m = o.isMesh && /Dynamic_Switch_00(\d)/.exec(o.name); if (m) found[m[1]] = o; });
    root.updateMatrixWorld(true);
    for (const [name, n] of Object.entries(IDS)) {
      const o = found[n];
      if (!o || (ctl[name] && ctl[name].o === o)) continue;
      const g = new THREE.Group();
      root.worldToLocal(new THREE.Box3().setFromObject(o).getCenter(g.position));
      root.add(g); g.updateMatrixWorld(true); g.attach(o);
      ctl[name] = { g, o, z: g.position.z, y: g.position.y };
    }
    return true;
  }
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    let best = null, bd = 38;   // raio de toque em pixels
    for (const [name, k] of Object.entries(ctl)) {
      k.g.getWorldPosition(v);
      if (v.distanceTo(camera.getWorldPosition(c)) > 1.6) continue;   // só de dentro do cockpit
      v.project(camera);
      if (v.z > 1) continue;
      const d = Math.hypot(e.clientX - r.left - (v.x + 1) / 2 * r.width, e.clientY - r.top - (1 - v.y) / 2 * r.height);
      if (d < bd) { bd = d; best = name; }
    }
    return best;
  }
  function tap(name) {
    if (name === 'master' && window.DFS_SYS && DFS_SYS.state) DFS_SYS.state.bat = !DFS_SYS.state.bat;
    if (name === 'flaps') { P.flapSel = (P.flapSel + 1) % 4; toast('Flaps: posição ' + P.flapSel); }
  }
  // chave: dois toques (R, L) e, no terceiro, SEGURE em START até o motor pegar
  let step = 0, hold = null, spawn = null;
  function keyPress(id) {
    if (P.engine === 'on') { toggleEngine(); step = 0; return; }
    if (step < 2) { step++; DFS_ENGINE_CTL.setMag(step === 1 ? 'r' : 'l'); return; }
    DFS_ENGINE_CTL.setMag('both'); toggleEngine(); hold = id; toast('Segure até o motor pegar');
  }
  function keyRelease(e) {
    if (e.pointerId !== hold) return;
    hold = null;
    if (P.engine === 'starting') { P.engine = 'off'; P.starter = 0; toast('Partida interrompida — segure por mais tempo'); }
  }
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, keyRelease, true);

  addEventListener('pointerdown', (e) => {
    if (e.target !== renderer.domElement) return;
    const name = pick(e);
    if (!name) return;
    e.stopPropagation(); e.preventDefault();
    if (name === 'thr' || name === 'mix') drag = { name, id: e.pointerId, y: e.clientY, val: name === 'thr' ? P.thr : P.mix };
    else if (name === 'key') keyPress(e.pointerId);
    else tap(name);
  }, true);
  addEventListener('pointermove', (e) => {   // manete e mistura: arraste para cima (empurrar) ou para baixo (puxar)
    if (!drag || e.pointerId !== drag.id) return;
    e.stopPropagation();
    const val = Math.min(1, Math.max(0, drag.val + (drag.y - e.clientY) / 160));
    if (drag.name === 'thr') P.thr = val; else DFS_ENGINE_CTL.setMix(val);
  }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (drag && e.pointerId === drag.id) drag = null; }, true);
  // dois toques na tela centralizam a câmera
  let last = { t: 0, x: 0, y: 0 };
  renderer.domElement.addEventListener('pointerdown', (e) => {
    const t = performance.now();
    if (e.isPrimary && t - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40) {
      look.yaw = 0; look.pitch = 0; orbit.yaw = 0; orbit.pitch = 0.25;
      last.t = 0;
    } else if (e.isPrimary) last = { t, x: e.clientX, y: e.clientY };
  });
  setInterval(build, 1500);
  (function animate() {
    requestAnimationFrame(animate);
    const k = ctl;
    if (k.thr) k.thr.g.position.z = k.thr.z + (1 - P.thr) * 0.06;
    if (k.mix) k.mix.g.position.z = k.mix.z + (1 - P.mix) * 0.06;
    if (k.flaps) k.flaps.g.position.y = k.flaps.y - (P.flapDeg || 0) / 30 * 0.04;
    if (k.master) k.master.g.rotation.x = window.DFS_SYS && DFS_SYS.state && DFS_SYS.state.bat ? 0 : 0.35;
    if (k.key) {
      if (window.DFS_SPAWN !== spawn && P.engine === 'off') { spawn = window.DFS_SPAWN; step = 0; }
      if (P.engine === 'on') step = 0;
      const want = P.engine === 'starting' ? 4 : P.engine === 'on' ? 3 : step;
      k.key.g.rotation.z += (-want * 0.55 - k.key.g.rotation.z) * 0.25;
    }
  })();
})();
