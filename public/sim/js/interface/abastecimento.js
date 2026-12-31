'use strict';
/* =========================================================================
   SERVIÇO DE ABASTECIMENTO: caminhão, mangueira e tela de abastecimento
   ========================================================================= */
const FUEL = { get JET() { const d = window.DFS_FLEET && window.DFS_FLEET[window.DFS_CURRENT_AIRCRAFT]; return !!d && d.fuel === 'jeta'; },
  get KGL() { return this.JET ? 0.80 : 0.72; },   // kg/L: Jet A ≈ 0,80; Avgas ≈ 0,72
  get CAP() { return AC.mf / this.KGL; }, get RATE() { return this.CAP / 50; },   // capacidade (L) e vazão seguem a aeronave escolhida
  state: 'idle', ap: null, f0: 0, tgt: 1, frac: 1, unit: 'kg', hose: null, worker: null, plan: null, dlg: false };
FUEL.busy = () => FUEL.state === 'ready' || FUEL.state === 'fueling';
const uvDir = (ap, v) => { const u = v.x * ap.fx + v.z * ap.fz, w = v.x * ap.rx + v.z * ap.rz, l = Math.hypot(u, w) || 1; return [u / l, w / l]; };
const fKg = (f) => f * FUEL.CAP * FUEL.KGL;
const toU = (kg) => (FUEL.unit === 'kg' ? kg : FUEL.unit === 'L' ? kg / FUEL.KGL : kg / FUEL.KGL / 3.785);
const fromU = (v) => (FUEL.unit === 'kg' ? v : FUEL.unit === 'L' ? v * FUEL.KGL : v * 3.785 * FUEL.KGL);
const fU = (f) => Math.round(toU(fKg(f))) + ' ' + FUEL.unit;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const autF = (f) => { const m = Math.round(f / ((AC.burn0 + AC.burn1 * 0.6) * 3600) * 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
function fuelRender() {
  const tag = document.querySelector('#fuelDlg .fd-tag'); if (tag) tag.textContent = FUEL.JET ? 'JET A-1' : 'AVGAS 100LL';
  const cur = P.fuel, v = clamp(FUEL.frac, 0, 1), add = v - cur, lo = Math.min(cur, v) * 100, hi = Math.max(cur, v) * 100, mc = add >= 0 ? '#ffcf4a' : '#ff5a4e'; FUEL.frac = v;
  $('fdTot').textContent = Math.round(toU(fKg(v))); $('fdU').textContent = FUEL.unit;
  const r = $('fdR'); r.value = Math.round(v * 1000); r.style.background = `linear-gradient(90deg,#3fa4ff 0 ${lo}%,${mc} ${lo}% ${hi}%,rgba(255,255,255,.1) ${hi}% 100%)`;
  $('fdBord').textContent = fU(cur); $('fdAddL').textContent = add >= 0 ? 'ADICIONAR' : 'RETIRAR'; $('fdAdd').textContent = (add >= 0 ? '+' : '−') + fU(Math.abs(add)); $('fdAdd').style.color = mc;
  $('fdLegI').style.background = mc; $('fdLegT').textContent = add >= 0 ? 'Vai entrar' : 'Vai sair';
  $('fdCap').textContent = fU(1); $('fdTime').textContent = mmss(Math.abs(add) * FUEL.CAP / FUEL.RATE); $('fdAut').textContent = autF(v);
  const no = Math.abs(add) < 0.004, go = $('fdGo'); go.disabled = no; go.textContent = no ? 'ESCOLHA OUTRO TOTAL' : add > 0 ? 'ABASTECER →' : 'DRENAR →';
  $('fdHint').textContent = no ? 'O tanque já está com esse total. Mova a barra ou use os atalhos para escolher outro.' : '';
  document.querySelectorAll('#fuelDlg [data-u]').forEach((b) => b.classList.toggle('on', b.dataset.u === FUEL.unit));
}
function fuelOpenDlg() { FUEL.dlg = true; FUEL.frac = P.fuel > 0.98 ? P.fuel : 1; keys.clear(); $('fuelDlg').classList.remove('hidden'); fuelRender(); }
function fuelCloseDlg() { FUEL.dlg = false; $('fuelDlg').classList.add('hidden'); }
function fuelClean() {
  if (FUEL.hose) { FUEL.hose.parent && FUEL.hose.parent.remove(FUEL.hose); FUEL.hose.geometry.dispose(); FUEL.hose = null; }
  if (FUEL.worker) FUEL.worker.visible = false;
  $('fuelBar').style.display = 'none';
}
function fuelReset() {
  fuelCloseDlg(); fuelClean(); FUEL.state = 'idle';
  for (const a of airports) { const T = a.truck; if (!T) continue; T.u = T.home[0]; T.v = T.home[1]; T.th = T.hth; T.path = null; T.g.position.copy(a.L(T.u, T.v, 0)); T.g.rotation.y = T.th; T.beacon.visible = false; }
}
function makeWorker() {
  const g = new THREE.Group(), mats = {};
  const peca = (pai, geo, cor, x, y, z) => { const o = new THREE.Mesh(geo, mats[cor] || (mats[cor] = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.8 }))); o.position.set(x, y, z); o.castShadow = true; pai.add(o); return o; };
  const junta = (pai, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); pai.add(j); return j; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);
  const corpo = junta(g, 0, 0, 0), tronco = junta(corpo, 0, 0.92, 0);
  peca(tronco, cap(0.19, 0.3), 0xff7a00, 0, 0.33, 0); peca(tronco, new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), 0xe8f0c0, 0, 0.27, 0);
  peca(tronco, new THREE.SphereGeometry(0.13, 12, 10), 0xd9a47e, 0, 0.75, 0);
  peca(tronco, new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff, 0, 0.79, 0);
  const lados = [-1, 1].map((s) => {
    const quadril = junta(corpo, s * 0.11, 0.92, 0); peca(quadril, cap(0.085, 0.3), 0x24304a, 0, -0.22, 0);
    const joelho = junta(quadril, 0, -0.44, 0); peca(joelho, cap(0.07, 0.3), 0x24304a, 0, -0.21, 0); peca(joelho, new THREE.BoxGeometry(0.14, 0.1, 0.26), 0x15181c, 0, -0.43, 0.05);
    const ombro = junta(tronco, s * 0.26, 0.52, 0); peca(ombro, cap(0.055, 0.2), 0xff7a00, 0, -0.15, 0);
    const cotovelo = junta(ombro, 0, -0.3, 0); peca(cotovelo, cap(0.047, 0.2), 0xd9a47e, 0, -0.14, 0);
    return { quadril, joelho, ombro, cotovelo };
  });
  g.userData = { corpo, tronco, lados }; g.visible = false; return g;
}
/* ---------- rota que contorna o avião (referencial do avião: a = à frente, b = ao lado) ---------- */
const fuelUV = (p, a, b) => [p.pu + p.fu * a - p.fv * b, p.pv + p.fv * a + p.fu * b];
const fuelAB = (p, q) => [(q[0] - p.pu) * p.fu + (q[1] - p.pv) * p.fv, -(q[0] - p.pu) * p.fv + (q[1] - p.pv) * p.fu];
function fuelCruza(p, q1, q2) {   // o trecho atravessa a zona proibida?
  const s = fuelAB(p, q1), e = fuelAB(p, q2), min = [p.tail - 5, -p.hs - 2.5], max = [p.nose + 5, p.hs + 2.5]; let t0 = 0, t1 = 1;
  for (let i = 0; i < 2; i++) {
    const d = e[i] - s[i];
    if (Math.abs(d) < 1e-9) { if (s[i] <= min[i] || s[i] >= max[i]) return false; continue; }
    const x = (min[i] - s[i]) / d, y = (max[i] - s[i]) / d; t0 = Math.max(t0, Math.min(x, y)); t1 = Math.min(t1, Math.max(x, y));
  }
  return t0 < t1;
}
function fuelRota(p, de, ate) {   // menor caminho pelos cantos em volta do avião
  const n = [de, ate]; for (const a of [p.tail - 10, p.nose + 10]) for (const b of [-p.hs - 7, p.hs + 7]) n.push(fuelUV(p, a, b));
  const custo = n.map((_, i) => (i ? Infinity : 0)), ant = [], feito = new Set();
  while (feito.size < n.length) {
    let i = -1; n.forEach((_, k) => { if (!feito.has(k) && (i < 0 || custo[k] < custo[i])) i = k; }); feito.add(i);
    n.forEach((q, k) => { const c = custo[i] + Math.hypot(q[0] - n[i][0], q[1] - n[i][1]); if (c < custo[k] && !fuelCruza(p, n[i], q)) { custo[k] = c; ant[k] = i; } });
  }
  const r = [ate]; for (let i = ant[1]; i !== undefined; i = ant[i]) r.unshift(n[i]);
  return r.length > 1 ? r : [de, ate];
}
function fuelSuave(v) {   // arredonda as esquinas e amostra a cada ~0,5 m
  const out = [v[0]];
  const reta = (q) => { const a = out[out.length - 1], l = Math.hypot(q[0] - a[0], q[1] - a[1]), k = Math.ceil(l / 0.5); for (let i = 1; i <= k; i++) out.push([a[0] + (q[0] - a[0]) * i / k, a[1] + (q[1] - a[1]) * i / k]); };
  for (let i = 1; i < v.length - 1; i++) {
    const [a, b, c] = [v[i - 1], v[i], v[i + 1]], corta = (q) => { const l = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1, k = Math.min(8, l / 2) / l; return [b[0] + (q[0] - b[0]) * k, b[1] + (q[1] - b[1]) * k]; };
    const e = corta(a), s = corta(c); reta(e);
    for (let j = 1; j <= 16; j++) { const t = j / 16, m = 1 - t; out.push([0, 1].map((x) => m * m * e[x] + 2 * m * t * b[x] + t * t * s[x])); }
  }
  reta(v[v.length - 1]); return out;
}
function fuelDirige(T, pontos) {
  const d = [0]; for (let i = 1; i < pontos.length; i++) d.push(d[i - 1] + Math.hypot(pontos[i][0] - pontos[i - 1][0], pontos[i][1] - pontos[i - 1][1]));
  T.path = { p: pontos, d, s: 0 }; T.spd = 0;
}
const fuelNo = (path, s) => { const { p, d } = path; let i = 1; while (i < d.length - 1 && d[i] < s) i++; const t = clamp((s - d[i - 1]) / (d[i] - d[i - 1] || 1), 0, 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; };
const fuelRumo = (path, s) => { const a = fuelNo(path, s - 2), b = fuelNo(path, s + 2); return Math.atan2(a[1] - b[1], b[0] - a[0]); };
function fuelParaCasa(T) {
  const p = FUEL.plan, aqui = [T.u, T.v], frente = [T.u + Math.cos(T.th) * 6, T.v - Math.sin(T.th) * 6];
  const saida = FUEL.parado ? fuelUV(p, p.nose + 9, p.side * (p.hs + 5)) : frente, antes = [T.home[0] - 9, T.home[1]];
  FUEL.parado = false; fuelDirige(T, fuelSuave([aqui, ...fuelRota(p, saida, antes), T.home]));
}
function fuelReturn(msg) {
  const ap = FUEL.ap, T = ap && ap.truck; fuelCloseDlg(); fuelClean(); if (!T) { FUEL.state = 'idle'; return; }
  FUEL.state = 'returning'; fuelParaCasa(T); if (msg) toast(msg, 4);
}
/* medidas do avião atual, para o caminhão não passar por baixo da asa */
function fuelMedidas() {
  const box = new THREE.Box3(), b = new THREE.Box3(), inv = new THREE.Matrix4(), m = new THREE.Matrix4();
  if (AV.root) {
    AV.root.updateMatrixWorld(true); inv.copy(AV.root.matrixWorld).invert();
    AV.root.traverse((o) => { if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)); if (b.max.x - b.min.x < 45) box.union(b); });
  }
  if (box.isEmpty()) return { hs: 8, nose: 7, tail: -8 };
  return { hs: clamp(Math.max(-box.min.x, box.max.x), 5, 18), nose: clamp(-box.min.z, 3, 18), tail: -clamp(box.max.z, 3, 18) };
}
function fuelCall() {
  if (state !== 'play' || P.crashed) return;
  if (window.DFS_GS && DFS_GS.busy()) return toast('Aguarde o fim do embarque');
  if (FUEL.state === 'coming') return fuelReturn('Chamada do caminhão cancelada');
  if (FUEL.state === 'ready') return fuelOpenDlg();
  if (FUEL.state !== 'idle') return toast('Aguarde o caminhão terminar…');
  let ap = null, bd = Infinity; for (const a of airports) { if (!a.truck) continue; const d = Math.hypot(a.x - P.pos.x, a.z - P.pos.z); if (d < bd) { bd = d; ap = a; } }
  if (!ap) return;
  const gs = Math.hypot(P.vel.x, P.vel.z), [pu, pv] = localUV(ap, P.pos.x, P.pos.z);
  if (!(typeof osmOnApron === 'function' && osmOnApron(ap, P.pos.x, P.pos.z)) && (typeof osmHas === 'function' && osmHas(ap) ||  Math.abs(pu - ap.apronU) > ap.apronL / 2 + 30 || pv < ap.wid / 2 + ap.off - ap.tw || pv > ap.wid / 2 + ap.off + ap.apronD + 12)) return toast('Leve o avião ao pátio do aeródromo para abastecer');
  if (P.engine !== 'off') return toast('Corte o motor (I) para abastecer');
  const T = ap.truck, [fu, fv] = uvDir(ap, P.fwd), base = { pu, pv, fu, fv, ...fuelMedidas() };
  let melhor = null;
  for (const side of [1, -1]) {
    const p = { ...base, side }, b = side * (p.hs + 3.2), entrada = fuelUV(p, p.tail - 7, b);
    const rota = [[T.u, T.v], ...fuelRota(p, [T.u + Math.cos(T.th) * 6, T.v - Math.sin(T.th) * 6], entrada), fuelUV(p, 0, b)];
    const comp = rota.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - rota[i - 1][0], q[1] - rota[i - 1][1]) : 0), 0);
    if (!melhor || comp < melhor.comp) melhor = { p, rota, comp };
  }
  FUEL.ap = ap; FUEL.plan = melhor.p; FUEL.parado = false; fuelDirige(T, fuelSuave(melhor.rota)); FUEL.state = 'coming';
  if (!P.parking) P.parking = true; FUEL.wait = 0; fuelSom();
  toast('Caminhão de abastecimento a caminho…', 4);
}
/* ---------- operador ---------- */
function fuelStart() {
  const v = clamp(FUEL.frac, 0, 1); if (Math.abs(v - P.fuel) < 0.004) return;
  const ap = FUEL.ap, p = FUEL.plan; fuelCloseDlg();
  FUEL.f0 = P.fuel; FUEL.tgt = v; FUEL.dir = v > P.fuel ? 1 : -1; FUEL.state = 'fueling';
  const L = (a, b, y = 0) => { const q = fuelUV(p, a, p.side * b); return ap.L(q[0], q[1], y); };
  const x = p.hs * 0.55; let asaY = 1.8;
  ap.grp.updateWorldMatrix(true, true);
  const malhas = []; if (AV.root) AV.root.traverseVisible((o) => { if (o.isMesh) malhas.push(o); });   // só malhas: luzes (sprites) quebram o raio
  const hit = new THREE.Raycaster(ap.grp.localToWorld(L(0, x, 9)), new THREE.Vector3(0, -1, 0)).intersectObjects(malhas, false)[0];
  if (hit) asaY = clamp(ap.grp.worldToLocal(hit.point.clone()).y, 0.9, 3.5);
  if (!FUEL.worker) { FUEL.worker = makeWorker(); ap.grp.add(FUEL.worker); } else ap.grp.add(FUEL.worker);
  const junto = p.hs + 1.5;
  Object.assign(FUEL.worker.userData, { fase: 0, t: 0, porta: L(2.8, junto), armario: L(-0.6, junto), ala: L(1.1, x), bocal: L(0, x, asaY), saida: L(-0.6, p.hs + 2, 1.1) });
  FUEL.hose = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6 })); ap.grp.add(FUEL.hose);
  FUEL.worker.visible = true; FUEL.hose.visible = false; $('fuelBar').style.display = 'block'; animaWorker(FUEL.worker, 0);
}
// fases: 0 desce, 1 espera, 2 pega, 3 leva, 4 conecta, 5 abastece, 6 retira, 7 volta, 8 espera, 9 guarda, 10 sobe
function animaWorker(w, dt) {
  const u = w.userData; u.t += dt; const f = u.fase;
  const anda = (de, ate) => Math.max(0.1, de.distanceTo(ate) / 1.2);
  const dur = [1.2, 2, 1, anda(u.armario, u.ala), 1.5, Infinity, 1.5, anda(u.ala, u.armario), 2, 1, 1.2][f];
  const k = dur === Infinity ? 0 : clamp(u.t / dur, 0, 1), andando = f === 3 || f === 7;
  if (f === 0 || f === 10) { const h = f ? k : 1 - k; w.position.lerpVectors(u.armario, u.porta, f ? k : 1 - k); w.position.y += h > 0.7 ? (h - 0.7) * 3 : 0; }
  else if (andando) w.position.lerpVectors(f === 3 ? u.armario : u.ala, f === 3 ? u.ala : u.armario, k);
  else w.position.copy(f >= 4 && f <= 6 ? u.ala : u.armario);
  const olha = f === 3 ? u.ala : f === 7 ? u.armario : f >= 4 && f <= 6 ? u.bocal : f === 10 || f === 0 ? u.porta : u.saida;
  if (Math.hypot(olha.x - w.position.x, olha.z - w.position.z) > 0.1) w.rotation.y = Math.atan2(olha.x - w.position.x, olha.z - w.position.z);
  const passo = u.t * 6, ergue = f === 4 ? k : f === 5 ? 1 : f === 6 ? 1 - k : 0, pega = f === 2 || f === 9 ? Math.sin(k * Math.PI) : 0;
  u.corpo.position.y = andando ? Math.abs(Math.cos(passo)) * 0.04 - 0.02 : 0;
  u.tronco.rotation.x = andando ? 0.08 : pega * 0.45 + ergue * 0.08;
  u.lados.forEach((l, i) => {
    const s = passo + i * Math.PI;
    l.quadril.rotation.x = andando ? -Math.sin(s) * 0.5 : 0;
    l.joelho.rotation.x = andando ? Math.max(0, Math.cos(s)) * 0.85 : 0;
    l.ombro.rotation.x = ergue ? -2 * ergue : pega ? -1.3 * pega : andando ? (i && f === 3 ? -0.6 : Math.sin(s) * 0.4) : 0;
    l.cotovelo.rotation.x = ergue ? -0.4 : andando && i && f === 3 ? -0.7 : -0.2;
  });
  // mangueira: sai do caminhão e acompanha a mão (ou fica presa na asa)
  const h = FUEL.hose;
  if (h) {
    h.visible = (f === 2 && k > 0.5) || (f > 2 && f < 9) || (f === 9 && k < 0.5);
    if (h.visible) {
      w.updateWorldMatrix(true, true);
      const mao = f >= 4 && f <= 5 && (f === 5 || k > 0.8) ? u.bocal : w.parent.worldToLocal(u.lados[1].cotovelo.localToWorld(new THREE.Vector3(0, -0.28, 0)));
      const meio = u.saida.clone().lerp(mao, 0.5); meio.y = 0.06;
      h.geometry.dispose(); h.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([u.saida, meio, mao]), 24, 0.045, 6);
    }
  }
  if (u.t >= dur) { u.fase++; u.t = 0; if (u.fase > 10) fuelReturn((FUEL.dir > 0 ? 'Abastecimento concluído · ' : 'Combustível ajustado · ') + fU(P.fuel) + ' a bordo'); }
}
/* ---------- som do motor diesel (sintetizado) ---------- */
let fuelAudio = null;
function fuelSom() {
  if (fuelAudio) return fuelAudio.ctx.resume();
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  const ctx = new C(), ganho = ctx.createGain(), filtro = ctx.createBiquadFilter(), oscs = [[38, 'sawtooth'], [57, 'square']].map(([hz, tipo]) => { const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = hz; o.connect(filtro); o.start(); return [o, hz]; });
  ganho.gain.value = 0; filtro.type = 'lowpass'; filtro.frequency.value = 220; filtro.connect(ganho); ganho.connect(ctx.destination);
  fuelAudio = { ctx, ganho, filtro, oscs };
  setInterval(() => {
    const T = FUEL.ap && FUEL.ap.truck, ativo = T && FUEL.state !== 'idle' && state === 'play' && !document.hidden;
    const dist = ativo ? camera.position.distanceTo(T.g.getWorldPosition(new THREE.Vector3())) : 0, v = (T && T.spd) || 0, t = ctx.currentTime;
    ganho.gain.setTargetAtTime(ativo ? 0.22 / (1 + dist / 12) : 0, t, 0.15);
    oscs.forEach(([o, hz]) => o.frequency.setTargetAtTime(hz * (1 + v / 6), t, 0.2)); filtro.frequency.setTargetAtTime(220 + v * 60, t, 0.2);
  }, 100);
}
function fuelUpdate(dt, t) {
  const ap = FUEL.ap, T = ap && ap.truck; if (!T) return;
  if (FUEL.state === 'coming' || FUEL.state === 'ready' || FUEL.state === 'fueling') {
    if (P.crashed || !P.onGround || Math.hypot(P.vel.x, P.vel.z) > 3 || P.engine !== 'off') fuelReturn('Abastecimento interrompido');
  }
  if (FUEL.state === 'fueling' && FUEL.worker) {
    const u = FUEL.worker.userData;
    if (u.fase === 5) {
      const st = FUEL.RATE / FUEL.CAP * dt;
      P.fuel = FUEL.dir > 0 ? Math.min(FUEL.tgt, P.fuel + st) : Math.max(FUEL.tgt, P.fuel - st);
      if (Math.abs(P.fuel - FUEL.tgt) < 1e-6) { u.fase = 6; u.t = 0; }
    }
    $('fbT').textContent = u.fase < 5 ? 'Operador preparando a mangueira' : u.fase > 5 ? 'Recolhendo a mangueira' : `${FUEL.dir > 0 ? 'Abastecendo' : 'Drenando'} ${fU(P.fuel)} / ${fU(FUEL.tgt)} · falta ${mmss(Math.abs(FUEL.tgt - P.fuel) * FUEL.CAP / FUEL.RATE)}`;
    $('fbF').style.width = (100 * Math.abs(P.fuel - FUEL.f0) / Math.max(1e-6, Math.abs(FUEL.tgt - FUEL.f0))) + '%';
    animaWorker(FUEL.worker, dt);
  }
  T.beacon.visible = FUEL.state !== 'idle' && (t % 0.9) < 0.45;
  const c = T.path;
  if (!c) T.spd = 0;
  else {
    const total = c.d[c.d.length - 1], resta = total - c.s;
    let curva = fuelRumo(c, c.s + 5) - fuelRumo(c, c.s); curva = Math.abs(Math.atan2(Math.sin(curva), Math.cos(curva)));
    const alvo = Math.min(5.5 / (1 + curva * 2.5), 0.5 + resta * 0.45);   // reduz nas curvas e ao chegar
    T.spd += clamp(alvo - T.spd, -2.5 * dt, 1 * dt); c.s = Math.min(total, c.s + T.spd * dt);
    [T.u, T.v] = fuelNo(c, c.s);
    let e = fuelRumo(c, c.s) - T.th; e = Math.atan2(Math.sin(e), Math.cos(e)); T.th += clamp(e, -1.2 * dt, 1.2 * dt);
    if (total - c.s < 0.05) {
      T.path = null; T.spd = 0;
      if (FUEL.state === 'coming') { FUEL.parado = true; FUEL.state = 'ready'; fuelOpenDlg(); toast('Caminhão ao lado do avião', 2.5); }
      else if (FUEL.state === 'returning') { FUEL.state = 'idle'; T.th = T.hth; }
    }
  }
  T.g.position.copy(ap.L(T.u, T.v, 0)); T.g.rotation.y = T.th;
  if (T.spd) T.g.traverse((o) => { if (o.userData.raio) o.rotation.x -= T.spd * dt / o.userData.raio; });   // rodas
}
$('fdR').addEventListener('input', () => { FUEL.frac = $('fdR').value / 1000; fuelRender(); });
document.querySelectorAll('#fuelDlg [data-u]').forEach((b) => b.addEventListener('click', () => { FUEL.unit = b.dataset.u; fuelRender(); }));
document.querySelectorAll('#fuelDlg [data-p]').forEach((b) => b.addEventListener('click', () => {
  const p = b.dataset.p, step = fromU(5) / (FUEL.CAP * FUEL.KGL);
  FUEL.frac = p === '-5' ? FUEL.frac - step : p === '+5' ? FUEL.frac + step : p === 'cur' ? P.fuel : +p; fuelRender();
}));
$('fdX').addEventListener('click', () => fuelReturn('Abastecimento cancelado')); $('fdC').addEventListener('click', () => fuelReturn('Abastecimento cancelado')); $('fdGo').addEventListener('click', fuelStart);
window.DFS_ACT = { fuel: fuelCall, trim(v) { P.trim = clamp(+v || 0, -1, 1); }, flap(i) { i = clamp(i, 0, AC.FLAPS.length - 1); if (P.flapSel !== i) { P.flapSel = i; toast(`Flaps ${AC.FLAPS[i]}°`); } } };
