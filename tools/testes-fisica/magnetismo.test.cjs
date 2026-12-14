'use strict';
/* MAGNETISMO, TEMPERATURA E ATC: declinação WMM por posição (UTM × Mercator), temperatura reduzida ao nível do mar e vento magnético do ATC. */
const { checker, vm, fs, ROOT } = require('./util.cjs'), T = checker('magnetismo'), ok = T.ok, near = T.near;
const mk = (extra = {}) => { const c = { console, Math, Number, Object, Date, setInterval: () => 0, ...extra }; c.window = c; vm.createContext(c); return c; };
const load = (c, rel) => vm.runInContext(fs.readFileSync(ROOT + rel, 'utf8'), c);

T.section('1) MAGVAR dinâmico (declinação + convergência UTM)');
let c = mk(); vm.runInContext('let MAGVAR = 22.4; const W = { utm: { zone: 25, south: true } };', c);
c.DFS_P = { pos: { x: 0, z: 0 } }; c.DFST = { latlon: () => [-8.2844444, -36.0108333] }; load(c, 'js/mundo/magnetismo.js'); c.DFS_MAG.update();
let mv = vm.runInContext('MAGVAR', c), st = c.DFS_MAG.state;
ok(near(st.decl, -21.29, 0.1) && near(st.conv, 0.43, 0.05) && near(mv, 21.72, 0.12), `Caruaru (UTM 25S): declinação ${st.decl.toFixed(2)}°, convergência ${st.conv.toFixed(2)}° → MAGVAR ${mv.toFixed(2)}° (antes: 22,4)`);
vm.runInContext('delete W.utm; W.origin = { lat: -3.04, lon: -60.05 };', c);
const esperado = [['Manaus', -3.04, -60.05, 17.0], ['Porto Alegre', -30.0, -51.2, 17.8], ['Rio de Janeiro', -22.9, -43.2, 23.0], ['Brasília', -15.9, -47.9, 22.15]];
for (const [n, la, lo, ex] of esperado) { c.DFST = { latlon: () => [la, lo] }; c.DFS_MAG.update(); const m = vm.runInContext('MAGVAR', c); ok(near(m, ex, 0.4) && c.DFS_MAG.state.conv === 0, `${n} (Mercator, sem convergência): MAGVAR ${m.toFixed(2)}° (esperado ≈ ${ex})`); }
c.DFST = { latlon: () => null }; const keep = vm.runInContext('MAGVAR', c); c.DFS_MAG.update(); ok(vm.runInContext('MAGVAR', c) === keep, 'sem georreferência mantém o último valor');

T.section('2) vento do ATC em rumo magnético (pistas são numeradas em rumo magnético)');
c = mk({ console }); vm.runInContext('let MAGVAR = 21.73;', c); c.DFS_P = { pos: { x: 0, z: 0 } }; c.DFS_WX_SET = () => {};
c.airports = [{ code: 'SNRU', name: 'Caruaru', x: 0, z: 0, len: 1800, wid: 30, elev: 576, hdg: 130, fx: Math.sin(130 * Math.PI / 180), fz: -Math.cos(130 * Math.PI / 180), numA: '13', numB: '31' }];
load(c, 'js/atc/atc-world.js'); c.DFS_WX_SET({ windDir: 90, windKt: 8, gustKt: 12, press: 1013, temp: 25, dew: 18, vis: 20000, cover: 0, precip: 0, name: 'x' }, true);
const w = c.DFS_ATC_WORLD.get(); ok(w.wind.dir === 112, `vento do mundo 090° → ATC fala ${w.wind.dir}° (090 + 21,73)`);
ok(JSON.stringify(w.runways[0].ids) === '["13","31"]' && w.runways[0].hdgs[0] === 130, 'pistas 13/31 com rumos magnéticos 130/310');

T.section('3) temperatura de 2 m reduzida ao nível do mar (atmosfera)');
const c2 = mk(); vm.runInContext(`class V3 { constructor(){this.x=0;this.y=0;this.z=0;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} multiplyScalar(k){this.x*=k;this.y*=k;this.z*=k;return this;} }
  const THREE = { Vector3: V3 }; const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)); const noise=()=>0; const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  const DEG=Math.PI/180, KT=1.94384; let windKt=0, windDir=0, gustT=0; const wx={gust:1,turb:1}; const surfaceAt=()=>0;`, c2);
load(c2, 'js/clima/atmosfera.js');
vm.runInContext("window.wxLive = { temp: 25, dew: 18, press: 1013.25, windKt: 5, windDir: 90, gustKt: 8, elev: 576 }; DFS_ATM.update(0.1);", c2);
ok(near(vm.runInContext('DFS_ATM.seaTempC', c2), 28.74, 0.01) && near(vm.runInContext('DFS_ATM.temperatureAt(576) - 273.15', c2), 25, 0.01), 'Caruaru (576 m): 25 °C no aeroporto → 28,74 °C ao nível do mar → volta a 25,0 °C a 576 m');
vm.runInContext("window.wxLive = { temp: 0, dew: -2, press: 1013.25, windKt: 5, windDir: 90, gustKt: 8 }; DFS_ATM.update(0.1);", c2);
ok(vm.runInContext('DFS_ATM.seaTempC', c2) === 0, '0 °C é 0 °C (antes virava 15 por causa de "|| 15")');
T.done();
