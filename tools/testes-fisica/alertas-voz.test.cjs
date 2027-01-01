'use strict';
const path = require('path'), assert = require('assert');
global.window = {};
require(path.join(__dirname, '../../public/sim/js/audio/alertas-voz.js'));
const { novo, AERO } = window.DFS_GPWS;
const base = { noSolo: false, vs: -700, kias: 140, banco: 0, altMsl: 3000, tremRetratil: true, tremBaixo: true, flapPouso: true, pertoPista: true, aFrente: null };
const voar = (f, alturas, extra) => { const ditos = []; let t = 0; for (const alt of alturas) ditos.push(...f({ ...base, t: (t += 0.5), alt, altMsl: 2000 + alt, ...extra })); return ditos; };
const desce = (de, ate, passo = 5) => Array.from({ length: Math.floor((de - ate) / passo) + 1 }, (_, i) => de - i * passo);
let n = 0; const ok = (nome, fn) => { fn(); n++; console.log('  ✓ ' + nome); };

ok('pouso estabilizado: contagem completa, em ordem, sem alertas', () => {
  assert.deepStrictEqual(voar(novo(AERO.erj145), desce(1200, 0)), [1000, 500, 400, 300].map((h) => 'altitude-' + h).concat('minimums', ...[100, 50, 40, 30, 20, 10].map((h) => 'altitude-' + h)));
});
ok('executivo só anuncia 500 e minimums', () => assert.deepStrictEqual(voar(novo(AERO.phenom100), desce(800, 0)), ['altitude-500', 'minimums']));
ok('subindo não há chamada', () => assert.deepStrictEqual(voar(novo(AERO.erj145), desce(1200, 0).reverse(), { vs: 1500 }), []));
ok('trem recolhido na final', () => assert(voar(novo(AERO.erj145), desce(480, 300), { tremBaixo: false }).includes('too-low-gear')));
ok('sem flap de pouso na final', () => assert(voar(novo(AERO.erj145), desce(230, 100), { flapPouso: false }).includes('too-low-flaps')));
ok('razão de descida excessiva: sink rate e pull up', () => {
  assert(voar(novo(AERO.erj145), desce(900, 800), { vs: -2500 }).includes('sink-rate'));
  assert(voar(novo(AERO.erj145), desce(500, 400), { vs: -3500 }).includes('pull-up'));
});
ok('terreno à frente', () => {
  assert(voar(novo(AERO.erj145), [900], { aFrente: 20, pertoPista: false }).includes('terrain'));
  assert(voar(novo(AERO.erj145), [900], { aFrente: 5, pertoPista: false }).includes('pull-up'));
});
ok('perda de altura depois da decolagem: dont sink', () => {
  const f = novo(AERO.erj145); f({ ...base, t: 0, alt: 0, noSolo: true, altMsl: 2000 });
  voar(f, [100, 200, 300, 400], { vs: 1500 });
  assert(voar(f, [380, 340, 300], { vs: -600 }).includes('dont-sink'));
});
ok('alerta não repete antes do intervalo', () => assert.strictEqual(voar(novo(AERO.erj145), [900, 900, 900, 900], { banco: 50 }).length, 1));
console.log(`\n[alertas-voz] TODOS OS ${n} TESTES PASSARAM`);
