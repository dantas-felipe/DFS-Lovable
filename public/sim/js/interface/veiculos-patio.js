/* =========================================================================
   DFS — veículos de pátio (modelos do FlightGear, GPL-2.0: assets/vehicles/)
   - Fonte externa (GPU): aparece com SYSTEMS > EXT PWR, avião parado e motor não ligado.
   - Trem de bagagem: durante a carga/descarga do ERJ 145 e do ATR 72, na porta do bagageiro.
   - Bombeiros: após um acidente perto de um aeródromo, o caminhão vai até o local.
   Os modelos só são baixados no primeiro uso. Não altera os arquivos originais (usa wrappers).
   ========================================================================= */
(function () {
  const DIR = 'assets/vehicles/', PI = Math.PI;
  const FIRE_RANGE = 2500, FIRE_FROM = 100, FIRE_STOP = 14, FIRE_SPEED = 14;

  /* ---------- carregamento sob demanda ---------- */
  const veic = {};
  const mats = [];
  function get(nome, montar) {
    let v = veic[nome]; if (v) return v;
    v = veic[nome] = new THREE.Group(); v.visible = false; scene.add(v);
    new GLTFLoader().loadAsync(DIR + nome + '.glb').then((g) => {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const m = o.material; if (m.map && !mats.includes(m)) { m.emissiveMap = m.map; m.emissive.set(0xffffff); m.emissiveIntensity = 0; mats.push(m); }
      });
      v.add(g.scene); if (montar) montar(g.scene, v);
    }).catch((e) => console.warn('[veículos] ' + nome + ' não carregou', e));
    return v;
  }

  /* ---------- medidas do avião atual (referencial do próprio avião: nariz = −Z) ---------- */
  let medAV = null, noseZ = 0;
  function nose() {
    if (medAV === AV.root) return noseZ;
    AV.root.updateMatrixWorld(true);
    const inv = AV.root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), b = new THREE.Box3(), t = new THREE.Box3();
    AV.root.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      b.union(t.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
    });
    medAV = AV.root; noseZ = b.min.z; return noseZ;
  }

  const _p = new THREE.Vector3(), _f = new THREE.Vector3();
  /* põe o veículo no ponto (x, z) do avião; "giro" é a rotação do modelo em relação ao avião */
  function junto(v, x, z, giro) {
    _p.set(x, 0, z).applyQuaternion(P.q); const wx = P.pos.x + _p.x, wz = P.pos.z + _p.z;
    _f.set(0, 0, -1).applyQuaternion(P.q);
    v.position.set(wx, surfaceAt(wx, wz), wz);
    v.rotation.y = -Math.atan2(_f.x, -_f.z) + giro;
  }
  const parado = () => P.onGround && !P.crashed && Math.hypot(P.vel.x, P.vel.z) < 0.5;

  /* ---------- fonte externa de energia ---------- */
  function gpu() {
    const on = !!(window.DFS_SYS && DFS_SYS.state.ext);
    if (on && !(parado() && P.engine !== 'on')) {   // motor ligado ou avião andando: a fonte é retirada
      DFS_SYS.set('ext', false); toast(P.engine === 'on' ? 'Fonte externa removida (motor ligado)' : 'Fonte externa só com o avião parado no solo');
      if (veic['generic-trailer-GPU']) veic['generic-trailer-GPU'].visible = false;
      return;
    }
    if (!on) { if (veic['generic-trailer-GPU']) veic['generic-trailer-GPU'].visible = false; return; }
    const v = get('generic-trailer-GPU');
    junto(v, 3.4, nose() + 0.4, PI / 2);            // à direita do nariz, com o engate voltado para a cauda
    v.visible = true;
  }

  /* ---------- trem de bagagem ---------- */
  const BAG = { atr72: { doorZ: null, sentido: 1 }, erj145: { doorZ: 7, sentido: -1 } };   // sentido 1: trator à frente; −1: trator para a cauda
  const CARRETAS = [-13.4, -9.55, -5.75];           // centro de cada carreta no modelo (m)
  const malas = [];
  function montarMalas(_, v) {
    const geo = new THREE.BoxGeometry(0.72, 0.28, 0.5), cores = [0x1f2937, 0x7f1d1d, 0x1e3a8a, 0x3f3f46, 0x14532d];
    const m = cores.map((c) => new THREE.MeshLambertMaterial({ color: c }));
    let n = 0;
    for (const andar of [0, 1]) for (const cx of CARRETAS) for (const dx of [-0.9, 0, 0.9]) for (const dz of [-0.32, 0.32]) {
      if (andar && (n % 3 === 0)) { n++; continue; }
      const b = new THREE.Mesh(geo, m[n % m.length]);
      b.position.set(cx + dx, 0.72 + andar * 0.29, 0.57 + dz); b.rotation.y = ((n % 4) - 1.5) * 0.06; b.castShadow = true;
      v.add(b); malas.push(b); n++;
    }
  }
  const T = { saindo: 0, ativo: false, x: 0, z: 0, s: 1 };
  function bagagem(dt) {
    const cfg = BAG[window.DFS_CURRENT_AIRCRAFT], run = cfg && window.DFS_GS && DFS_GS.cargoRun && DFS_GS.cargoRun();
    let v = veic['chariot-ba'];
    if (run) {
      v = get('chariot-ba', montarMalas);
      let dz = cfg.doorZ;
      if (dz === null) {                             // ATR: posição real da porta de carga do modelo
        const d = AV.parts.cargoDoor; dz = -7.7;
        if (d) { AV.root.updateMatrixWorld(true); dz = AV.root.worldToLocal(d.getWorldPosition(_p)).z; }
      }
      T.s = cfg.sentido; T.x = -3.05 - 0.57 * T.s; T.z = dz - 13.4 * T.s; T.ativo = true; T.saindo = 0;
      const resto = run.dir > 0 ? 1 - run.p : run.p;  // carregando esvazia as carretas; descarregando enche
      const q = Math.ceil(malas.length * resto); malas.forEach((b, i) => { b.visible = i < q; });
    } else if (T.ativo) {                            // terminou: o trator leva as carretas embora
      T.saindo += dt;
      if (!v || T.saindo > 7 || !parado() || P.engine !== 'off') { T.ativo = false; if (v) v.visible = false; return; }
    } else return;
    const anda = Math.max(0, T.saindo - 1.5);
    junto(v, T.x, T.z - T.s * anda * anda * 0.6, T.s * PI / 2);
    v.visible = true;
  }

  /* ---------- bombeiros ---------- */
  const F = { on: false, x: 0, z: 0, dx: 0, dz: 0, rest: 0 }, luzes = [];
  function montarLuzes(_, v) {                       // giroflex vermelhos sobre a cabine (frente do modelo = −X)
    const m = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });
    for (const z of [-0.9, 0.9]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), m); b.position.set(-3.2, 3.2, z); v.add(b); luzes.push(b); }
  }
  function chamarBombeiros() {
    let ap = null, d = FIRE_RANGE;
    for (const a of airports) { const k = Math.hypot(a.x - P.pos.x, a.z - P.pos.z); if (k < d) { d = k; ap = a; } }
    if (!ap || waterAt(P.pos.x, P.pos.z, heightAt(P.pos.x, P.pos.z)) > -Infinity) return;
    let dx = ap.x - P.pos.x, dz = ap.z - P.pos.z, n = Math.hypot(dx, dz);
    if (n < 1) { dx = ap.rx; dz = ap.rz; n = 1; }
    F.dx = dx / n; F.dz = dz / n; F.x = P.pos.x; F.z = P.pos.z; F.rest = FIRE_FROM; F.on = true;
    get('fire-truck-muc-2', montarLuzes);
  }
  function bombeiros(dt, t) {
    if (!F.on) return;
    const v = veic['fire-truck-muc-2'];
    F.rest = Math.max(FIRE_STOP, F.rest - FIRE_SPEED * dt);
    const x = F.x + F.dx * F.rest, z = F.z + F.dz * F.rest;
    v.position.set(x, surfaceAt(x, z), z);
    v.rotation.y = Math.atan2(-F.dz, F.dx);          // cabine (−X do modelo) voltada para o acidente
    luzes.forEach((b, i) => { b.visible = ((t + i * 0.3) % 0.6) < 0.3; });
    v.visible = true;
  }

  function reset() {
    F.on = false; T.ativo = false;
    for (const k in veic) veic[k].visible = false;
  }

  function frame(dt, t) {
    gpu(); bagagem(dt); bombeiros(dt, t);
    const e = (typeof night === 'number' ? night : 0) * 0.22;   // leve autoiluminação para não sumir à noite
    for (const m of mats) m.emissiveIntensity = e;
  }

  /* ---------- ligações com o jogo ---------- */
  function wrap(nome, fn) {
    const orig = window[nome]; if (typeof orig !== 'function') return;
    window[nome] = function () { return fn.call(this, orig, arguments); };
  }
  wrap('fuelUpdate', function (o, a) { const r = o.apply(this, a); try { frame(a[0], a[1]); } catch (e) { console.error('[veículos]', e); reset(); } return r; });
  wrap('respawn', function (o, a) { reset(); if (window.DFS_SYS) DFS_SYS.set('ext', false); return o.apply(this, a); });
  wrap('crash', function (o, a) {
    const antes = P.crashed, r = o.apply(this, a);
    if (!antes && P.crashed) { try { chamarBombeiros(); } catch (e) { console.error('[veículos]', e); } }
    return r;
  });
  window.DFS_VEICULOS = { veiculos: veic, reset: reset };
})();
