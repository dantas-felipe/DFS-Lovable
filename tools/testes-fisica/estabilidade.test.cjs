'use strict';
/* ESTABILIDADE DO C172 SEM ASSISTÊNCIAS (modo REALISTA), com a física real do simulador.
   Prova que o avião, compensado, segura velocidade e atitude com o manche solto, que a fugóide amortece sozinha e que curvas e
   potência máxima ficam pilotáveis sem leme automático nem assistente de nariz. */
const { checker } = require('./util.cjs'), T = checker('estabilidade');
const f = (v, d = 1) => v.toFixed(d), range = (a) => Math.max(...a) - Math.min(...a);
(async () => {
  const { makeSim, trimNewton } = await require('./hil.cjs').ready();

  T.section('1) compensação por Newton em vários regimes (nível, 1500 m)');
  const trims = {};
  for (const kt of [70, 80, 90, 105]) {
    const r = trimNewton(makeSim(), kt); trims[kt] = r;
    console.log(`   IAS ${kt}: α=${f(r.alphaDeg, 2)}°  manete=${f(r.thr, 3)}  compensador=${f(r.trim, 3)}  (${r.iters} iterações)`);
    T.ok(Math.hypot(...r.resid) < 0.05 && !r.saturated, `${kt} kt: equilíbrio encontrado, sem saturar manete nem compensador`);
  }
  T.ok(trims[70].trim > trims[80].trim && trims[80].trim > trims[90].trim && trims[90].trim > trims[105].trim, 'estabilidade estática: mais nariz-alto no compensador quanto menor a velocidade');
  T.ok(trims[70].thr < trims[80].thr && trims[80].thr < trims[90].thr && trims[90].thr < trims[105].thr, 'mais velocidade pede mais manete');

  T.section('2) 120 s com o manche solto, SEM nenhuma assistência (90 kt)');
  let sim = makeSim(); trimNewton(sim, 90); sim.assists(false, false); sim.step(60);
  let pit = [], ias = [], alt = [];
  for (let t = 0; t <= 120; t += 2) { const s = sim.state(); pit.push(s.pitch); ias.push(s.ias); alt.push(s.alt); sim.step(240); }
  console.log(`   pitch ${f(Math.min(...pit))}…${f(Math.max(...pit))}°, IAS ${f(Math.min(...ias))}…${f(Math.max(...ias))} kt, altitude ${f(Math.min(...alt), 0)}…${f(Math.max(...alt), 0)} ft`);
  T.ok(range(pit) < 1.5, `atitude estável (variação de ${f(range(pit))}° em 120 s)`);
  T.ok(range(ias) < 2, `velocidade estável (variação de ${f(range(ias))} kt)`);
  T.ok(range(alt) < 400, `altitude praticamente constante (variação de ${f(range(alt), 0)} ft)`);
  T.ok(!sim.state().crashed, 'sem falha estrutural');

  T.section('3) pulso de manche (+0,2 por 1 s) e manche solto: a fugóide amortece sozinha');
  sim = makeSim(); const tr = trimNewton(sim, 90); sim.assists(false, false); sim.step(60);
  sim.input({ pitch: 0.2 }); sim.step(120); sim.input({ pitch: 0 });
  const early = [], late = []; let iasLate = [];
  for (let t = 0; t < 180; t += 1) { const s = sim.state(); if (t < 60) early.push(s.pitch); if (t >= 120) { late.push(s.pitch); iasLate.push(s.ias); } sim.step(120); }
  const pEnd = sim.state().pitch;
  console.log(`   oscilação de pitch: ${f(range(early))}° nos primeiros 60 s → ${f(range(late))}° entre 120 e 180 s; pitch final ${f(pEnd)}° (equilíbrio ${f(tr.alphaDeg)}°)`);
  T.ok(range(early) > 3, 'o pulso realmente perturba (oscilação > 3°)');
  T.ok(range(late) < 0.35 * range(early), 'a oscilação diminui bastante (amortecimento)');
  T.ok(Math.abs(pEnd - tr.alphaDeg) < 1.5, `volta ao equilíbrio (${f(pEnd)}° contra ${f(tr.alphaDeg)}°)`);
  T.ok(Math.abs(iasLate.reduce((a, b) => a + b, 0) / iasLate.length - 88) < 3, 'velocidade média volta perto da compensada');

  T.section('4) curva a 90 kt: aileron 0,35 por 1,5 s e solto');
  const turn = (rudder) => { const s = makeSim(); trimNewton(s, 90); s.assists(false, rudder); s.step(60); s.input({ roll: 0.35 }); let peak = 0, settled = 0; const bank = [];
    for (let i = 0; i < 40 * 120; i++) { if (i === 180) s.input({ roll: 0 }); s.step(1); if (i % 120 === 0) bank.push(s.state().bank); const b = Math.abs(s.get('P.beta / DEG')); peak = Math.max(peak, b); if (i > 6 * 120) settled = Math.max(settled, b); } return { peak, settled, bank, st: s.state() }; };
  const manual = turn(false), aided = turn(true);
  console.log(`   sem leme automático: pico |β| ${f(manual.peak)}°, depois de 6 s ${f(manual.settled)}°, inclinação ${f(manual.bank[3])}° → ${f(manual.bank[38])}° | com leme automático: pico ${f(aided.peak)}°, depois de 6 s ${f(aided.settled)}°`);
  T.ok(manual.peak < 6, 'guinada adversa na entrada da curva é moderada (pico |β| < 6°)');
  T.ok(manual.settled < 1.5, 'com a curva estabelecida o avião volta a ficar coordenado sem pedal (|β| < 1,5°)');
  T.ok(aided.peak <= manual.peak + 0.1 && aided.settled <= manual.settled + 0.05, 'o leme automático não piora a derrapagem');
  T.ok(manual.bank[3] > 10 && Math.abs(manual.bank[38]) < Math.abs(manual.bank[3]), 'a curva se estabelece e a espiral é estável (a inclinação diminui)');
  T.ok(!manual.st.crashed && !aided.st.crashed, 'sem falha estrutural');

  T.section('5) arremetida: compensado a 75 kt e potência cheia de repente, manche e pedais soltos (40 s)');
  sim = makeSim(); trimNewton(sim, 75); sim.assists(false, false); sim.step(60); sim.input({ thrAbs: 1.0 });
  let maxBeta = 0, maxBank = 0, maxPitch = 0, minIas = 999;
  for (let i = 0; i < 40 * 120; i++) { sim.step(1); if (i % 12 === 0) { const s = sim.state(); maxBeta = Math.max(maxBeta, Math.abs(s.beta)); maxBank = Math.max(maxBank, Math.abs(s.bank)); maxPitch = Math.max(maxPitch, s.pitch); minIas = Math.min(minIas, s.ias); } }
  const end = sim.state();
  console.log(`   |β| máx ${f(maxBeta)}°, |inclinação| máx ${f(maxBank)}°, pitch máx ${f(maxPitch)}°, IAS mín ${f(minIas, 0)} kt, rumo final ${f(end.hdg, 0)}°`);
  T.ok(!end.crashed, 'sem falha estrutural');
  T.ok(maxBeta < 5 && maxBank < 15, 'efeito de torque e fator P pilotável: derrapagem < 5° e inclinação < 15° sem pedal');
  T.ok(maxPitch < 25 && minIas > 55, 'o nariz sobe e a velocidade cai, mas sem estolar (pitch < 25°, IAS > 55 kt)');
  T.done();
})();
