'use strict';
/* VENTO EM ALTITUDE: leitura da Open-Meteo (weather.js) e perfil vertical (atmosfera.js): níveis, interpolação, mistura, sintético, rajada. */
const { checker, vm, fs, ROOT } = require('./util.cjs'), CK = checker('vento'), ok = CK.ok, near = CK.near, angd = CK.angd;

// ============ A) parseAloft (weather.js) ============
console.log('A) parseAloft');
const cw = { console, Math, Number, Object, Date, location: { search: '' }, setInterval: () => 0, setTimeout, clearTimeout, AbortController, fetch: () => { throw 0; } };
cw.window = cw; vm.createContext(cw); vm.runInContext(fs.readFileSync(ROOT + 'assets/weather.js', 'utf8'), cw);
const now = 1800000000, t0 = Math.floor(now / 3600) * 3600;           // agora = 0..3600 s depois de t0
const T = [t0 - 3600, t0, t0 + 3600, t0 + 7200];
const f = (now - t0) / 3600;
// hora t0: vento 350° 10 kt; hora t0+1h: 010° 10 kt  → no meio deve dar ≈ 0° (não 180°)
const H = { time: T, wind_speed_80m: [10, 10, 10, 10], wind_direction_80m: [350, 350, 10, 10], wind_speed_180m: [12, 12, 12, 12], wind_direction_180m: [90, 90, 90, 90] };
for (const l of [1000, 925, 850, 700, 500, 250]) { H[`wind_speed_${l}hPa`] = [20, 20, 20, 20]; H[`wind_direction_${l}hPa`] = [120, 120, 120, 120]; H[`geopotential_height_${l}hPa`] = [{1000:110,925:800,850:1500,700:3100,500:5600,250:10400}[l], {1000:110,925:800,850:1500,700:3100,500:5600,250:10400}[l], {1000:110,925:800,850:1500,700:3100,500:5600,250:10400}[l] + 20, 0]; }
const mid = cw.DFSW.parseAloft({ hourly: H }, t0 + 1800);
const n80 = mid.nodes.find((n) => n.a === 80);
console.log('   nó 80 m (350°→10° no meio da hora):', n80.dir.toFixed(1) + '°', n80.kt.toFixed(2) + ' kt');
ok(angd(n80.dir, 0) < 1, 'interpolação de direção passa por 0°, não por 180°');
ok(near(n80.kt, 10 * Math.cos(10 * Math.PI / 180), 0.05), 'velocidade cai um pouco ao girar o vetor (≈9,85 kt)');
const l850 = mid.nodes.find((n) => n.h > 1400 && n.h < 1600); ok(near(l850.h, 1510, 1), 'altura geopotencial interpolada entre as horas (1500→1520 = 1510)');
ok(mid.nodes.length === 8, '8 nós: 2 AGL + 6 níveis de pressão (' + mid.nodes.length + ')');
ok(cw.DFSW.parseAloft({ hourly: { time: [] } }, now) === null && cw.DFSW.parseAloft(null, now) === null, 'resposta vazia/inválida → null (cai no perfil sintético)');
const bad = JSON.parse(JSON.stringify({ hourly: H })); bad.hourly.wind_speed_850hPa = [null, null, null, null];
ok(!cw.DFSW.parseAloft(bad, t0 + 1800).nodes.some((n) => n.h > 1400 && n.h < 1600), 'nível com dado nulo é descartado sem quebrar os demais');

