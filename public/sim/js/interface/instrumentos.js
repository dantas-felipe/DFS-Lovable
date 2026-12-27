'use strict';
/* =========================================================================
   INSTRUMENTOS 2D (HUD) E DO PAINEL 3D
   ========================================================================= */
function setupCanvas(cv, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return ctx;
}
const PW = 560, PH = 190, CW = 440, CHh = 50, MM = 210;
const pctx = setupCanvas($('instruments'), PW, PH), cctx = setupCanvas($('compass'), CW, CHh), mctx = setupCanvas($('minimap'), MM, MM);
const FONT = '"Segoe UI", system-ui, Arial, sans-serif';
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function dial(c, x, y, r) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  const g = c.createRadialGradient(x, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, '#232b36'); g.addColorStop(1, '#0a0d12');
  c.fillStyle = g; c.fill(); c.lineWidth = r * 0.04; c.strokeStyle = '#3a4250'; c.stroke();
}
function tick(c, x, y, a, r0, r1, w = 1.5, col = '#dfe8f5') { c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.lineWidth = w; c.strokeStyle = col; c.stroke(); }
function needle(c, x, y, a, len, w, col, tail = 0.16) {
  c.save(); c.translate(x, y); c.rotate(a);
  c.beginPath(); c.moveTo(-len * tail, -w / 2); c.lineTo(len, 0); c.lineTo(-len * tail, w / 2); c.closePath();
  c.fillStyle = col; c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 3; c.fill(); c.restore();
}
function hub(c, x, y, r = 4.5) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = '#c9d3e0'; c.fill(); }
function label(c, txt, x, y, size = 10, col = '#9fb0c8', weight = 600, align = 'center') { c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = col; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(DFS_SAFE.text(txt), x, y); }   // V12.0: nunca desenha NaN/Infinity/undefined
function digital(c, x, y, main, sub, s = 1) {
  c.font = `700 ${14 * s}px ${FONT}`; const w = Math.max(c.measureText(main).width + 14 * s, 54 * s);
  rr(c, x - w / 2, y - 11 * s, w, 21 * s, 5 * s); c.fillStyle = '#05070a'; c.fill(); c.lineWidth = 1; c.strokeStyle = '#3a4250'; c.stroke();
  label(c, main, x, y, 14 * s, '#e9f2ff', 700); if (sub) label(c, sub, x, y + 19 * s, 10 * s, '#9fb0c8', 600);
}
// ---- desenhos de instrumentos parametrizados (usados no HUD e no painel 3D) ----
function drawASI(c, x, y, r, kt, sub, s = 1) {
  dial(c, x, y, r);
  const MAX = 180, A = (v) => (135 + (clamp(v, 0, MAX) / MAX) * 270) * DEG;
  const arc = (a, b, rad, w, col) => { c.beginPath(); c.arc(x, y, rad, A(a), A(b)); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
  arc(33, 85, r * 0.83, r * 0.045, '#f4f4f4'); arc(44, 129, r * 0.91, r * 0.07, '#2fcf5a'); arc(129, 163, r * 0.91, r * 0.07, '#ffcf4a'); arc(163, 166, r * 0.91, r * 0.09, '#ff4d4d');
  for (let v = 0; v <= MAX; v += 10) tick(c, x, y, A(v), r * 0.96, r * (v % 20 ? 0.88 : 0.8), v % 20 ? r * 0.015 : r * 0.026);
  for (let v = 40; v <= MAX; v += 20) label(c, String(v), x + Math.cos(A(v)) * r * 0.66, y + Math.sin(A(v)) * r * 0.66, r * 0.14, '#dfe8f5');
  label(c, 'NÓS', x, y - r * 0.32, r * 0.12);
  if (sub !== undefined) digital(c, x, y + r * 0.42, `${Math.round(kt)} kt`, sub, s);
  needle(c, x, y, A(kt), r * 0.86, r * 0.07, '#ffffff'); hub(c, x, y, r * 0.06);
}
function drawAttitude(c, x, y, r, pitch, bank) {
  c.save(); c.beginPath(); c.arc(x, y, r * 0.97, 0, Math.PI * 2); c.clip();
  c.translate(x, y); c.rotate(-bank);
  const k = r / 32, off = clamp(pitch, -80, 80) * k;
  c.fillStyle = '#3b7fd1'; c.fillRect(-r * 2, -r * 4 + off, r * 4, r * 4);
  c.fillStyle = '#7a4f2a'; c.fillRect(-r * 2, off, r * 4, r * 4);
  c.strokeStyle = '#fff'; c.lineWidth = r * 0.03; c.beginPath(); c.moveTo(-r * 2, off); c.lineTo(r * 2, off); c.stroke();
  c.lineWidth = r * 0.018;
  for (let p = -40; p <= 40; p += 5) {
    if (!p) continue; const yy = off - p * k, w = p % 10 === 0 ? r * 0.3 : r * 0.14;
    c.beginPath(); c.moveTo(-w, yy); c.lineTo(w, yy); c.stroke();
    if (p % 10 === 0) { label(c, String(Math.abs(p)), -w - r * 0.14, yy, r * 0.12, '#fff'); label(c, String(Math.abs(p)), w + r * 0.14, yy, r * 0.12, '#fff'); }
  }
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -r * 0.8); c.lineTo(-r * 0.08, -r * 0.66); c.lineTo(r * 0.08, -r * 0.66); c.closePath(); c.fill();
  c.restore();
  c.save(); c.translate(x, y);
  for (const b of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) tick(c, 0, 0, (b - 90) * DEG, r * 0.96, r * (b % 30 === 0 ? 0.8 : 0.87), r * 0.022, '#fff');
  c.strokeStyle = '#ffcf4a'; c.lineWidth = r * 0.055; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-r * 0.52, 0); c.lineTo(-r * 0.18, 0); c.lineTo(-r * 0.1, r * 0.1); c.moveTo(r * 0.52, 0); c.lineTo(r * 0.18, 0); c.lineTo(r * 0.1, r * 0.1); c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.035, 0, Math.PI * 2); c.fillStyle = '#ffcf4a'; c.fill();
  c.restore();
  c.beginPath(); c.arc(x, y, r * 0.985, 0, Math.PI * 2); c.lineWidth = r * 0.04; c.strokeStyle = '#3a4250'; c.stroke();
}
function drawAltimeter(c, x, y, r, ft, sub, s = 1) {
  dial(c, x, y, r);
  for (let i = 0; i < 50; i++) tick(c, x, y, (i / 50) * Math.PI * 2 - Math.PI / 2, r * 0.96, r * (i % 5 ? 0.9 : 0.82), i % 5 ? r * 0.014 : r * 0.026);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2; label(c, String(i), x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68, r * 0.17, '#dfe8f5', 700); }
  label(c, 'ALT ×100 FT', x, y - r * 0.32, r * 0.11);
  if (sub !== undefined) digital(c, x, y + r * 0.42, `${Math.round(ft)} ft`, sub, s);
  needle(c, x, y, (ft / 100000) * Math.PI * 2 - Math.PI / 2, r * 0.9, r * 0.025, '#dfe8f5', 0);
  needle(c, x, y, (ft / 10000) * Math.PI * 2 - Math.PI / 2, r * 0.5, r * 0.11, '#ffcf4a');
  needle(c, x, y, ((ft % 1000) / 1000) * Math.PI * 2 - Math.PI / 2, r * 0.86, r * 0.06, '#ffffff');
  hub(c, x, y, r * 0.06);
}
function drawVSI(c, x, y, r, fpm) {
  dial(c, x, y, r);
  const A = (v) => Math.PI + clamp(v / 2000, -1, 1) * 160 * DEG;
  for (let v = -2000; v <= 2000; v += 250) tick(c, x, y, A(v), r * 0.95, r * (v % 1000 ? 0.88 : 0.79), v % 1000 ? r * 0.016 : r * 0.03);
  for (const v of [0, 500, 1000, 1500, 2000, -500, -1000, -1500, -2000]) label(c, String(Math.abs(v) / 100), x + Math.cos(A(v)) * r * 0.64, y + Math.sin(A(v)) * r * 0.64, r * 0.14, '#dfe8f5');
  label(c, '▲ SOBE', x + r * 0.24, y - r * 0.34, r * 0.12); label(c, '▼ DESCE', x + r * 0.24, y + r * 0.34, r * 0.12);
  label(c, 'V/S ×100 FT/MIN', x, y + r * 0.66, r * 0.1);
  needle(c, x, y, A(fpm), r * 0.85, r * 0.065, '#ffffff'); hub(c, x, y, r * 0.06);
}
function drawTurnCoord(c, x, y, r, turnRate, slip) {
  dial(c, x, y, r);
  label(c, 'COORDENADOR DE CURVA', x, y - r * 0.55, r * 0.085);
  for (const a of [0, -20, 20]) { tick(c, x, y, (a + 180) * DEG, r * 0.95, r * 0.8, r * 0.035); tick(c, x, y, a * DEG, r * 0.95, r * 0.8, r * 0.035); }
  label(c, 'E', x - r * 0.75, y + r * 0.3, r * 0.14, '#fff', 700); label(c, 'D', x + r * 0.75, y + r * 0.3, r * 0.14, '#fff', 700);
  label(c, '2 MIN', x, y + r * 0.62, r * 0.1);
  const tilt = clamp(turnRate / (3 * DEG), -1.6, 1.6) * 20 * DEG;
  c.save(); c.translate(x, y); c.rotate(tilt);
  c.strokeStyle = '#fff'; c.lineWidth = r * 0.07; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-r * 0.62, 0); c.lineTo(r * 0.62, 0); c.moveTo(0, -r * 0.18); c.lineTo(0, 0); c.moveTo(-r * 0.15, -r * 0.16); c.lineTo(r * 0.15, -r * 0.16); c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.09, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); c.restore();
  // inclinômetro (bola)
  rr(c, x - r * 0.42, y + r * 0.22, r * 0.84, r * 0.2, r * 0.1); c.fillStyle = '#c9b77c'; c.fill();
  c.strokeStyle = '#111'; c.lineWidth = r * 0.02; c.beginPath(); c.moveTo(x - r * 0.1, y + r * 0.22); c.lineTo(x - r * 0.1, y + r * 0.42); c.moveTo(x + r * 0.1, y + r * 0.22); c.lineTo(x + r * 0.1, y + r * 0.42); c.stroke();
  c.beginPath(); c.arc(x + clamp(-slip * 3.2, -1, 1) * r * 0.3, y + r * 0.32, r * 0.085, 0, Math.PI * 2); c.fillStyle = '#111'; c.fill();
}
function drawHeading(c, x, y, r, hdg, bug) {
  dial(c, x, y, r);
  c.save(); c.translate(x, y); c.rotate(-hdg * DEG);
  for (let d = 0; d < 360; d += 5) { const a = d * DEG - Math.PI / 2; tick(c, 0, 0, a, r * 0.95, r * (d % 10 ? 0.88 : 0.8), d % 10 ? r * 0.015 : r * 0.026); }
  for (let d = 0; d < 360; d += 30) {
    const a = d * DEG; c.save(); c.rotate(a);
    const t = { 0: 'N', 90: 'L', 180: 'S', 270: 'O' }[d] || String(d / 10);
    label(c, t, 0, -r * 0.64, r * (t.length === 1 && isNaN(t) ? 0.2 : 0.15), isNaN(t) ? '#ffcf4a' : '#fff', 700); c.restore();
  }
  if (bug !== undefined) { c.save(); c.rotate(bug * DEG); c.fillStyle = '#ff8a3a'; c.fillRect(-r * 0.07, -r * 0.98, r * 0.14, r * 0.1); c.restore(); }
  c.restore();
  c.save(); c.translate(x, y); c.fillStyle = '#ff8a3a'; c.beginPath(); c.moveTo(0, -r * 0.78); c.lineTo(-r * 0.07, -r * 0.94); c.lineTo(r * 0.07, -r * 0.94); c.closePath(); c.fill();
  c.strokeStyle = '#ffcf4a'; c.lineWidth = r * 0.05; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, -r * 0.35); c.lineTo(0, r * 0.3); c.moveTo(-r * 0.3, -r * 0.05); c.lineTo(r * 0.3, -r * 0.05); c.moveTo(-r * 0.13, r * 0.25); c.lineTo(r * 0.13, r * 0.25); c.stroke(); c.restore();
}
function drawRPM(c, x, y, r, rpm) {
  dial(c, x, y, r);
  const MAX = 3500, A = (v) => (150 + (clamp(v, 0, MAX) / MAX) * 240) * DEG;
  c.beginPath(); c.arc(x, y, r * 0.9, A(2100), A(2700)); c.lineWidth = r * 0.08; c.strokeStyle = '#2fcf5a'; c.stroke();
  c.beginPath(); c.arc(x, y, r * 0.9, A(2700), A(2740)); c.strokeStyle = '#ff4d4d'; c.lineWidth = r * 0.1; c.stroke();
  for (let v = 0; v <= MAX; v += 100) tick(c, x, y, A(v), r * 0.96, r * (v % 500 ? 0.88 : 0.8), v % 500 ? r * 0.015 : r * 0.03);
  for (let v = 0; v <= MAX; v += 500) label(c, String(v / 100), x + Math.cos(A(v)) * r * 0.64, y + Math.sin(A(v)) * r * 0.64, r * 0.16, '#dfe8f5', 700);
  label(c, 'RPM ×100', x, y + r * 0.35, r * 0.12);
  label(c, String(Math.round(rpm)).padStart(4, '0'), x, y + r * 0.6, r * 0.14, '#9fb0c8', 700);
  needle(c, x, y, A(rpm), r * 0.85, r * 0.07, '#ffffff'); hub(c, x, y, r * 0.07);
}
function drawSmallGauge(c, x, y, r, title, vals) {
  dial(c, x, y, r);
  label(c, title, x, y + r * 0.45, r * 0.18, '#9fb0c8', 700);
  vals.forEach(([v, lab, side]) => {
    const a0 = side < 0 ? Math.PI * 1.1 : -Math.PI * 0.1, a1 = side < 0 ? Math.PI * 0.6 : Math.PI * 0.4;
    for (let i = 0; i <= 4; i++) tick(c, x, y, lerp(a0, a1, i / 4), r * 0.95, r * 0.8, r * 0.04);
    label(c, lab, x + side * r * 0.45, y - r * 0.15, r * 0.2, '#fff', 700);
    needle(c, x, y, lerp(a0, a1, clamp(v, 0, 1)), r * 0.85, r * 0.09, '#ffffff');
  });
  hub(c, x, y, r * 0.1);
}
function drawADF(c, x, y, r, rel, distNm, code) {
  dial(c, x, y, r);
  for (let d = 0; d < 360; d += 30) { const a = d * DEG - Math.PI / 2; tick(c, x, y, a, r * 0.95, r * 0.8, r * 0.03); }
  label(c, 'GPS', x, y - r * 0.5, r * 0.16, '#47e08a', 700);
  label(c, code, x, y + r * 0.28, r * 0.18, '#ffcf4a', 700);
  label(c, distNm, x, y + r * 0.52, r * 0.16, '#fff', 700);
  c.save(); c.translate(x, y); c.rotate(rel * DEG);
  c.fillStyle = '#47e08a'; c.beginPath(); c.moveTo(0, -r * 0.85); c.lineTo(-r * 0.12, -r * 0.55); c.lineTo(-r * 0.03, -r * 0.55); c.lineTo(-r * 0.03, r * 0.7); c.lineTo(r * 0.03, r * 0.7); c.lineTo(r * 0.03, -r * 0.55); c.lineTo(r * 0.12, -r * 0.55); c.closePath(); c.fill();
  c.restore(); hub(c, x, y, r * 0.07);
}
function drawCDI(c, x, y, r, nav) {
  dial(c, x, y, r);
  label(c, nav.source || 'GPS', x, y - r * 0.52, r * 0.15, '#47e08a', 700);
  label(c, nav.ident || '---', x, y + r * 0.5, r * 0.16, '#ffcf4a', 700);
  label(c, nav.toFrom || '---', x, y - r * 0.28, r * 0.11, '#dfe8f5', 700);
  c.strokeStyle = '#dfe8f5'; c.lineWidth = r * 0.018;
  c.beginPath(); c.moveTo(x, y - r * 0.72); c.lineTo(x, y + r * 0.72); c.stroke();
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * r * 0.22, y - r * 0.13); c.lineTo(x + i * r * 0.22, y + r * 0.13); c.stroke(); }
  const dev = clamp(nav.cdi || 0, -1, 1) * r * 0.44; c.strokeStyle = '#ffcf4a'; c.lineWidth = r * 0.045; c.beginPath(); c.moveTo(x + dev, y - r * 0.68); c.lineTo(x + dev, y + r * 0.68); c.stroke();
  c.strokeStyle = '#ff8a3a'; c.lineWidth = r * 0.04; c.beginPath(); c.moveTo(x, y - r * 0.86); c.lineTo(x - r * 0.08, y - r * 0.68); c.lineTo(x + r * 0.08, y - r * 0.68); c.closePath(); c.stroke();
  label(c, `${Math.abs(nav.crossTrackNm).toFixed(2)} NM`, x, y + r * 0.76, r * 0.11, '#9fb0c8', 600);
}
/* ---- particularidades por aeronave (boot/frota-particular.js) ---- */
const fleetData = () => (window.DFS_FLEET && window.DFS_FLEET[window.DFS_CURRENT_AIRCRAFT]) || null;
/** Faixas da fita de velocidade: flapes (branco), operação normal (verde), atenção (amarelo), limite (vermelho), Vmca (vermelho fino) e Vyse (azul). */
function speedBands() {
  const d = fleetData(), s = d && d.spd;
  if (!s) return [[44, 129, '#2fcf5a', 0, 5], [33, 85, '#f4f4f4', 6, 2], [129, 163, '#ffcf4a', 0, 5], [163, 220, '#ff4d4d', 0, 5]];   // Cessna 172
  const top = s.vno || s.max, b = [[s.vs1, top, '#2fcf5a', 0, 5], [s.vs0, s.vfe, '#f4f4f4', 6, 2], [s.max, s.max + 200, '#ff4d4d', 0, 5], [0, s.vs0, '#ff4d4d', 0, 3]];
  if (s.vno) b.push([s.vno, s.max, '#ffcf4a', 0, 5]);
  if (s.vmca) b.push([s.vmca - 0.6, s.vmca + 0.6, '#ff4d4d', 0, 14]);
  if (s.vyse) b.push([s.vyse - 0.8, s.vyse + 0.8, '#4aa8ff', 0, 14]);
  return b;
}
/** Indicações de motor conforme o tipo: jato (N1/ITT), turboélice (torque/Np/Ng/ITT) ou pistão (MAP/RPM/CHT). */
function engineRows() {
  const d = fleetData(), ed = P.engineData; if (!d || !ed) return null;
  if (ed.each) {
    const two = (f) => ed.each.map(f).join(' | '), t = d.engine.type, kgh = (x) => Math.round(x.fuelFlow * 3600);
    const map = (x) => (x.st === 'on' ? 12 + 26 * x.power : 29.9).toFixed(0);
    if (t === 'jet') return { short: `N1 ${two((x) => Math.round(x.n1))}`, rows: [['N1 (%)', two((x) => x.n1.toFixed(0))], ['ITT (°C)', two((x) => Math.round(x.itt))], ['Fluxo (kg/h)', two(kgh)]] };
    if (t === 'turboprop') return { short: `TQ ${two((x) => Math.round(x.torque * 100))}`, rows: [['Torque (%)', two((x) => Math.round(x.torque * 100))], ['Hélice (rpm)', two((x) => Math.round(x.np))], ['Ng (%)', two((x) => Math.round(x.ng))], ['ITT (°C)', two((x) => Math.round(x.itt))], ['Fluxo (kg/h)', two(kgh)]] };
    return { short: `MAP ${two(map)}`, rows: [['MAP (inHg)', two(map)], ['RPM', two((x) => Math.round(x.np))], ['CHT (°C)', two((x) => Math.round(x.cht))], ['Fluxo (kg/h)', two(kgh)]] };
  }
  const E = d.engine, on = P.engine !== 'off', pct = (v) => Math.round((v || 0) * 100) + '%', ff = on ? Math.round((ed.fuelFlow || 0) * 3600) + ' kg/h' : '—';
  if (E.type === 'jet') return { short: `N1 ${Math.round(ed.n1 || 0)}%`, rows: [['N1', (ed.n1 || 0).toFixed(1) + ' %'], ['ITT', Math.round(ed.itt || 20) + ' °C'], ['Fluxo (total)', ff]] };
  if (E.type === 'turboprop') return { short: `TQ ${pct(ed.torque)}`, rows: [['Torque', pct(ed.torque)], ['Hélice (Np)', Math.round(ed.np || 0) + ' rpm'], ['Ng', (ed.ng || 0).toFixed(1) + ' %'], ['ITT', Math.round(ed.itt || 20) + ' °C'], ['Fluxo (total)', ff]] };
  const map = P.engine === 'on' ? 12 + 26 * (ed.power || 0) : 29.9;   // turboalimentado: ~38 inHg na potência máxima
  return { short: `${map.toFixed(0)}" ${Math.round(P.rpm)}`, rows: [['MAP', map.toFixed(1) + ' inHg'], ['RPM', String(Math.round(P.rpm))], ['CHT', Math.round(ed.cht || 20) + ' °C'], ['Fluxo (total)', ff]] };
}
function drawPower(c) {
  const x = 18, y = 30, w = 28, h = 112;
  label(c, 'POT.', x + w / 2, 17, 10);
  rr(c, x, y, w, h, 6); c.fillStyle = '#05070a'; c.fill(); c.strokeStyle = '#3a4250'; c.lineWidth = 1; c.stroke();
  const fh = (h - 6) * P.thr;
  if (fh > 0.5) { const g = c.createLinearGradient(0, y + h, 0, y); g.addColorStop(0, '#2fcf6a'); g.addColorStop(0.65, '#ffcf4a'); g.addColorStop(1, '#ff7b3a'); rr(c, x + 3, y + h - 3 - fh, w - 6, fh, 3); c.fillStyle = g; c.fill(); }
  label(c, `${Math.round(P.thr * 100)}%`, x + w / 2, y + h + 14, 13, '#e9f2ff', 700);
  const lx = 64;
  const lamp = (yy, text, col, on) => { c.beginPath(); c.arc(lx, yy, 6, 0, Math.PI * 2); c.fillStyle = on ? col : '#2b3442'; c.fill(); if (on) { c.shadowColor = col; c.shadowBlur = 10; c.fill(); c.shadowBlur = 0; } label(c, text, lx + 12, yy, 10.5, on ? '#e9f2ff' : '#7f8ea4', 600, 'left'); };
  lamp(30, P.engine === 'starting' ? 'PARTIDA' : 'MOTOR', P.engine === 'on' ? '#47e08a' : '#ffcf4a', P.engine !== 'off');
  lamp(54, `FLAPS ${Math.round(P.flapDeg)}°`, '#5ab4ff', P.flapDeg > 0.5);
  lamp(78, P.parking ? 'FREIO EST.' : 'FREIO', '#ff5a4e', P.brake > 0 && P.onGround);
  lamp(102, 'ESTOL', '#ff5a4e', P.stallSig > 0.15 && !P.onGround);
  lamp(126, `TRIM ${P.trim >= 0 ? '▲' : '▼'}${Math.abs(Math.round(P.trim * 100))}`, '#c9a0ff', Math.abs(P.trim) > 0.02);
  const er = engineRows();
  label(c, er ? er.short : `${Math.round(P.rpm)} RPM`, lx - 6, 150, 10.5, '#9fb0c8', 600, 'left');
}
// fita vertical (velocidade / altitude): bandas coloridas, marcas, leitura central
function tapeV(c, x, y, w, h, val, step, ppu, every, side, bands, txt) {
  c.save(); rr(c, x, y, w, h, 6); c.fillStyle = 'rgba(6,10,16,.88)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1; c.stroke(); c.clip();
  const mid = y + h / 2, half = h / 2 / ppu, ex = side > 0 ? x + w : x;
  for (const [a, b, col, xo, bw] of bands || []) { c.fillStyle = col; c.fillRect(side > 0 ? ex - xo - bw : ex + xo, mid - (b - val) * ppu, bw, (b - a) * ppu); }
  for (let v = Math.ceil((val - half) / step) * step; v <= val + half; v += step) {
    if (v < 0) continue; const yy = mid - (v - val) * ppu, big = Math.round(v / step) % every === 0, L = big ? 9 : 5;
    c.fillStyle = '#dfe8f5'; c.fillRect(side > 0 ? ex - 8 - L : ex + 8, yy - 0.5, L, 1);
    if (big) label(c, String(v), side > 0 ? ex - 22 : ex + 22, yy, 11, '#e9f2ff', 600, side > 0 ? 'right' : 'left');
  }
  c.restore();
  rr(c, x + 3, mid - 12, w - 6, 24, 5); c.fillStyle = '#000'; c.fill(); c.strokeStyle = '#ffcf4a'; c.lineWidth = 1.2; c.stroke();
  label(c, txt, x + w / 2, mid, 15, '#fff', 800);
}
function vsiBar(c, x, y, w, h, fpm) {
  rr(c, x, y, w, h, 6); c.fillStyle = 'rgba(6,10,16,.88)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1; c.stroke();
  const mid = y + h / 2, k = (h / 2 - 8) / 2000, v = clamp(fpm, -2000, 2000);
  for (const t of [-2000, -1000, 0, 1000, 2000]) { const yy = mid - t * k; c.fillStyle = '#9fb0c8'; c.fillRect(x + 5, yy - 0.5, 8, 1); if (t) label(c, String(Math.abs(t) / 1000), x + w - 9, yy, 9, '#9fb0c8', 600); }
  c.fillStyle = v >= 0 ? '#47e08a' : '#ffb24a'; c.fillRect(x + 16, Math.min(mid, mid - v * k), 8, Math.max(1.5, Math.abs(v * k)));
  label(c, String(Math.round(fpm / 10) * 10), x + w / 2, y + h + 12, 10, '#e9f2ff', 700);
}
function drawHUDPanel() {
  const c = pctx; c.clearRect(0, 0, PW, PH);
  rr(c, 0.5, 0.5, PW - 1, PH - 1, 14); c.fillStyle = 'rgba(9,14,22,0.74)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 1; c.stroke();
  drawPower(c); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(156, 16, 1, PH - 32);
  const av = window.DFS_AV?.state || P, kt = av.ias ?? P.ias * KT, ft = av.alt ?? P.pos.y * FT;
  label(c, 'IAS KT', 192, 10, 9); label(c, 'ALT FT', 460, 10, 9); label(c, 'V/S FPM', 524, 10, 9);
  tapeV(c, 160, 18, 64, 150, kt, 5, 2.2, 2, 1, speedBands(), String(Math.round(kt)));
  drawAttitude(c, 326, 94, 84, pitchDeg(), bankAngle());
  label(c, `G ${P.nz.toFixed(1)}`, 326 + 80, 94 + 78, 10, P.overstress ? '#ff5a4e' : '#e9f2ff', 700, 'right');
  tapeV(c, 424, 18, 72, 150, ft, 20, 0.28, 5, -1, null, String(Math.round(ft)));
  vsiBar(c, 502, 18, 50, 150, P.vel.y * FPM);
  label(c, `GS ${Math.round(P.vel.length() * KT)} kt`, 192, 181, 10, '#9fb0c8', 600); label(c, `${Math.round(P.pos.y)} m`, 460, 181, 10, '#9fb0c8', 600);
}
// painel 3D
function gaugeCanvas(key, fn) {   // g.k > 1: a tela é desenhada em resolução k vezes maior; as funções de desenho continuam usando o tamanho lógico (S, H)
  const g = AV.gauges[key]; if (!g) return; const c = g.ctx, k = g.k || 1;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, g.cv.width, g.cv.height); c.setTransform(k, 0, 0, k, 0, 0);
  fn(c, g.cv.width / k, g.cv.height / k); c.setTransform(1, 0, 0, 1, 0, 0); g.tex.needsUpdate = true;
}
function updateCockpitGauges(tgt) {
  const kt = P.ias * KT, hdg = headingMag();
  const av = window.DFS_AV?.state || P;   // V12.0: referência que faltava (o altímetro, o variômetro e os demais mostradores do Cessna paravam de atualizar)
  if (!AV.gauges.gauge_asi) return;   // demais aeronaves usam o painel do próprio modelo
  gaugeCanvas('gauge_asi', (c, S) => drawASI(c, S / 2, S / 2, S * 0.48, kt));
  gaugeCanvas('gauge_ai', (c, S) => { c.fillStyle = '#0a0d12'; c.fillRect(0, 0, S, S); drawAttitude(c, S / 2, S / 2, S * 0.48, pitchDeg(), bankAngle()); });
  gaugeCanvas('gauge_alt', (c, S) => drawAltimeter(c, S / 2, S / 2, S * 0.48, av.alt ?? P.pos.y * FT, `QNH ${(av.qnh ?? 1013.25).toFixed(0)}`));
  gaugeCanvas('gauge_vsi', (c, S) => drawVSI(c, S / 2, S / 2, S * 0.48, av.vsi ?? P.vel.y * FPM));
  gaugeCanvas('gauge_tc', (c, S) => drawTurnCoord(c, S / 2, S / 2, S * 0.48, P.turnRate, P.ay));
  const brg = tgt ? bearingTo(tgt) : 0;
  gaugeCanvas('gauge_hdg', (c, S) => drawHeading(c, S / 2, S / 2, S * 0.48, hdg, brg));
  gaugeCanvas('gauge_rpm', (c, S) => drawRPM(c, S / 2, S / 2, S * 0.48, P.rpm));
  gaugeCanvas('gauge_fuel', (c, S) => drawSmallGauge(c, S / 2, S / 2, S * 0.48, 'COMB.', (() => { const t = window.DFS_FUEL ? DFS_FUEL.levels(P) : { left: P.fuel, right: P.fuel }; return [[t.left, 'E', -1], [t.right, 'D', 1]]; })()));
  const oilT = P.engine === 'on' ? 0.45 + 0.25 * P.pf : 0.1;
  gaugeCanvas('gauge_oil', (c, S) => drawSmallGauge(c, S / 2, S / 2, S * 0.48, 'ÓLEO', [[oilT, 'T', -1], [P.engine === 'on' ? 0.55 + 0.2 * P.pf : 0, 'P', 1]]));
  const nav = window.DFS_NAVSYS ? window.DFS_NAVSYS.update() : null;
  if (nav && nav.valid) {
    gaugeCanvas('gauge_vor', (c, S) => drawCDI(c, S / 2, S / 2, S * 0.48, nav));
  } else if (tgt) {
    const d = Math.hypot(tgt.x - P.pos.x, tgt.z - P.pos.z) / 1852;
    gaugeCanvas('gauge_vor', (c, S) => drawADF(c, S / 2, S / 2, S * 0.48, wrapDeg(brg - hdg), `${d.toFixed(1)} NM`, tgt.code));
  }
  const lines = [
    ['COM1', '122.800', '121.500'], ['NAV1', '113.30', '110.50'],
    ['GPS', nav && nav.valid ? `${nav.ident} ${pad3(nav.desiredTrack)}°` : '---', nav && nav.valid ? `${nav.distanceNm.toFixed(1)} NM ${nav.crossTrackNm >= 0 ? 'R' : 'L'}` : ''],
    ['XPDR', '7000', P.onGround ? 'STBY' : 'ALT'],
  ];
  lines.forEach(([a, b, d], i) => gaugeCanvas('radio_display_' + i, (c, S) => {
    const H = 128; c.fillStyle = '#020604'; c.fillRect(0, 0, S, H);
    c.font = `700 30px "Consolas", "Courier New", monospace`; c.textBaseline = 'middle';
    c.fillStyle = '#8fff9f'; c.textAlign = 'left'; c.fillText(a, 18, H / 2);
    c.fillStyle = '#5dff7a'; c.textAlign = 'center'; c.fillText(b, S * 0.52, H / 2);
    c.fillStyle = '#3fd060'; c.textAlign = 'right'; c.fillText(d, S - 16, H / 2);
  }));
}

