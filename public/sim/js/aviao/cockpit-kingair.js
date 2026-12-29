'use strict';
/* =========================================================================
   CABINE DO KING AIR 350
   Manches (toque esconde/mostra), manetes, trem, flaps, interruptores e
   instrumentos desenhados em tempo real por cima das faces do modelo.
   As peças ck* vêm separadas no GLB. Coordenadas do jogo (CG na origem).
   ========================================================================= */
(function () {
  const Z = -2.314;                              // um fio à frente das faces do painel
  const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const active = () => window.DFS_CURRENT_AIRCRAFT === 'kingair' && AV.root;
  const inCockpit = () => camMode === 'cockpit' && state === 'play' && !P.crashed;
  const powered = () => !(window.DFS_SYS && DFS_SYS.state && !DFS_SYS.state.bat);

  /* ---------- montagem das peças ---------- */
  function build() {
    const root = AV.root;
    if (root.userData.ck) return root.userData.ck;
    const meshes = []; root.traverse((o) => { if (o.isMesh && /^ck[a-zA-Z]+_/.test(o.name)) meshes.push(o); });
    if (!meshes.length) return null;
    const saveP = root.position.clone(), saveQ = root.quaternion.clone();
    root.position.set(0, 0, 0); root.quaternion.identity(); root.updateMatrixWorld(true);
    const ck = { parts: {}, gauges: [], last: 0, hidden: {} };
    const group = (name, pivot) => {
      const list = meshes.filter((m) => m.name.startsWith(name + '_'));
      if (!list.length) return;
      const g = new THREE.Group(); g.name = name;
      const box = new THREE.Box3(); list.forEach((m) => box.expandByObject(m));
      if (pivot) g.position.copy(V(pivot)); else box.getCenter(g.position);
      root.add(g); g.updateMatrixWorld(true); list.forEach((m) => g.attach(m));
      // ponto de toque: o topo da peça (o punho da manete)
      const c = box.getCenter(new THREE.Vector3()); if (pivot) c.y = box.max.y - 0.015;
      ck.parts[name] = { g, pos: g.position.clone(), hit: c.sub(g.position), box: box.translate(g.position.clone().negate()) };
    };
    for (const s of ['L', 'R']) {
      const x = s === 'L' ? -0.41 : 0.41;
      group('ckyoke' + s, [x, 0.18, -1.97]); group('ckcol' + s, [x, 0.11, -2.2]);
    }
    for (const n of ['ckpower', 'ckprop', 'ckcond']) group(n, [0, -0.171, -2.079]);
    group('cktrim', [-0.139, -0.182, -2.036]);
    for (const n of ['ckflap', 'ckgear', 'ckswbatL', 'ckswbatR', 'ckswstartL', 'ckswstartR']) group(n);
    root.position.copy(saveP); root.quaternion.copy(saveQ); root.updateMatrixWorld(true);
    GAUGES.forEach((d) => ck.gauges.push(makeGauge(root, d, ck.gauges)));
    return (root.userData.ck = ck);
  }

  /* ---------- desenho dos instrumentos ---------- */
  const TAU = Math.PI * 2, rad = Math.PI / 180;
  function face(c) { c.fillStyle = '#0b0c0e'; c.beginPath(); c.arc(128, 128, 128, 0, TAU); c.fill(); }
  function text(c, t, x, y, px, col, w) { c.fillStyle = col || '#e8ecf0'; c.font = `${w || 700} ${px}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y); }
  function ray(c, ang, r0, r1, col, w) {   // ang em graus, 0 = 12 h, sentido horário
    const s = Math.sin(ang * rad), k = -Math.cos(ang * rad);
    c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(128 + s * r0, 128 + k * r0); c.lineTo(128 + s * r1, 128 + k * r1); c.stroke();
  }
  function needle(c, ang, len, w, col) { ray(c, ang, -18, len, col || '#fff', w || 7); c.fillStyle = '#3a3d42'; c.beginPath(); c.arc(128, 128, 14, 0, TAU); c.fill(); }
  function arc(c, a0, a1, r, col, w) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(128, 128, r, (a0 - 90) * rad, (a1 - 90) * rad); c.stroke(); }
  // mostrador com escala: valores min..max entre os ângulos a0..a1
  function dial(c, v, o) {
    const A = (x) => o.a0 + (o.a1 - o.a0) * (clamp(x, o.min, o.max) - o.min) / (o.max - o.min);
    face(c);
    for (const [from, to, col] of o.arcs || []) arc(c, A(from), A(to), 112, col, 9);
    for (let x = o.min; x <= o.max + 1e-6; x += o.step) {
      ray(c, A(x), 100, 118, '#e8ecf0', 3);
      if (Math.abs(x / o.label - Math.round(x / o.label)) < 1e-6) { const a = A(x) * rad; text(c, String(o.show ? o.show(x) : x), 128 + Math.sin(a) * 80, 128 - Math.cos(a) * 80, o.font || 22); }
    }
    text(c, o.title, 128, 90, 20, '#aeb6bf'); if (o.unit) text(c, o.unit, 128, 172, 17, '#aeb6bf');
    if (o.digits) text(c, o.digits(v), 128, 198, 28, '#9fe6b0');
    needle(c, A(v), 100);
  }
  function horizon(c, w, h, d, scale) {
    c.save(); c.translate(w / 2, h / 2); c.rotate(-d.bank * rad); c.translate(0, d.pitch * scale);
    c.fillStyle = '#2f8fd4'; c.fillRect(-w * 2, -h * 3, w * 4, h * 3); c.fillStyle = '#7a5228'; c.fillRect(-w * 2, 0, w * 4, h * 3);
    c.fillStyle = '#fff'; c.fillRect(-w * 2, -2, w * 4, 4);
    for (let p = -40; p <= 40; p += 10) { if (!p) continue; const y = -p * scale; c.fillRect(-34, y - 1, 68, 3); text(c, String(Math.abs(p)), -54, y, 14); text(c, String(Math.abs(p)), 54, y, 14); }
    c.restore();
    c.strokeStyle = '#ffd21f'; c.lineWidth = 7; c.beginPath(); c.moveTo(w / 2 - 70, h / 2); c.lineTo(w / 2 - 22, h / 2); c.lineTo(w / 2, h / 2 + 14); c.lineTo(w / 2 + 22, h / 2); c.lineTo(w / 2 + 70, h / 2); c.stroke();
  }
  function tape(c, x, w, h, val, step, pxPer, side) {
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(x, 0, w, h);
    const first = Math.floor((val - h / 2 / pxPer) / step) * step;
    for (let v = first; v <= val + h / 2 / pxPer; v += step) if (v >= 0 || side === 'r') text(c, String(v), x + w / 2, h / 2 - (v - val) * pxPer, 13);
    c.fillStyle = '#000'; c.fillRect(x, h / 2 - 13, w, 26); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(x, h / 2 - 13, w, 26);
    text(c, String(Math.round(val)), x + w / 2, h / 2, 18, '#7ef07e');
  }
  function compass(c, cx, cy, r, hdg) {
    c.strokeStyle = '#e8ecf0'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
    for (let a = 0; a < 360; a += 10) {
      const t = (a - hdg) * rad, s = Math.sin(t), k = -Math.cos(t), r0 = r - (a % 30 ? 7 : 13);
      c.beginPath(); c.moveTo(cx + s * r0, cy + k * r0); c.lineTo(cx + s * r, cy + k * r); c.stroke();
      if (a % 30 === 0) text(c, a % 90 ? String(a / 10) : 'NESW'[a / 90], cx + s * (r - 27), cy + k * (r - 27), 17);
    }
    c.fillStyle = '#ffd21f'; c.beginPath(); c.moveTo(cx, cy - r + 2); c.lineTo(cx - 9, cy - r - 14); c.lineTo(cx + 9, cy - r - 14); c.fill();
  }
  function plane(c, x, y) { c.strokeStyle = '#ffd21f'; c.lineWidth = 4; c.beginPath(); c.moveTo(x, y - 16); c.lineTo(x, y + 16); c.moveTo(x - 17, y); c.lineTo(x + 17, y); c.moveTo(x - 8, y + 14); c.lineTo(x + 8, y + 14); c.stroke(); }
  function nearest() { let best = null, bd = Infinity; for (const a of airports) { const d = Math.hypot(a.x - P.pos.x, a.z - P.pos.z); if (d < bd) { bd = d; best = a; } } return [best, bd]; }
  const bearing = (a) => (Math.atan2(a.x - P.pos.x, -(a.z - P.pos.z)) / rad + (typeof MAGVAR === 'number' ? MAGVAR : 0) + 360) % 360;

  const DRAW = {
    asi: (c, d) => dial(c, d.ias, { title: 'KNOTS', min: 40, max: 300, a0: 30, a1: 330, step: 10, label: 40, arcs: [[96, 158, '#e8ecf0'], [110, 263, '#3fbf5f'], [263, 270, '#e33']], digits: (v) => String(Math.round(v)) }),
    alt: (c, d) => {
      const alt = d.alt; face(c);
      for (let i = 0; i < 50; i++) ray(c, i * 7.2, i % 5 ? 110 : 100, 118, '#e8ecf0', i % 5 ? 2 : 4);
      for (let i = 0; i < 10; i++) text(c, String(i), 128 + Math.sin(i * 36 * rad) * 82, 128 - Math.cos(i * 36 * rad) * 82, 24);
      text(c, 'ALT ft', 128, 88, 18, '#aeb6bf'); c.fillStyle = '#000'; c.fillRect(74, 152, 108, 32); text(c, String(Math.round(alt / 10) * 10), 128, 168, 26, '#9fe6b0');
      needle(c, (alt % 10000) / 10000 * 360, 62, 11); needle(c, (alt % 1000) / 1000 * 360, 100, 5);
    },
    vsi: (c, d) => dial(c, d.vs / 1000, { title: 'VSI', unit: 'x1000 fpm', min: -6, max: 6, a0: 100, a1: 440, step: 1, label: 2, show: (x) => Math.abs(x) }),
    turn: (c, d) => {
      face(c); for (const a of [-90, -70, 70, 90]) ray(c, a, 96, 118, '#e8ecf0', 6);
      c.save(); c.translate(128, 122); c.rotate(clamp(d.turn * 20 / 3, -40, 40) * rad); c.fillStyle = '#fff'; c.fillRect(-72, -4, 144, 8); c.fillRect(-5, -26, 10, 30); c.restore();
      c.strokeStyle = '#888'; c.lineWidth = 3; c.strokeRect(66, 170, 124, 30); c.fillStyle = '#fff'; c.beginPath(); c.arc(128 - clamp(d.slip * 260, -48, 48), 185, 13, 0, TAU); c.fill();
      text(c, '2 MIN', 128, 72, 18, '#aeb6bf'); text(c, 'L', 42, 172, 22); text(c, 'R', 214, 172, 22);
    },
    rmi: (c, d) => {
      face(c); compass(c, 128, 132, 108, d.hdg); plane(c, 128, 132);
      const [a] = nearest(); if (a) ray(c, bearing(a) - d.hdg, -80, 80, '#35d0ff', 6);
    },
    ai: (c, d) => { c.save(); c.beginPath(); c.arc(128, 128, 128, 0, TAU); c.clip(); horizon(c, 256, 256, d, 3.2); c.restore(); arc(c, -60, 60, 112, '#fff', 3); for (const a of [-60, -30, 0, 30, 60]) ray(c, a, 106, 122, '#fff', 3); ray(c, -d.bank, 88, 106, '#ffd21f', 9); },
    eadi: (c, d, W, H) => {
      horizon(c, W, H, d, 3.4); tape(c, 0, 46, H, d.ias, 20, 2.4); tape(c, W - 56, 56, H, d.alt, 100, 0.34, 'r');
      c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(46, H - 26, W - 102, 26); text(c, 'VS ' + Math.round(d.vs / 10) * 10, W / 2, H - 13, 15, '#7ef07e');
      if (typeof AP !== 'undefined' && AP.on) { c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(46, 0, W - 102, 22); text(c, 'AP  ' + AP.lat + '  ' + AP.vert, W / 2, 11, 15, '#7ef07e'); }
    },
    ehsi: (c, d, W, H) => {
      c.fillStyle = '#05070a'; c.fillRect(0, 0, W, H); compass(c, W / 2, H / 2 + 12, H * 0.4, d.hdg); plane(c, W / 2, H / 2 + 12);
      const [a, dist] = nearest();
      text(c, 'HDG ' + String(Math.round(d.hdg) % 360).padStart(3, '0') + '°', W / 2, 13, 17, '#7ef07e');
      if (a) {
        const b = (bearing(a) - d.hdg) * rad; c.strokeStyle = '#e35bd8'; c.lineWidth = 4; c.beginPath(); c.moveTo(W / 2, H / 2 + 12); c.lineTo(W / 2 + Math.sin(b) * H * 0.33, H / 2 + 12 - Math.cos(b) * H * 0.33); c.stroke();
        text(c, (dist / 1852).toFixed(1) + ' NM', 36, 13, 15, '#e35bd8'); text(c, Math.round(bearing(a)) + '°', W - 26, 13, 15, '#e35bd8');
      }
    },
    mfd: (c, d, W, H) => {
      c.fillStyle = '#03070c'; c.fillRect(0, 0, W, H);
      const cx = W / 2, cy = H * 0.72, range = 10 * 1852, k = (H * 0.62) / range, h = (d.hdg - (typeof MAGVAR === 'number' ? MAGVAR : 0)) * rad;
      c.strokeStyle = '#1f5f55'; c.lineWidth = 1.5; for (const r of [0.5, 1]) { c.beginPath(); c.arc(cx, cy, H * 0.62 * r, Math.PI, TAU); c.stroke(); }
      for (const a of airports) {
        const dx = a.x - P.pos.x, dz = a.z - P.pos.z, x = cx + (dx * Math.cos(h) + dz * Math.sin(h)) * k, y = cy + (-dx * Math.sin(h) + dz * Math.cos(h)) * k;
        if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
        const t = a.h - h; c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - Math.sin(t) * 9, y + Math.cos(t) * 9); c.lineTo(x + Math.sin(t) * 9, y - Math.cos(t) * 9); c.stroke();
        c.strokeStyle = '#35d0ff'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 12, 0, TAU); c.stroke();
        text(c, String(a.icao || a.name || '').slice(0, 12), x, y + 22, 13, '#35d0ff');
      }
      plane(c, cx, cy); text(c, '10 NM', W - 30, H - 12, 13, '#7ef07e'); text(c, 'MAPA', 26, H - 12, 13, '#7ef07e');
    },
    torque: (c, d) => dial(c, d.tq, { title: 'TORQUE', unit: 'FT-LB x100', min: 0, max: 45, a0: 210, a1: 500, step: 2.5, label: 10, arcs: [[0, 37.6, '#3fbf5f'], [39, 40, '#e33']] }),
    itt: (c, d) => dial(c, d.itt, { title: 'ITT', unit: '°C x100', min: 0, max: 12, a0: 210, a1: 500, step: 0.5, label: 2, arcs: [[4, 8, '#3fbf5f'], [8, 8.2, '#e33']] }),
    prop: (c, d) => dial(c, d.np, { title: 'PROP', unit: 'RPM x100', min: 0, max: 20, a0: 180, a1: 500, step: 1, label: 5, arcs: [[10, 17, '#3fbf5f'], [17, 17.3, '#e33']] }),
    n1: (c, d) => dial(c, d.n1, { title: 'TURBINE', unit: '% RPM', min: 0, max: 110, a0: 210, a1: 500, step: 5, label: 20, arcs: [[60, 101, '#3fbf5f'], [101, 104, '#e33']] }),
    ff: (c, d) => dial(c, d.ff, { title: 'FUEL FLOW', unit: 'PPH x100', min: 0, max: 8, a0: 210, a1: 500, step: 0.5, label: 2 }),
    oil: (c, d) => { dial(c, d.oilp, { title: 'OIL', unit: 'PSI', min: 0, max: 200, a0: 210, a1: 500, step: 10, label: 50, arcs: [[60, 135, '#3fbf5f']] }); text(c, Math.round(d.oilt) + ' °C', 128, 200, 24, '#9fe6b0'); },
    flaps: (c, d) => dial(c, d.flap, { title: 'FLAPS', min: 0, max: 35, a0: -20, a1: 180, step: 5, label: 10, font: 26 })
  };

  /* posição no painel, tamanho (m) e tipo. ef = tela eletrônica (apaga sem bateria) */
  const GAUGES = [];
  const g = (type, x, y, w, h, o) => GAUGES.push(Object.assign({ type, p: [x, y + 0.5, Z], w, h: h || w, rect: !!h }, o));
  g('asi', -0.52, -0.121, 0.078); g('rmi', -0.52, -0.215, 0.083); g('turn', -0.599, -0.215, 0.059);
  g('eadi', -0.402, -0.122, 0.122, 0.102, { ef: true }); g('ehsi', -0.402, -0.254, 0.122, 0.102, { ef: true });
  g('alt', -0.285, -0.107, 0.076); g('vsi', -0.285, -0.2, 0.077);
  g('asi', 0.316, -0.108, 0.078); g('rmi', 0.316, -0.201, 0.083); g('ai', 0.413, -0.108, 0.08); g('rmi', 0.413, -0.203, 0.074);
  g('alt', 0.508, -0.108, 0.076); g('vsi', 0.508, -0.2, 0.077); g('turn', 0.59, -0.203, 0.059);
  g('mfd', 0.078, -0.228, 0.168, 0.124, { ef: true, p: [0.078, 0.272, -2.311] });
  ['itt', 'torque', 'prop', 'n1', 'ff', 'oil'].forEach((t, i) => { const y = [-0.046, -0.106, -0.165, -0.224, -0.283, -0.342][i]; g(t, -0.199, y, 0.054); g(t, -0.138, y, 0.054); });
  g('flaps', -0.078, -0.48, 0.05, 0, { p: [-0.078, 0.021, -2.17], tilt: -0.9 });

  function makeGauge(root, d, others) {
    // instrumentos repetidos (piloto/copiloto, motor esquerdo/direito) compartilham o mesmo desenho
    const twin = others.find((k) => k.d.type === d.type);
    const cv = twin ? twin.cv : document.createElement('canvas');
    if (!twin) { cv.width = 512; cv.height = d.rect ? Math.round(512 * d.h / d.w) : 512; }
    const tex = twin ? twin.tex : new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = MAX_ANISO;
    const geo = d.rect ? new THREE.PlaneGeometry(d.w, d.h) : new THREE.CircleGeometry(d.w / 2, 40);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    m.position.copy(V(d.p)); if (d.tilt) m.rotation.x = d.tilt; m.renderOrder = 3; m.name = 'ckg_' + d.type;
    root.add(m);
    return { d, cv, c: cv.getContext('2d'), tex, m, twin: !!twin };
  }

  function data() {
    const e = P.engineData || {}, on = powered(), run = P.engine === 'on';
    const prev = data.prev || { hdg: headingMag(), t: performance.now(), turn: 0 }, now = performance.now(), hdg = headingMag();
    const dh = ((hdg - prev.hdg + 540) % 360) - 180, dt = Math.max((now - prev.t) / 1000, 0.01);
    const turn = prev.turn + (dh / dt - prev.turn) * Math.min(1, dt * 3);
    data.prev = { hdg, t: now, turn };
    const z = (v) => (on ? v : 0);
    return {
      ias: P.ias * KT, alt: P.pos.y * FT, vs: P.vel.y * FPM, hdg, pitch: pitchDeg(), bank: bankAngle() / rad, turn, slip: P.beta || 0,
      tq: z((e.torque || 0) * 32.4), itt: z((e.itt || 20) / 100), np: (P.rpm || 0) / 100, n1: z(e.ng || 0),
      ff: z((e.fuelFlow || 0) * 3600 * 2.20462 / 2 / 100), oilp: z(run ? 40 + 70 * (e.oilP || 0) : 0), oilt: e.oilT || 20, flap: P.flapDeg || 0
    };
  }
  function drawAll(ck) {
    const d = data(), on = powered();
    for (const k of ck.gauges) {
      if (k.twin) continue;
      const { c, cv } = k, W = cv.width / 2, H = cv.height / 2;
      c.setTransform(2, 0, 0, 2, 0, 0);   // desenha no tamanho lógico, com o dobro de pixels
      c.clearRect(0, 0, W, H);
      if (k.d.ef && !on) { c.fillStyle = '#030405'; c.fillRect(0, 0, W, H); }
      else DRAW[k.d.type](c, d, W, H);
      k.tex.needsUpdate = true;
    }
  }

  /* ---------- movimento ---------- */
  function animate() {
    requestAnimationFrame(animate);
    if (!active()) return;
    const ck = build(); if (!ck) return;
    const p = ck.parts, inp = P.inp || { pitch: 0, roll: 0 };
    const ap = typeof AP !== 'undefined' && AP.on;
    const pitch = ap ? clamp(-P.de / 0.35, -1, 1) : inp.pitch, roll = ap ? clamp(P.da / 0.35, -1, 1) : inp.roll;
    for (const s of ['L', 'R']) {
      const y = p['ckyoke' + s], col = p['ckcol' + s];
      if (!y) continue;
      const dz = pitch * 0.05;                       // cabrar (pitch > 0) = puxar em direção ao piloto
      y.g.position.z = y.pos.z + dz; y.g.rotation.z = -roll * 0.7;
      y.g.visible = !ck.hidden[s];
      if (col) { col.g.position.z = col.pos.z + dz; col.g.visible = !ck.hidden[s]; }
    }
    const rx = (n, a) => { if (p[n]) p[n].g.rotation.x += (a - p[n].g.rotation.x) * 0.3; };
    rx('ckpower', -0.45 * P.thr);
    rx('ckcond', P.engine === 'off' ? 0 : -0.35);
    if (p.cktrim) p.cktrim.g.rotation.x = P.trim * 4;
    if (p.ckflap) p.ckflap.g.position.y = p.ckflap.pos.y - (P.flapDeg || 0) / 35 * 0.03;
    if (p.ckgear) p.ckgear.g.position.y += (p.ckgear.pos.y + (P.gearSel === 0 ? 0.045 : 0) - p.ckgear.g.position.y) * 0.3;
    const flip = (n, on) => { if (p[n]) rx(n, on ? -0.45 : 0.25); };
    flip('ckswbatL', powered()); flip('ckswbatR', powered());
    flip('ckswstartL', DFS_ENG.state(0) !== 'off'); flip('ckswstartR', DFS_ENG.state(1) !== 'off');
    const now = performance.now();
    for (const k of ck.gauges) k.m.visible = camMode === 'cockpit';
    if (inCockpit() && now - ck.last > 80) { ck.last = now; drawAll(ck); }
  }

  /* ---------- toques ---------- */
  const v = new THREE.Vector3();
  const toScreen = (local) => {
    const r = renderer.domElement.getBoundingClientRect();
    v.copy(local).applyQuaternion(AV.root.quaternion).add(AV.root.position).project(camera);
    return v.z > 1 ? null : [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
  };
  const CONTROLS = ['ckpower', 'ckcond', 'ckflap', 'ckgear', 'ckswbatL', 'ckswbatR', 'ckswstartL', 'ckswstartR'];
  function pickControl(ck, x, y) {
    let best = null, bd = 34;                        // raio de toque em pixels
    for (const n of CONTROLS) {
      const k = ck.parts[n]; if (!k) continue;
      const s = toScreen(k.hit.clone().applyQuaternion(k.g.quaternion).add(k.g.position));
      if (!s) continue;
      const d = Math.hypot(x - s[0], y - s[1]);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function pickYoke(ck, x, y) {
    for (const s of ['L', 'R']) {
      const k = ck.parts['ckyoke' + s]; if (!k) continue;
      const b = k.box, pts = [];
      for (let i = 0; i < 8; i++) {
        const q = toScreen(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).add(k.g.position));
        if (q) pts.push(q);
      }
      if (pts.length < 8) continue;
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      if (x >= Math.min(...xs) && x <= Math.max(...xs) && y >= Math.min(...ys) && y <= Math.max(...ys)) return s;
    }
    return null;
  }
  function use(name) {
    if (name === 'ckflap') { P.flapSel = (P.flapSel + 1) % AC.FLAPS.length; toast('Flaps ' + AC.FLAPS[P.flapSel] + '°'); }
    else if (name === 'ckgear') { if (window.DFS_GEAR) DFS_GEAR.toggle(); }
    else if (name.startsWith('ckswbat')) { if (window.DFS_SYS) toast('Bateria: ' + (DFS_SYS.toggle('bat') ? 'ON' : 'OFF')); }
    else if (P.engine === 'off' && !powered()) toast('Bateria desligada — ligue a BATERIA antes de dar partida', 3);
    else if (name.startsWith('ckswstart')) DFS_ENG.toggle(name.endsWith('L') ? 0 : 1);
    else toggleEngine();
  }
  let drag = null, tap = null;
  addEventListener('pointerdown', (e) => {
    tap = null;
    if (e.target !== renderer.domElement || !e.isPrimary || !active() || !inCockpit()) return;
    const ck = build(); if (!ck) return;
    const name = pickControl(ck, e.clientX, e.clientY);
    if (name) {
      e.stopPropagation(); e.preventDefault();
      if (name === 'ckpower') drag = { id: e.pointerId, y: e.clientY, val: P.thr };
      else use(name);
    } else {
      const s = pickYoke(ck, e.clientX, e.clientY);
      if (s) tap = { s, ck, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    }
  }, true);
  addEventListener('pointermove', (e) => {           // manete: arraste para cima (avança) ou para baixo (reduz)
    if (!drag || e.pointerId !== drag.id) return;
    e.stopPropagation();
    P.thr = Math.min(1, Math.max(0, drag.val + (drag.y - e.clientY) / 160));
  }, true);
  addEventListener('pointerup', (e) => {
    if (drag && e.pointerId === drag.id) drag = null;
    // manche: só conta como toque se o dedo não arrastou (arrastar continua girando a câmera)
    if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && performance.now() - tap.t < 500) tap.ck.hidden[tap.s] = !tap.ck.hidden[tap.s];
    tap = null;
  }, true);
  addEventListener('pointercancel', () => { drag = tap = null; }, true);
  window.DFS_CK = { pickControl, pickYoke, toScreen };
  animate();
})();