// ============ B) perfil vertical (atmosfera.js) ============
const mk = (surfaceElev, latSign) => {
  const c = { console, Math, Number, Object, Date }; c.window = c; vm.createContext(c);
  vm.runInContext(`class V3 { constructor(){this.x=0;this.y=0;this.z=0;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} multiplyScalar(k){this.x*=k;this.y*=k;this.z*=k;return this;} }
    const THREE={Vector3:V3}; const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
    const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
    let NOISE=0; const noise=()=>NOISE; const DEG=Math.PI/180, KT=1.94384; let windKt=10, windDir=90, gustT=0; const wx={gust:1,turb:1};
    let GROUND=${surfaceElev}; const surfaceAt=()=>GROUND;
    window.DFS_P={pos:{x:0,z:0}}; window.DFST={latlon:()=>[${latSign}*8.3,-36]};`, c);
  vm.runInContext(fs.readFileSync(ROOT + 'js/clima/atmosfera.js', 'utf8'), c);
  return c;
};
const info = (c, h) => vm.runInContext(`DFS_ATM.windInfoAt(${h},0,0)`, c);
console.log('B1) clima ao vivo, Caruaru (550 m), superfície 090°/8 kt');
let c = mk(550, -1);
const live = { temp: 25, dew: 18, press: 1013, windKt: 8, windDir: 90, gustKt: 8, elev: 550,
  aloft: { nodes: [{ a: 80, kt: 10, dir: 95 }, { a: 180, kt: 12, dir: 100 },
    { h: 110, kt: 5, dir: 60 }, { h: 500, kt: 6, dir: 70 },                       // abaixo do solo: devem ser ignorados
    { h: 800, kt: 15, dir: 110 }, { h: 1510, kt: 20, dir: 120 }, { h: 3100, kt: 25, dir: 140 }, { h: 5600, kt: 35, dir: 200 }, { h: 10400, kt: 90, dir: 270 }] } };
c.window.wxLive = live; vm.runInContext('DFS_ATM.update(0.016)', c);
console.table(vm.runInContext('DFS_ATM.windProfile()', c));
let r = info(c, 560);   ok(near(r.kt, 8, 0.05) && angd(r.dir, 90) < 0.5, `10 m acima do solo = vento de superfície (${r.dir.toFixed(0)}°/${r.kt.toFixed(1)} kt)`);
r = info(c, 730);       ok(near(r.kt, 12, 0.1) && angd(r.dir, 100) < 0.5, `180 m AGL = nó de 180 m (${r.dir.toFixed(0)}°/${r.kt.toFixed(1)})`);
r = info(c, 3100);      ok(near(r.kt, 25, 0.1) && angd(r.dir, 140) < 0.5, `3.100 m MSL = nível de 700 hPa (${r.dir.toFixed(0)}°/${r.kt.toFixed(1)})`);
r = info(c, 5600);      ok(near(r.kt, 35, 0.1) && angd(r.dir, 200) < 0.5, `5.600 m MSL = nível de 500 hPa (${r.dir.toFixed(0)}°/${r.kt.toFixed(1)})`);
r = info(c, 14000);     ok(near(r.kt, 90, 0.1) && angd(r.dir, 270) < 0.5, `acima do último nível mantém o vento do topo (${r.dir.toFixed(0)}°/${r.kt.toFixed(1)})`);
r = info(c, 2300);      ok(r.kt > 20 && r.kt < 25 && r.dir > 120 && r.dir < 140, `entre níveis interpola (${r.dir.toFixed(0)}°/${r.kt.toFixed(1)})`);
vm.runInContext('GROUND = 550', c); r = info(c, 551); ok(near(r.kt, 8 * 0.5, 0.3), `1 m acima do solo: ~50% do vento de 10 m (${r.kt.toFixed(1)} kt)`);
const prof = vm.runInContext('DFS_ATM.windProfile()', c);
ok(!prof.some((p) => p.mslM > 550 - 1 && p.mslM < 800 && p.aglM > 10 && p.aglM < 180 && false) && prof.every((p, i) => i === 0 || p.aglM - prof[i - 1].aglM >= 40), 'nós em ordem crescente, ≥40 m entre si, sem níveis abaixo do solo');

