/* Comandos clicáveis do C172: peças Dynamic_Switch_00x do interior original.
   Identificação estimada pela posição no modelo; para trocar, mude o número abaixo. */
(function () {
  const IDS = { master: 1, key: 3, thr: 5, mix: 6, flaps: 7 };
  const POS = ['off', 'r', 'l', 'both'];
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
    if (name === 'key') {   // OFF → R → L → BOTH → START
      if (P.mag === 'both' && P.engine === 'off') { ctl.key.start = performance.now() + 900; toggleEngine(); }
      else DFS_ENGINE_CTL.setMag(POS[(POS.indexOf(P.mag) + 1) % 4]);
    }
  }
  addEventListener('pointerdown', (e) => {
    if (e.target !== renderer.domElement) return;
    const name = pick(e);
    if (!name) return;
    e.stopPropagation(); e.preventDefault();
    if (name === 'thr' || name === 'mix') drag = { name, id: e.pointerId, y: e.clientY, val: name === 'thr' ? P.thr : P.mix };
    else tap(name);
  }, true);
  addEventListener('pointermove', (e) => {   // manete e mistura: arraste para cima (empurrar) ou para baixo (puxar)
    if (!drag || e.pointerId !== drag.id) return;
    e.stopPropagation();
    const val = Math.min(1, Math.max(0, drag.val + (drag.y - e.clientY) / 160));
    if (drag.name === 'thr') P.thr = val; else DFS_ENGINE_CTL.setMix(val);
  }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (drag && e.pointerId === drag.id) drag = null; }, true);
  setInterval(build, 1500);
  (function animate() {
    requestAnimationFrame(animate);
    const k = ctl;
    if (k.thr) k.thr.g.position.z = k.thr.z + (1 - P.thr) * 0.06;
    if (k.mix) k.mix.g.position.z = k.mix.z + (1 - P.mix) * 0.06;
    if (k.flaps) k.flaps.g.position.y = k.flaps.y - (P.flapDeg || 0) / 30 * 0.04;
    if (k.master) k.master.g.rotation.x = window.DFS_SYS && DFS_SYS.state && DFS_SYS.state.bat ? 0 : 0.35;
    if (k.key) {
      const want = performance.now() < (k.key.start || 0) ? 4 : Math.max(0, POS.indexOf(P.mag));
      k.key.g.rotation.z += (-want * 0.55 - k.key.g.rotation.z) * 0.25;
    }
  })();
})();
