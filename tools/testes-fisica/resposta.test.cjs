'use strict';
/* RESPOSTA DOS COMANDOS (Suave · Normal · Ágil): só o caminho do comando muda; a aerodinâmica e o modo analógico ficam iguais.
   Mede, com a física real a 90 kt: tempo até 30° de inclinação (aileron total) e +10° de nariz (profundor total). */
const { checker } = require('./util.cjs'), T = checker('resposta');
const f = (v, d = 2) => v.toFixed(d);
(async () => {
  const { makeSim, trimNewton } = await require('./hil.cjs').ready();
  function resp(mode, axis, analog) {
    const s = makeSim(); trimNewton(s, 90); s.assists(false, false); s.step(60);
    s.run(`window.DFS_INPUT = { resp: '${mode}', tsens: 1 }; RAW.analog = ${analog}`);
    const base = s.state(); s.input({ [axis]: 1 }); let t = null;
    for (let i = 0; i < 4 * 120 && t === null; i++) { s.step(1); const st = s.state(); if ((axis === 'roll' ? Math.abs(st.bank - base.bank) >= 30 : Math.abs(st.pitch - base.pitch) >= 10)) t = (i + 1) / 120; }
    return t;
  }
  T.section('1) tabela e curva do toque');
  const c = makeSim().ctx;
  const probe = (e) => require('vm').runInContext(e, c);
  const rates = probe('JSON.stringify(DFS_RESP.TABLE.normal)');
  T.ok(JSON.parse(rates).pitch[0] === 0.7 && JSON.parse(rates).roll[0] === 1.8 && JSON.parse(rates).yaw[0] === 2.2 && JSON.parse(rates).pitch[1] === 2.5, 'Normal mantém as rampas de sempre (0,7 / 1,8 / 2,2 e volta 2,5 / 4 / 4)');
  T.ok(probe("window.DFS_INPUT = undefined, DFS_RESP.touchGain()") === 1 && probe("window.DFS_INPUT = { resp: 'normal', tsens: 1 }, DFS_RESP.curve(0.5)") > 0.41 && probe("DFS_RESP.curve(0.5)") < 0.43, 'sem configuração = Normal (ganho 1; curva 0,5 → 0,42)');
  T.ok(probe("window.DFS_INPUT = { resp: 'agile', tsens: 1 }, DFS_RESP.touchGain()") === 1.3 && probe("DFS_RESP.curve(0.5)") > 0.47, 'Ágil: ganho 1,3 e curva quase linear (0,5 → 0,48)');
  T.ok(probe("window.DFS_INPUT = { resp: 'agile', tsens: 5 }, DFS_RESP.touchGain()") === 2.6 && probe("window.DFS_INPUT = { resp: 'normal', tsens: 0.1 }, DFS_RESP.touchGain()") === 0.5, 'sensibilidade do toque limitada a 50–200%');
  T.ok(probe("window.DFS_INPUT = { resp: 'xyz' }, DFS_RESP.rates()") === probe('DFS_RESP.TABLE.normal'), 'valor desconhecido cai em Normal');

  T.section('2) teclado (comando em rampa): tempo até 30° de inclinação / +10° de nariz com comando total');
  const kb = {}; for (const m of ['soft', 'normal', 'agile']) { kb[m] = { roll: resp(m, 'roll', false), pitch: resp(m, 'pitch', false) }; console.log(`   ${m.padEnd(6)}: inclinar 30° em ${f(kb[m].roll)} s | +10° de nariz em ${f(kb[m].pitch)} s`); }
  T.ok(Math.abs(kb.normal.roll - 0.82) < 0.08 && Math.abs(kb.normal.pitch - 0.76) < 0.08, 'Normal igual ao de antes (0,82 s e 0,76 s)');
  T.ok(kb.agile.roll < kb.normal.roll * 0.9 && kb.agile.pitch < kb.normal.pitch * 0.75, 'Ágil responde mais rápido (inclinação −10% e nariz −25% ou mais)');
  T.ok(kb.agile.pitch - 0.32 < 0.6 * (kb.normal.pitch - 0.32) && kb.agile.roll - 0.63 < 0.5 * (kb.normal.roll - 0.63), 'o Ágil fecha a maior parte da distância até o limite aerodinâmico (analógico: 0,63 s e 0,32 s)');
  T.ok(kb.soft.roll > kb.normal.roll * 1.05 && kb.soft.pitch > kb.normal.pitch * 1.1, 'Suave é mais lento que o Normal');

  T.section('3) analógico (manche, toque, controle): a aerodinâmica não muda com o preset');
  const an = {}; for (const m of ['soft', 'normal', 'agile']) an[m] = { roll: resp(m, 'roll', true), pitch: resp(m, 'pitch', true) };
  console.log(`   analógico: inclinar 30° em ${f(an.normal.roll)} s | +10° de nariz em ${f(an.normal.pitch)} s (qualquer preset)`);
  T.ok(Math.abs(an.soft.roll - an.agile.roll) < 0.02 && Math.abs(an.soft.pitch - an.agile.pitch) < 0.02 && Math.abs(an.normal.roll - an.agile.roll) < 0.02, 'resposta analógica idêntica nos três presets');
  T.ok(an.normal.pitch < kb.normal.pitch && an.normal.roll < kb.normal.roll, 'o analógico é mais rápido que o teclado em rampa (o gargalo do teclado é a rampa)');
  T.done();
})();