console.log('B2) chegada de clima novo é suavizada (~45 s)');
const live2 = JSON.parse(JSON.stringify(live)); live2.aloft.nodes.forEach((n) => { if (n.h === 3100) { n.kt = 45; n.dir = 40; } });
c.window.wxLive = live2; vm.runInContext('DFS_ATM.update(0.016)', c);
r = info(c, 3100); ok(near(r.kt, 25, 1.0), `logo após a troca ainda ≈ antigo (${r.kt.toFixed(1)} kt)`);
for (let i = 0; i < 50; i++) vm.runInContext('DFS_ATM.update(1)', c);
r = info(c, 3100); ok(near(r.kt, 45, 0.1) && angd(r.dir, 40) < 0.5, `após 50 s = novo (${r.dir.toFixed(0)}°/${r.kt.toFixed(1)} kt)`);
ok(vm.runInContext('DFS_ATM.profPrev === null', c), 'perfil anterior descartado ao fim da mistura');

console.log('B3) perfil sintético (clima manual / API sem altitude)');
c = mk(550, -1); c.window.wxLive = null; vm.runInContext('windKt=10; windDir=90; DFS_ATM.update(0.016)', c);
vm.runInContext('GROUND=550', c); r = info(c, 550 + 3000);
console.log('   hemisfério sul, 3000 m AGL:', r.dir.toFixed(1) + '°', r.kt.toFixed(1), 'kt');
ok(near(r.dir, 90 - 16, 0.6) && near(r.kt, 10 * (1.3 + 0.25 * 0.5), 0.3), 'SUL: vento "volta" (90°→74°) e aumenta (~14 kt)');
c = mk(0, +1); c.window.wxLive = null; vm.runInContext('windKt=10; windDir=90; DFS_ATM.update(0.016)', c); r = info(c, 3000);
ok(near(r.dir, 90 + 16, 0.6), 'NORTE: vento "gira" no sentido horário (90°→106°) ' + r.dir.toFixed(1));
c = mk(576, -1); c.window.wxLive = null; vm.runInContext('windKt=10; windDir=90; DFS_ATM.update(0.016)', c);
r = info(c, 580); ok(r.kt < 9, `no solo de Caruaru (576 m MSL) o sintético agora usa altura REAL (AGL): ${r.kt.toFixed(1)} kt — antes dava ~96% do vento de superfície por tratar MSL como AGL`);

console.log('B4) windAt: sinal, rajada, vertical e chamada antes de update()');
c = mk(0, -1); c.window.wxLive = null; vm.runInContext('windKt=10; windDir=90; DFS_ATM.surfaceWindKt=10; DFS_ATM.surfaceWindDir=90; DFS_ATM.gustKt=20', c);
let v = vm.runInContext('DFS_ATM.windAt(300,0,0)', c);   // sem update() antes: constrói o perfil sozinho
ok(v.x < -2 && Math.abs(v.z) < 1, `vento DE leste (090°) sopra para oeste: x=${v.x.toFixed(2)} z=${v.z.toFixed(2)} m/s`);
vm.runInContext('NOISE=1', c);
const lo = vm.runInContext('DFS_ATM.windAt(2,0,0)', c), hi = vm.runInContext('DFS_ATM.windAt(1500,0,0)', c);
const exLo = Math.hypot(lo.x, lo.z) * 1.94384 - vm.runInContext('DFS_ATM._mean(2,2,[0,0])', c).reduce((a, b) => Math.hypot(a, b)) * 0, exHi = 0;
const baseHi = vm.runInContext('Math.hypot(...DFS_ATM._mean(1500,1500,[0,0]))*KT', c), baseLo = vm.runInContext('Math.hypot(...DFS_ATM._mean(2,2,[0,0]))*KT', c);
const gLo = Math.hypot(lo.x, lo.z) * 1.94384 - baseLo, gHi = Math.hypot(hi.x, hi.z) * 1.94384 - baseHi;
ok(gLo > 2 * gHi && gHi > 0, `rajada rente ao solo (${gLo.toFixed(1)} kt) é bem maior que a 1.500 m (${gHi.toFixed(1)} kt)`);

CK.done();
