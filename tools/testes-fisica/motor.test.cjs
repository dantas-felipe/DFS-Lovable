'use strict';
/* MOTOR DO C172: equilíbrio motor×hélice, partida, mistura, altitude, magnetos, falhas, moinho e desempenho no voo nivelado. */
const { checker, vm, fs, ROOT } = require('./util.cjs'), T = checker('motor'), ok = T.ok, near = T.near;
function mkCtx(file = 'js/aviao/motor.js', search = '') {
  const c = { console, Math, Number, Object, Date }; c.window = c; c.location = { search }; vm.createContext(c);
  c.toasts = []; c.toast = (m) => c.toasts.push(m);
  vm.runInContext('const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)); const DEG=Math.PI/180; window.DFS_CURRENT_AIRCRAFT="c172";', c);
  vm.runInContext(fs.readFileSync(ROOT + file, 'utf8'), c);
  return c;
}
// atmosfera ISA simples para os testes
const isa = (hFt) => { const h = hFt * 0.3048, T = 288.15 - 0.0065 * h, p = 101325 * Math.pow(T / 288.15, 5.2559); return { T, rho: p / (287.05 * T), h }; };
const AC = { propD: 2.03, mf: 144, burn0: 0.0000083, burn1: 0.000045 };
function newP(o = {}) { return Object.assign({ thr: 0, engine: 'off', starter: 0, fuel: 1, pos: { y: 0 }, rpm: 0, pf: 0, mix: 1, mag: 'both' }, o); }
function run(c, P, secs, V, atm, hook) {
  c.window.DFS_ATM = { temperatureAt: () => atm.T };
  const dt = 1 / 120; for (let i = 0; i < secs * 120; i++) { if (hook) hook(i / 120); P.pos.y = atm.h; c.DFS_ENGINE.compute(dt, P, AC, V, atm.rho); }
  return P;
}
const sl = isa(0);
let c = mkCtx();
console.log('1) Equilíbrio no nível do mar (cheio) × ajuste em Python');
const cases = [['estático', 0, 2345, 2415], ['subida 75 kt', 38.6, 2418, 2239], ['cruzeiro 117 kt', 60, 2597, 1679]];
for (const [lab, V, rpmPy, TPy] of cases) {
  const P = newP({ thr: 1, engine: 'on', pos: { y: 0 } }); P.engineState = { rpm: 700, cht: 150, oilT: 80, oilP: 0.6, map: 50, ff: 0, power: 0.2, torque: 0, egt: 500, age: 5 };
  run(c, P, 25, V, sl);
  console.log(`   ${lab}: rpm=${P.rpm.toFixed(0)} (py ${rpmPy})  T=${P.engineData.thrust.toFixed(0)} N (py ${TPy})  FF=${(P.engineData.fuelFlow * 3600 / 0.72 / 3.785).toFixed(1)} gph  EGT=${(P.engineData.egt * 1.8 + 32).toFixed(0)}°F`);
  ok(near(P.rpm, rpmPy, 15) && near(P.engineData.thrust, TPy, 40), `${lab} bate com o ajuste (rpm ±15, empuxo ±40 N)`);
}
console.log('2) Partida e marcha lenta');
let P = newP({ engine: 'starting', thr: 0 }); run(c, P, 2, 0, sl);
ok(P.rpm >= 200 && P.rpm <= 270, `motor de partida gira ~240 rpm (${P.rpm.toFixed(0)})`);
P.engine = 'on'; run(c, P, 12, 0, sl);
ok(P.engine === 'on' && near(P.rpm, 701, 25), `pega e estabiliza em marcha lenta ≈ 700 rpm (${P.rpm.toFixed(0)})`);
ok(c.toasts.length === 0, 'sem avisos indevidos');
const idleFF = P.engineData.fuelFlow * 3600 / 0.72 / 3.785; ok(idleFF > 0.8 && idleFF < 2.2, `consumo em marcha lenta ${idleFF.toFixed(2)} gph (real ≈ 1–2)`);
console.log('3) Consumo e EGT a plena potência / cruzeiro (nível do mar)');
P = newP({ thr: 1, engine: 'on' }); P.engineState = { rpm: 2300, cht: 180, oilT: 100, oilP: 0.7, map: 90, ff: 0.01, power: 0.9, torque: 0, egt: 700, age: 5 }; run(c, P, 30, 60, sl);
const gphFull = P.engineData.fuelFlow * 3600 / 0.72 / 3.785; ok(gphFull > 12.5 && gphFull < 15.5, `plena potência rico: ${gphFull.toFixed(1)} gph (real 14–17)`);
P = newP({ thr: 0.72, engine: 'on' }); P.engineState = { rpm: 2300, cht: 180, oilT: 100, oilP: 0.7, map: 70, ff: 0.007, power: 0.7, torque: 0, egt: 700, age: 5 }; run(c, P, 30, 56, sl);
const gphCr = P.engineData.fuelFlow * 3600 / 0.72 / 3.785; console.log(`   ~70% manete: rpm ${P.rpm.toFixed(0)}, ${gphCr.toFixed(1)} gph, potência ${(P.engineData.power * 100).toFixed(0)}%`);
ok(gphCr > 7.5 && gphCr < 11.5, `cruzeiro rico ${gphCr.toFixed(1)} gph (real ≈ 9–11)`);