const bearingTo = (ap) => ((Math.atan2(ap.x - P.pos.x, -(ap.z - P.pos.z)) / DEG) + 360 + MAGVAR) % 360;   // rumo magnético
function targetAirport() {
  let best = null, bd = Infinity; const pending = airports.some((a) => !a.visited);
  for (const a of airports) { if (pending && a.visited) continue; const d = Math.hypot(a.x - P.pos.x, a.z - P.pos.z); if (d < bd) { bd = d; best = a; } }
  return best;
}
function drawCompass(hdg, tgt) {
  const c = cctx, Wd = CW, H = CHh; c.clearRect(0, 0, Wd, H);
  rr(c, 0.5, 0.5, Wd - 1, H - 1, 10); c.fillStyle = 'rgba(9,14,22,0.7)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 1; c.stroke();
  c.save(); rr(c, 0.5, 0.5, Wd - 1, H - 1, 10); c.clip();
  const ppd = 3.0;
  for (let d = Math.floor((hdg - 76) / 5) * 5; d <= hdg + 76; d += 5) {
    const x = Wd / 2 + (d - hdg) * ppd, dn = ((d % 360) + 360) % 360, major = dn % 10 === 0;
    c.fillStyle = 'rgba(233,242,255,0.75)'; c.fillRect(x - 0.5, H - (major ? 13 : 7), 1, major ? 13 : 7);
    if (dn % 30 === 0 && Math.abs(x - Wd / 2) > 30) { const card = { 0: 'N', 90: 'L', 180: 'S', 270: 'O' }[dn]; label(c, card || String(dn / 10), x, 25, card ? 14 : 12, card ? '#ffcf4a' : '#e9f2ff', 700); }
  }
  for (const ap of airports) {
    const diff = wrapDeg(bearingTo(ap) - hdg), isT = ap === tgt, col = ap.visited ? '#47e08a' : '#ffcf4a';
    if (Math.abs(diff) < 72) { const x = Wd / 2 + diff * ppd; c.fillStyle = col; c.beginPath(); c.moveTo(x, 31); c.lineTo(x - 5, 39); c.lineTo(x + 5, 39); c.closePath(); c.fill(); if (isT) label(c, ap.code, x, 13, 10, col, 700); }
    else if (isT) label(c, diff < 0 ? `◀ ${ap.code}` : `${ap.code} ▶`, diff < 0 ? 14 : Wd - 14, 13, 10, col, 700, diff < 0 ? 'left' : 'right');
  }
  c.restore();
  rr(c, Wd / 2 - 25, 3, 50, 20, 5); c.fillStyle = '#05070a'; c.fill(); c.strokeStyle = '#ffcf4a'; c.stroke();
  label(c, `${pad3(hdg)}°`, Wd / 2, 13.5, 13, '#ffffff', 700);
  c.fillStyle = '#ffcf4a'; c.beginPath(); c.moveTo(Wd / 2, H - 14); c.lineTo(Wd / 2 - 5, H - 2); c.lineTo(Wd / 2 + 5, H - 2); c.closePath(); c.fill();
}
let mapImg = null;
function drawMinimap(hdg, tgt) {
  const c = mctx, R = MM / 2, view = MAP_RANGES[mapZoom], s = (R - 6) / view, hr = hdg * DEG;
  c.clearRect(0, 0, MM, MM); c.save(); c.beginPath(); c.arc(R, R, R - 1, 0, Math.PI * 2); c.clip();
  c.fillStyle = '#143f5f'; c.fillRect(0, 0, MM, MM);
  c.translate(R, R); c.rotate(-hr);
  if (mapImg) c.drawImage(mapImg, (-HALF - P.pos.x) * s, (-HALF - P.pos.z) * s, W.size * s, W.size * s);
  for (const ap of airports) {
    const x = (ap.x - P.pos.x) * s, y = (ap.z - P.pos.z) * s, col = ap.visited ? '#47e08a' : '#ffcf4a';
    if (Math.hypot(x, y) < R - 12) {
      c.save(); c.translate(x, y); c.rotate(ap.h); const L = Math.max(ap.len * s, 8);
      c.fillStyle = '#111'; c.fillRect(-3, -L / 2 - 1, 6, L + 2); c.fillStyle = col; c.fillRect(-2, -L / 2, 4, L); c.restore();
      c.save(); c.translate(x, y); c.rotate(hr); c.font = `700 10px ${FONT}`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.75)';
      c.strokeText(ap.code, 0, -12); c.fillStyle = col; c.fillText(ap.code, 0, -12); c.restore();
    } else {
      const a = Math.atan2(y, x); c.save(); c.translate(Math.cos(a) * (R - 11), Math.sin(a) * (R - 11)); c.rotate(a);
      c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -6); c.lineTo(-5, 6); c.closePath(); c.fillStyle = col; c.globalAlpha = ap === tgt ? 1 : 0.6; c.fill(); c.globalAlpha = 1; c.restore();
    }
  }
  c.save(); c.translate(0, -(R - 13)); c.rotate(hr); label(c, 'N', 0, 0, 12, '#ff6b5e', 800); c.restore();
  c.restore();
  c.save(); c.translate(R, R); c.beginPath(); c.moveTo(0, -9); c.lineTo(7, 6); c.lineTo(0, 3); c.lineTo(-7, 6); c.closePath();
  c.fillStyle = '#ffffff'; c.strokeStyle = '#000'; c.lineWidth = 1.5; c.fill(); c.stroke(); c.restore();
  c.beginPath(); c.arc(R, R, R - 1.5, 0, Math.PI * 2); c.lineWidth = 3; c.strokeStyle = 'rgba(9,14,22,.9)'; c.stroke();
}
let toastT = 0, msgT = 0;
function toast(text, dur = 2.8) { const el = $('toast'); el.textContent = text; el.style.opacity = 1; toastT = dur; }
function showMsg(big, sub, sub2, dur) { const el = $('msg'); el.querySelector('.big').textContent = big; el.querySelector('.sub').textContent = sub; el.querySelector('.sub2').textContent = sub2 || ''; el.style.opacity = 1; msgT = dur; }
function hideMsg() { $('msg').style.opacity = 0; msgT = 0; }
let fps = 60;
window.DFS_UI = () => ({ engine: P.engine !== 'off', land: landLightOn, rud: autoRudder, pitchAssist, park: P.parking, map: mapOn, hud: hudOn, mouse: mouseFly, snd: Sound.on, dbg: dbgOn, cam: camMode,
  fl: P.flapDeg > 0.5 ? Math.round(P.flapDeg) + '°' : 'UP', trim: (P.trim >= 0 ? '▲' : '▼') + Math.abs(Math.round(P.trim * 100)), trimV: P.trim, q: QUAL[qual].name, zoom: (MAP_RANGES[mapZoom] / 1852).toFixed(1) + ' NM', flapSel: P.flapSel,
  camN: { cockpit: 'COCKPIT', chase: 'PERSEG.', tail: 'TRASEIRA', side: 'LATERAL', orbit: 'LIVRE' }[camMode], fuelS: { idle: 'CHAMAR', coming: 'A CAMINHO', ready: 'ABRIR', fueling: 'ABASTECENDO', returning: 'RETORNANDO' }[FUEL.state] });
