'use strict';
/* =========================================================================
   ATR72 — painel de instrumentos funcional.
   Usa o painel existente no GLB como referência e cria apenas as superfícies
   luminosas dos displays; não substitui nem desloca o cockpit original.
   Alimentação: SYSTEMS > BATERIA. Motores: comandos MOTOR 1 / MOTOR 2.
   ========================================================================= */
(function () {
  const TYPES = ['pfd', 'nd', 'engine'];
  let activeRoot = null, panel = null, lastDraw = 0;

  const isATR = () => window.DFS_CURRENT_AIRCRAFT === 'atr72' && AV && AV.root;
  const inCockpit = () => camMode === 'cockpit' && state === 'play' && !P.crashed;
  const batteryOn = () => !!(window.DFS_SYS && DFS_SYS.state && DFS_SYS.state.bat);
  const clampN = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : a));
  const fmt = (v, n) => Number.isFinite(v) ? v.toFixed(n || 0) : '---';

  function makeScreen(root, type, x, y, z, w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 384;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = typeof MAX_ANISO === 'number' ? MAX_ANISO : 4;
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      toneMapped: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.name = 'ckg_atr72_' + type;
    mesh.position.set(x, y, z);
    mesh.renderOrder = 8;
    mesh.frustumCulled = false;
    root.add(mesh);
    return { type, canvas, ctx: canvas.getContext('2d'), texture, mesh };
  }

  function build() {
    if (!isATR()) return null;
    if (activeRoot === AV.root && panel) return panel;
    activeRoot = AV.root;
    AV.root.updateMatrixWorld(true);
    const plate = AV.root.getObjectByName('center_panel_plate');
    if (!plate) {
      console.warn('[ATR72 panel] center_panel_plate não encontrado no GLB.');
      return null;
    }

    const worldBounds = new THREE.Box3().setFromObject(plate);
    const rootInverse = AV.root.matrixWorld.clone().invert();
    const bounds = worldBounds.applyMatrix4(rootInverse);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    if (!(size.x > 0.35 && size.y > 0.25 && size.z > 0.01)) {
      console.warn('[ATR72 panel] dimensões do painel inválidas:', size.toArray());
      return null;
    }

    // As três telas ocupam a área útil da placa, com margens para não
    // ultrapassar o painel físico nem cobrir molduras e comandos adjacentes.
    // Mantém a face voltada ao piloto (+Z), mas escala pela dimensão real do GLB.
    const screenW = Math.min(0.145, size.x * 0.235);
    const screenH = Math.min(0.118, size.y * 0.27);
    const screenY = center.y + size.y * 0.10;
    const screenZ = bounds.max.z + Math.max(0.006, size.z * 0.12);
    const group = new THREE.Group();
    group.name = 'atr72_functional_displays';
    AV.root.add(group);

    const screens = [];
    for (let i = 0; i < TYPES.length; i++) {
      const x = center.x + (i - 1) * screenW * 1.10;
      screens.push(makeScreen(group, TYPES[i], x, screenY, screenZ, screenW, screenH));
    }
    panel = { root: AV.root, group, screens, plate, screenW, screenH };
    AV.root.userData.dfsAtr72Panel = panel;
    window.DFS_ATR72_PANEL = {
      get ready() { return !!panel; },
      get powered() { return batteryOn(); },
      get screens() { return TYPES.slice(); }
    };
    return panel;
  }

  function base(ctx, title, powered) {
    const w = 512, h = 384;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#02070b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#647482';
    ctx.lineWidth = 7;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#14212b';
    ctx.fillRect(8, 8, w - 16, 34);
    ctx.fillStyle = '#dce8ef';
    ctx.font = 'bold 18px Arial';
    ctx.textAlign = 'left';
    ctx.fillText(title, 20, 31);
    ctx.textAlign = 'right';
    ctx.fillStyle = powered ? '#69f0a5' : '#ffbf58';
    ctx.fillText(powered ? 'ELEC ON' : 'ELEC OFF', w - 18, 31);
    if (!powered) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#87939d';
      ctx.font = 'bold 28px Arial';
      ctx.fillText('DISPLAY OFF', w / 2, h / 2);
      ctx.font = '16px Arial';
      ctx.fillText('LIGUE A BATERIA EM SYSTEMS', w / 2, h / 2 + 34);
      return false;
    }
    return true;
  }

  function label(ctx, text, x, y, color) {
    ctx.fillStyle = color || '#91a7b5';
    ctx.font = 'bold 15px Arial';
    ctx.textAlign = 'left';
    ctx.fillText(text, x, y);
  }
  function value(ctx, text, x, y, color, size) {
    ctx.fillStyle = color || '#e8f4fa';
    ctx.font = 'bold ' + (size || 28) + 'px Arial';
    ctx.textAlign = 'left';
    ctx.fillText(text, x, y);
  }
  function box(ctx, x, y, w, h, color) {
    ctx.strokeStyle = color || '#385465';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  function drawPFD(ctx, s, powered) {
    if (!base(ctx, 'ATR 72  |  PRIMARY FLIGHT', powered)) return;
    const cx = 256, cy = 205, radius = 104;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-s.bank * Math.PI / 180);
    const pitchShift = clampN(s.pitch * 2.0, -75, 75);
    ctx.fillStyle = '#1676ad';
    ctx.fillRect(-220, -220 + pitchShift, 440, 220);
    ctx.fillStyle = '#80552e';
    ctx.fillRect(-220, pitchShift, 440, 220);
    ctx.strokeStyle = '#f4f6f7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-220, pitchShift);
    ctx.lineTo(220, pitchShift);
    ctx.stroke();
    for (let p = -30; p <= 30; p += 10) {
      if (!p) continue;
      const yy = pitchShift - p * 2;
      ctx.beginPath();
      ctx.moveTo(-30, yy);
      ctx.lineTo(30, yy);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#f5d64b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(208, cy);
    ctx.lineTo(238, cy);
    ctx.lineTo(256, cy + 10);
    ctx.lineTo(274, cy);
    ctx.lineTo(304, cy);
    ctx.stroke();
    ctx.strokeStyle = '#d7e6ed';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    box(ctx, 18, 86, 82, 235, '#3b687f');
    label(ctx, 'IAS', 30, 108);
    value(ctx, fmt(s.ias, 0), 30, 148, '#8ff3c2', 30);
    label(ctx, 'KT', 30, 169);
    box(ctx, 412, 86, 82, 235, '#3b687f');
    label(ctx, 'ALT', 425, 108);
    value(ctx, fmt(s.alt, 0), 425, 148, '#8ff3c2', 27);
    label(ctx, 'FT', 425, 169);
    label(ctx, 'VS', 30, 352);
    value(ctx, fmt(s.vsi, 0), 68, 355, '#f0d66a', 22);
    label(ctx, 'HDG', 405, 352);
    value(ctx, String(Math.round(s.hdg)).padStart(3, '0') + '°', 455, 355, '#f0d66a', 22);
    label(ctx, 'PITCH ' + fmt(s.pitch, 1) + '°', 155, 77, '#d7e6ed');
    label(ctx, 'BANK ' + fmt(s.bank, 1) + '°', 290, 77, '#d7e6ed');
  }

  function drawND(ctx, s, powered) {
    if (!base(ctx, 'ATR 72  |  NAVIGATION', powered)) return;
    const cx = 256, cy = 207, r = 130;
    ctx.strokeStyle = '#315b50';
    ctx.lineWidth = 2;
    for (const f of [0.5, 1]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * f, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-s.hdg * Math.PI / 180);
    for (let a = 0; a < 360; a += 10) {
      const rad = a * Math.PI / 180;
      const major = a % 30 === 0;
      const r1 = major ? r - 18 : r - 9;
      ctx.strokeStyle = '#b9cbd4';
      ctx.lineWidth = major ? 3 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.sin(rad) * r1, -Math.cos(rad) * r1);
      ctx.lineTo(Math.sin(rad) * r, -Math.cos(rad) * r);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = '#dce8ef';
        ctx.font = 'bold 16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(String(a / 10), Math.sin(rad) * (r - 35), -Math.cos(rad) * (r - 35) + 6);
      }
    }
    ctx.restore();
    ctx.fillStyle = '#f4d64c';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 28);
    ctx.lineTo(cx - 11, cy + 17);
    ctx.lineTo(cx + 11, cy + 17);
    ctx.closePath();
    ctx.fill();
    label(ctx, 'GS', 28, 83);
    value(ctx, fmt(s.gs, 0) + ' KT', 28, 116, '#8ff3c2', 25);
    label(ctx, 'TRK', 365, 83);
    value(ctx, String(Math.round(s.track)).padStart(3, '0') + '°', 365, 116, '#8ff3c2', 25);
    label(ctx, 'WIND', 28, 350);
    value(ctx, fmt(s.wind, 0) + ' KT', 112, 354, '#f0d66a', 22);
    label(ctx, 'HDG ' + String(Math.round(s.hdg)).padStart(3, '0') + '°', 365, 350, '#f0d66a');
  }

  function drawEngine(ctx, s, powered) {
    if (!base(ctx, 'ATR 72  |  ENGINE', powered)) return;
    const e = s.engineData || {}, each = Array.isArray(e.each) ? e.each : [];
    for (let i = 0; i < 2; i++) {
      const x = 24 + i * 246, m = each[i] || {};
      const stateText = s.engines[i] || s.engine;
      label(ctx, 'ENGINE ' + (i + 1), x, 77, '#f2d56a');
      value(ctx, stateText.toUpperCase(), x, 111, stateText === 'on' ? '#8ff3c2' : '#ffbf58', 21);
      box(ctx, x, 130, 220, 194, '#385465');
      label(ctx, 'TORQUE', x + 12, 158);
      value(ctx, fmt((m.power || 0) * 100, 0) + '%', x + 12, 193, '#8ff3c2', 29);
      label(ctx, 'PROP RPM', x + 12, 224);
      value(ctx, fmt(m.np, 0), x + 125, 224, '#e8f4fa', 22);
      label(ctx, 'ITT °C', x + 12, 258);
      value(ctx, fmt(m.itt, 0), x + 125, 258, '#e8f4fa', 22);
      label(ctx, 'FUEL FLOW', x + 12, 292);
      value(ctx, fmt((m.fuelFlow || 0) * 3600, 0) + ' kg/h', x + 125, 292, '#e8f4fa', 19);
    }
    label(ctx, 'FUEL QTY', 24, 357);
    value(ctx, fmt(s.fuelKg, 0) + ' KG', 130, 359, '#8ff3c2', 22);
  }

  function snapshot() {
    const a = window.DFS_AV && DFS_AV.state ? DFS_AV.state : {};
    const heading = Number.isFinite(a.hdg) ? a.hdg : headingMag();
    const wind = window.DFS_ATM && DFS_ATM.wind ? Math.hypot(DFS_ATM.wind.x || 0, DFS_ATM.wind.z || 0) * KT : 0;
    const track = (Math.atan2(P.vel.x, -P.vel.z) / DEG + 360) % 360;
    const engines = [];
    for (let i = 0; i < 2; i++) {
      try { engines[i] = window.DFS_ENG ? DFS_ENG.state(i) : P.engine; }
      catch (e) { engines[i] = P.engine; }
    }
    return {
      ias: Number.isFinite(a.ias) ? a.ias : P.ias * KT,
      alt: Number.isFinite(a.alt) ? a.alt : P.pos.y * FT,
      vsi: Number.isFinite(a.vsi) ? a.vsi : P.vel.y * FPM,
      pitch: Number.isFinite(a.pitch) ? a.pitch : pitchDeg(),
      bank: Number.isFinite(a.bank) ? a.bank / DEG : bankAngle() / DEG,
      hdg: heading,
      gs: Number.isFinite(a.gs) ? a.gs : P.gs * KT,
      track,
      wind,
      fuelKg: Math.max(0, AC.mf * P.fuel),
      engineData: P.engineData || {},
      engines,
      engine: P.engine
    };
  }

  function update(now) {
    if (!isATR()) {
      if (panel) panel.group.visible = false;
      return;
    }
    const p = build();
    if (!p) return;
    p.group.visible = camMode === 'cockpit';
    if (!inCockpit() || now - lastDraw < 100) return;
    lastDraw = now;
    const on = batteryOn(), s = snapshot();
    for (const screen of p.screens) {
      if (screen.type === 'pfd') drawPFD(screen.ctx, s, on);
      else if (screen.type === 'nd') drawND(screen.ctx, s, on);
      else drawEngine(screen.ctx, s, on);
      screen.texture.needsUpdate = true;
    }
  }

  function frame(now) {
    try { update(now || 0); }
    catch (e) { console.warn('[ATR72 panel] atualização interrompida:', e); }
    requestAnimationFrame(frame);
  }

  window.DFS_ATR72_PANEL = window.DFS_ATR72_PANEL || { ready: false, powered: false };
  requestAnimationFrame(frame);
})();