console.log('4) Mistura: empobrecer no cruzeiro (nível do mar, 70% manete)');
const rows = [];
for (const m of [1, 0.9, 0.8, 0.74, 0.7, 0.6, 0.5, 0.4, 0.33]) {
  const Q = newP({ thr: 0.72, engine: 'on', mix: m }); Q.engineState = { rpm: 2260, cht: 180, oilT: 100, oilP: 0.7, map: 70, ff: 0.007, power: 0.7, torque: 0, egt: 700, age: 5 };
  run(c, Q, 40, 56, sl); rows.push([m, Q.engine, Q.rpm, Q.engineData.power, Q.engineData.fuelFlow * 3600 / 0.72 / 3.785, Q.engineData.egt * 1.8 + 32, Q.engineData.phi, Q.engineData.rough]);
}
console.log('   lever  estado   rpm  pot%   gph   EGT°F   φ     rough'); for (const r of rows) console.log(`   ${r[0].toFixed(2)}   ${r[1].padEnd(5)} ${r[2].toFixed(0).padStart(5)} ${(r[3] * 100).toFixed(0).padStart(4)} ${r[4].toFixed(1).padStart(6)} ${r[5].toFixed(0).padStart(6)} ${r[6].toFixed(2)}  ${r[7].toFixed(2)}`);
const egts = rows.filter((r) => r[1] === 'on').map((r) => r[5]); const peak = rows.filter((r) => r[1] === 'on').sort((a, b) => b[5] - a[5])[0];
ok(peak[0] > 0.6 && peak[0] < 0.85, `pico de EGT com a alavanca em ~${(peak[0] * 100).toFixed(0)}% (real: ~25–30% puxada)`);
ok(rows[0][4] > rows[3][4] * 1.15, 'empobrecer reduz o consumo (>15% entre rico e perto do pico)');
ok(rows[rows.length - 1][1] === 'off', 'alavanca muito pobre (33%) → o motor para');
console.log('5) Mistura e altitude (plena potência, 8000 ft)');
const a8 = isa(8000);
const rich = newP({ thr: 1, engine: 'on', mix: 1, pos: { y: a8.h } }); rich.engineState = { rpm: 2400, cht: 180, oilT: 100, oilP: 0.7, map: 70, ff: 0.007, power: 0.7, torque: 0, egt: 700, age: 5 }; run(c, rich, 30, 55, a8);
let best = null; for (const m of [0.9, 0.8, 0.7, 0.62, 0.55]) { const Q = newP({ thr: 1, engine: 'on', mix: m, pos: { y: a8.h } }); Q.engineState = Object.assign({}, rich.engineState); run(c, Q, 30, 55, a8); if (Q.engine === 'on' && (!best || Q.engineData.power > best.p)) best = { m, p: Q.engineData.power, rpm: Q.rpm, thr: Q.engineData.thrust }; }
console.log(`   8000 ft: cheio-rico → potência ${(rich.engineData.power * 100).toFixed(0)}%, ${rich.rpm.toFixed(0)} rpm, φ=${rich.engineData.phi.toFixed(2)} | melhor alavanca ${best.m} → ${(best.p * 100).toFixed(0)}%, ${best.rpm.toFixed(0)} rpm`);
ok(best.p > rich.engineData.power * 1.04, `empobrecer a 8000 ft recupera potência (+${((best.p / rich.engineData.power - 1) * 100).toFixed(0)}%)`);
ok(near(rich.engineData.power, 0.58, 0.07), `potência a 8000 ft, plena, cheio-rica ≈ 58% (real ≈ 60%) (obtido ${(rich.engineData.power * 100).toFixed(0)}%)`);
const a14 = isa(14000), Q14 = newP({ thr: 0.25, engine: 'on', mix: 1, pos: { y: a14.h } }); Q14.engineState = { rpm: 800, cht: 150, oilT: 80, oilP: 0.5, map: 20, ff: 0.001, power: 0.05, torque: 0, egt: 400, age: 5 }; run(c, Q14, 10, 45, a14);
console.log(`   14000 ft, manete 25%, cheio-rico: estado=${Q14.engine} φ=${Q14.engineData.phi.toFixed(2)}`);
console.log('6) Magnetos: teste de magnetos a ~1800 rpm');
const mk1800 = (mag) => { const Q = newP({ thr: 0.55, engine: 'on', mag }); Q.engineState = { rpm: 1800, cht: 160, oilT: 90, oilP: 0.6, map: 60, ff: 0.003, power: 0.35, torque: 0, egt: 600, age: 5 }; run(c, Q, 15, 0, sl); return Q; };
const both = mk1800('both'), R = mk1800('r'), L = mk1800('l');
const dR = both.engineState.rpm - R.engineState.rpm, dL = both.engineState.rpm - L.engineState.rpm;
console.log(`   BOTH ${both.engineState.rpm.toFixed(0)} rpm | R ${R.engineState.rpm.toFixed(0)} (queda ${dR.toFixed(0)}) | L ${L.engineState.rpm.toFixed(0)} (queda ${dL.toFixed(0)}) | diferença ${Math.abs(dR - dL).toFixed(0)}`);
ok(dR > 40 && dR <= 150 && dL > 40 && dL <= 150, 'queda por magneto entre 40 e 150 rpm (limite do POH: 150)');
ok(Math.abs(dR - dL) <= 50, 'diferença entre magnetos ≤ 50 rpm (limite do POH)');
ok(R.engine === 'on' && R.engineData.rough > 0.2, 'marcha irregular em magneto simples');
const off = newP({ thr: 0.5, engine: 'on', mag: 'off' }); off.engineState = { rpm: 1500, cht: 160, oilT: 90, oilP: 0.6, map: 60, ff: 0.003, power: 0.3, torque: 0, egt: 600, age: 5 }; c.toasts.length = 0; run(c, off, 1, 0, sl);
ok(off.engine === 'off' && /magnetos/.test(c.toasts.join()), `magnetos OFF para o motor ("${c.toasts[0]}")`);
console.log('7) Falhas de partida e alimentação');
const nc = newP({ engine: 'starting', mix: 0 }); c.toasts.length = 0; run(c, nc, 2, 0, sl); nc.engine = 'on'; run(c, nc, 1, 0, sl);
ok(nc.engine === 'off' && /não pegou/.test(c.toasts.join()) && /corte/.test(c.toasts.join()), `mistura em corte: motor não pega ("${c.toasts[0]}")`);
const nf = newP({ engine: 'on', fuel: 0, thr: 0.5 }); nf.engineState = { rpm: 1500, cht: 160, oilT: 90, oilP: 0.6, map: 60, ff: 0.003, power: 0.3, torque: 0, egt: 600, age: 5 }; c.toasts.length = 0; run(c, nf, 1, 0, sl);
ok(nf.engine === 'off' && /combustível/.test(c.toasts.join()), `sem combustível: motor para ("${c.toasts[0]}")`);
const cut = newP({ engine: 'on', thr: 0.3, mix: 1 }); cut.engineState = { rpm: 1400, cht: 160, oilT: 90, oilP: 0.6, map: 40, ff: 0.003, power: 0.2, torque: 0, egt: 600, age: 5 }; run(c, cut, 2, 0, sl); cut.mix = 0; c.toasts.length = 0; run(c, cut, 1, 0, sl);
ok(cut.engine === 'off', `puxar a mistura até o corte desliga o motor ("${c.toasts[0] || ''}")`);
console.log('8) Hélice em moinho (motor parado em voo)');
for (const [kt, lo, hi] of [[65, 600, 1100], [75, 650, 1150], [100, 1000, 1500]]) {
  const W = newP({ engine: 'off', thr: 0, pos: { y: 0 } }); W.engineState = { rpm: 1500, cht: 100, oilT: 60, oilP: 0, map: 0, ff: 0, power: 0, torque: 0, egt: 100, age: 0 }; run(c, W, 40, kt / 1.944, sl);
  console.log(`   ${kt} kt: ${W.rpm.toFixed(0)} rpm, arrasto da hélice ${W.engineData.drag.toFixed(0)} N`); ok(W.rpm > lo && W.rpm < hi, `moinho a ${kt} kt em ${lo}–${hi} rpm`);
}
console.log('9) Mergulho com manete em marcha lenta: o RPM sobe com a velocidade');
const dv = []; for (const kt of [70, 90, 110, 130, 150]) { const Q = newP({ thr: 0, engine: 'on' }); Q.engineState = { rpm: 800, cht: 120, oilT: 80, oilP: 0.5, map: 29, ff: 0.001, power: 0.05, torque: 0, egt: 400, age: 5 }; run(c, Q, 25, kt / 1.944, sl); dv.push(Q.rpm.toFixed(0)); }
console.log('   RPM a 70/90/110/130/150 kt com manete fechada:', dv.join(' / ')); ok(+dv[4] > +dv[0] + 600 && +dv[4] < 3100, 'RPM sobe com a velocidade (passo fixo)');
console.log('10) Modo clássico (?motor=classico)');
const cLeg = mkCtx('js/aviao/motor.js', '?motor=classico');
ok(cLeg.DFS_ENGINE.isLegacy() && !c.DFS_ENGINE.isLegacy(), 'flag ?motor=classico lida da URL');
const LG = newP({ thr: 0.7, engine: 'on', mix: 0, mag: 'off' }); LG.engineState = { rpm: 900, cht: 140, oilT: 80, oilP: 0.5, map: 40, ff: 0.002, power: 0.3, torque: 0 };
run(cLeg, LG, 8, 55, sl);
ok(LG.engine === 'on' && near(LG.rpm, 650 + 2050 * (0.12 + 0.88 * 0.7), 30), `clássico ignora mistura e magnetos e mantém a fórmula antiga de RPM (${LG.rpm.toFixed(0)} rpm)`);
ok(!LG.engineData.propModel, 'clássico não marca propModel (frota.js usa o empuxo antigo)');
console.log('11) Desempenho no voo nivelado (nível do mar, 1043 kg, polar do simulador CD0 0,031 · K 0,0568)');
const S = 16.2, Wt = 1043 * 9.81, CD0 = 0.031, K = 0.0568;
const drag = (V, rho) => { const q = 0.5 * rho * V * V, CL = Wt / (q * S); return q * S * (CD0 + K * CL * CL); };
const thrustAt = (thr, V, atm, mix) => { const Q = newP({ thr, engine: 'on', mix: mix ?? 1, pos: { y: atm.h } }); Q.engineState = { rpm: 1800, cht: 150, oilT: 80, oilP: 0.6, map: 60, ff: 0.003, power: 0.5, torque: 0, egt: 600, age: 10 }; run(c, Q, 25, V, atm); return { T: Math.max(0, Q.engineData.thrust), rpm: Q.rpm, ff: Q.engineData.fuelFlow }; };
const vlevel = (thr, atm) => { let best = null; for (let V = 28; V <= 90; V += 1) if (thrustAt(thr, V, atm).T >= drag(V, atm.rho)) best = { V: V * 1.944, rpm: thrustAt(thr, V, atm).rpm }; return best; };
const v100 = vlevel(1.0, sl), v70 = vlevel(0.7, sl), v50 = vlevel(0.5, sl);
console.log(`   plena ${v100.V.toFixed(0)} kt (${v100.rpm.toFixed(0)} rpm) | 70% ${v70.V.toFixed(0)} kt (${v70.rpm.toFixed(0)} rpm) | 50% ${v50.V.toFixed(0)} kt (${v50.rpm.toFixed(0)} rpm)`);
ok(v100.V > 120 && v100.V < 132 && v100.rpm <= 2700, 'plena potência nivela entre 120 e 132 kt (real ≈ 125) sem passar da faixa vermelha');
ok(v70.V > 97 && v70.V < 112 && v70.rpm > 2100 && v70.rpm < 2400, '70% de manete: 97–112 kt com 2100–2400 rpm (real ≈ 105–110 kt a 2300 rpm)');
ok(v50.V < v70.V - 10, 'manete responde: 50% é bem mais lento que 70%');
const roc = (atm, mix) => { const tas = 38.1 / Math.sqrt(atm.rho / 1.225); return Math.max(0, (thrustAt(1, tas, atm, mix).T - drag(tas, atm.rho)) * tas / Wt) * 196.85; };
const r0 = roc(sl), r8r = roc(a8, 1), r8l = roc(a8, 0.8);
console.log(`   subida em Vy: ${r0.toFixed(0)} ft/min no nível do mar | 8000 ft rico ${r8r.toFixed(0)} → ideal ${r8l.toFixed(0)}`);
ok(r0 > 800 && r0 < 1250, 'razão de subida ao nível do mar plausível (800–1250 ft/min no simulador)');
ok(r8l > r8r * 1.15, 'a 8000 ft empobrecer melhora a subida em mais de 15%');
const need = drag(33.4, sl.rho) - Wt * Math.sin(3 * Math.PI / 180);
const t20 = thrustAt(0.2, 33.4, sl), t10 = thrustAt(0.1, 33.4, sl);
ok(t10.T < need && t20.T > need * 0.8 && t20.T < need * 1.5, `aproximação a 65 kt (planeio de 3°) pede manete ≈ 0,2 (empuxo ${t20.T.toFixed(0)} N, necessário ≈ ${need.toFixed(0)} N, ${t20.rpm.toFixed(0)} rpm)`);
const endur = (thr, V, mix) => 144 / (thrustAt(thr, V, sl, mix).ff * 3600);
const eR = endur(0.72, 56), eL = endur(0.72, 56, 0.8);
ok(eR > 4.5 && eR < 6.2 && eL > eR * 1.15, `autonomia de cruzeiro: ${eR.toFixed(1)} h rico, ${eL.toFixed(1)} h empobrecido (real ≈ 5,3 / 6,4 h)`);
T.done();