window.DFS_STAT = () => ({ ias: P.ias * KT, agl: Math.max(0, P.pos.y - 1.4 - surfaceAt(P.pos.x, P.pos.z)) * FT, msl: P.pos.y * FT, hdg: headingMag(), fps, pwr: P.thr, comb: fKg(P.fuel),
  aut: P.fuel / ((P.engine === 'on' && P.engineData && P.engineData.propModel && P.engineData.fuelFlow > 1e-6) ? P.engineData.fuelFlow / AC.mf : (AC.burn0 + AC.burn1 * (P.engine === 'on' ? P.pf : 0.6))),   // C172 realista: consumo instantâneo do motor
  ete: (() => { const g = Math.hypot(P.vel.x, P.vel.z), tg = targetAirport(); return g > 10 ? Math.hypot(tg.x - P.pos.x, tg.z - P.pos.z) / g : -1; })() });
function updateInfo() {
  const visited = airports.filter((a) => a.visited).length, tgt = targetAirport();
  const d = Math.hypot(tgt.x - P.pos.x, tgt.z - P.pos.z), gsMs = Math.hypot(P.vel.x, P.vel.z), agl = Math.max(0, P.pos.y - 1.4 - surfaceAt(P.pos.x, P.pos.z));
  const ete = gsMs > 10 ? `${Math.floor(d / gsMs / 60)}:${String(Math.floor(d / gsMs) % 60).padStart(2, '0')} min` : '--';
  const col = tgt.visited ? 'var(--ok)' : 'var(--accent)', R = (k, v) => `<div class="row"><span class="k">${k}</span><span class="v">${v}</span></div>`;
  const wa = window.DFS_ATM && DFS_ATM.windInfoAt ? DFS_ATM.windInfoAt(P.pos.y, P.pos.x, P.pos.z) : null;
  const waTxt = wa ? `${pad3((wa.dir + MAGVAR) % 360)}° / ${Math.round(wa.kt)} kt` : '—';   // vento médio na altitude atual
  const ed = P.engineData, onC172 = !!(ed && ed.propModel && window.DFS_CURRENT_AIRCRAFT === 'c172'), F = (c) => Math.round(c * 1.8 + 32);
  const engHtml = onC172 ? `<div class="sec"><div class="st">MOTOR</div>${R('RPM', Math.round(P.rpm))}${R('MAP', (ed.map * 0.2953).toFixed(1) + ' inHg')}${R('Consumo', P.engine === 'on' ? Math.round(ed.fuelFlow * 3600 / 0.72) + ' L/h · ' + (ed.fuelFlow * 3600 / 0.72 / 3.785).toFixed(1) + ' gph' : '—')}${R('EGT · CHT', P.engine === 'on' || ed.egt > 150 ? F(ed.egt) + ' · ' + F(ed.cht) + ' °F' : '—')}${R('Mistura · magnetos', (P.mix >= 0.995 ? 'RICH' : P.mix <= 0.02 ? 'CUT' : Math.round(P.mix * 100) + '%') + ' · ' + ({ off: 'OFF', r: 'R', l: 'L', both: 'BOTH' }[P.mag] || 'BOTH'))}</div>` : '';
  const er = engineRows(), fd = fleetData();
  const fleetHtml = er ? `<div class="sec"><div class="st">${fd.engine.n > 1 ? 'MOTORES' : 'MOTOR'}</div>${er.rows.map((x) => R(x[0], x[1])).join('')}</div>` : '';
  $('info').innerHTML = `
    <div class="sec"><div class="st">VOO</div>${R('Velocidade solo', Math.round(P.vel.length() * KT) + ' kt')}${R('Altura (AGL)', Math.round(agl * FT) + ' ft')}${R('Altitude (MSL)', Math.round(P.pos.y * FT) + ' ft')}${R('Fator de carga', P.nz.toFixed(1) + ' G')}</div>
    ${engHtml}${fleetHtml}
    <div class="sec"><div class="st">${tgt.visited ? 'AERÓDROMO MAIS PRÓXIMO' : 'PRÓXIMO A DESCOBRIR'}</div><div class="dest"><b style="color:${col}">${tgt.code}</b><span>${tgt.name}</span></div>
      ${R('Distância · rumo', `${(d / 1852).toFixed(1)} NM · ${pad3(bearingTo(tgt))}°`)}${R('Tempo estimado', ete)}${R('Pista · elevação', `${tgt.numA}/${tgt.numB} · ${Math.round(tgt.elev * FT)} ft`)}</div>
    <div class="sec env"><div class="st">AMBIENTE</div>${R('Tempo', `${WX[wxKey].name} · ${wx.vis >= 20000 ? '>20' : (wx.vis / 1000).toFixed(1)} km`)}${R('Vento', `${pad3((windDir + MAGVAR) % 360)}° / ${Math.round(windKt)} kt`)}${R('Vento (alt.)', waTxt)}${R('Hora', fmtTime(timeOfDay))}</div>
    <div class="sec prog"><div class="st">PROGRESSO</div>${R('Aeródromos', `${visited}/${airports.length}`)}${R('Pontos', score)}</div>`;
  const pill = (t, on) => `<span class="pill${on ? ' on' : ''}">${t}</span>`;
  $('tr').innerHTML = pill({ cockpit: 'COCKPIT', chase: 'PERSEGUIÇÃO', tail: 'TRASEIRA', side: 'LATERAL', orbit: 'LIVRE' }[camMode], 1) + pill(pitchAssist && autoRudder ? 'ASSISTIDO' : !pitchAssist && !autoRudder ? 'REALISTA' : 'ASSIST. PARCIAL', !pitchAssist && !autoRudder) + pill('MOUSE', mouseFly) + pill('SOM', Sound.on) + pill(fps + ' FPS', 0);
  $('mapLabel').textContent = `raio ${(MAP_RANGES[mapZoom] / 1852).toFixed(1)} NM · N`;
}
