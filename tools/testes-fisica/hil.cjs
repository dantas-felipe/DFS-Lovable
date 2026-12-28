'use strict';
/* BANCADA DE FÍSICA ("hardware-in-the-loop" sem navegador)
   Roda a física REAL do simulador (aviao/frota.js, motor, atmosfera, peso e balanceamento) dentro do Node, com terreno plano,
   sem vento e sem desenho. Serve para provar propriedades do voo (estabilidade, resposta a comandos) antes de mudar o jogo.
   Uso: const { makeSim, trimNewton } = await require('./hil.cjs').ready(); const sim = makeSim(); trimNewton(sim, 90); sim.step(120*30); sim.state() */
const { ROOT, fs, vm, loadThree } = require('./util.cjs');
const FILES = ['js/nucleo/dfs-seguro.js', 'js/nucleo/utilitarios.js', 'js/clima/atmosfera.js', 'js/aviao/seguranca-fisica.js', 'js/aviao/modelo-de-voo.js', 'js/aviao/peso-balanceamento.js', 'js/aviao/motor.js', 'js/controles/resposta-comandos.js', 'js/aviao/frota.js'];
let THREE = null;
function stub() { const f = function () { return p; }; const p = new Proxy(f, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'length' ? 0 : p), set: () => true, apply: () => p, construct: () => p, has: () => true }); return p; }
function makeCtx(preset) {
  const ctx = { console, Math, Number, Object, Date, Array, JSON, Map, Set, Promise, parseFloat, parseInt, isFinite, isNaN, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {}, performance: { now: () => Date.now() },
    location: { search: '', hash: '' }, navigator: { userAgent: 'node', getGamepads: () => [] }, localStorage: { getItem: () => null, setItem: () => {} }, requestAnimationFrame: () => 0, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => {} };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx; ctx.THREE = THREE; Object.assign(ctx, preset); ctx.document = stub(); vm.createContext(ctx); return ctx;
}
// carrega os scripts em ordem; cada ReferenceError (DOM, áudio, modelos 3D...) vira um "stub" e a carga recomeça do zero
function buildWorld(files, preset) {
  const names = [];
  for (let it = 0; it < 150; it++) {
    const ctx = makeCtx(preset); for (const n of names) ctx[n] = stub(); let failed = null;
    for (const f of files) {
      try { vm.runInContext(fs.readFileSync(ROOT + f, 'utf8'), ctx, { filename: f }); }
      catch (e) { const m = /^(\w+) is not defined/.exec(e.message || ''); if (m && e.name === 'ReferenceError' && !names.includes(m[1])) { names.push(m[1]); failed = 1; break; } throw new Error(f + ': ' + e.name + ': ' + e.message); }
    }
    if (!failed) return ctx;
  }
  throw new Error('buildWorld: não convergiu');
}
function makeSim(preset = {}, { extra = [], semAP = false, prelude = '' } = {}) {
  const ctx = buildWorld([...FILES, ...extra], { DFS_ASSETS: new Proxy({}, { get: () => 'x.glb' }), ...preset });
  const run = (c) => vm.runInContext(c, ctx);
  run(`let pitchAssist = false, pitchAssistTarget = 0, autoRudder = false, mouseFly = false;
       ${semAP ? '' : "var AP = { on: false, spd: false, appr: false, gsCap: false, lat: 'ROL' };"}
       var RAW = { pitch: 0, roll: 0, yaw: 0, thr: 0, thrAbs: null, brake: false, analog: true };
       function readInput() { return RAW; }
       function surfaceAt() { return 0; } function heightAt() { return 0; } function waterAt() { return 0; }
       var wx = { gust: 0, turb: 0, key: 'clear' };`);
  const sim = {
    ctx, run, get: (e) => run(e),
    input: (o) => run(`Object.assign(RAW, ${JSON.stringify(o)})`),
    assists: (pitch, rudder) => run(`pitchAssist = ${!!pitch}; autoRudder = ${!!rudder}; if (pitchAssist) pitchAssistTarget = pitchDeg();`),
    step(n = 1, dt = 1 / 120) {
      for (let i = 0; i < n; i++) for (let tries = 0; tries < 30; tries++) {
        try { ctx.DFS_ATM.update(dt); vm.runInContext(`physicsStep(${dt})`, ctx); break; }
        catch (e) { const m = /^(\w+) is not defined/.exec(e.message || ''); if (m && e.name === 'ReferenceError') ctx[m[1]] = stub(); else throw e; }
      }
    },
    state: () => run(`({ pitch: pitchDeg(), bank: bankAngle() / DEG, hdg: headingDeg(), ias: P.ias * KT, alt: P.pos.y / 0.3048, vs: P.vel.y * 196.85, alpha: P.alpha / DEG, beta: P.beta / DEG, thr: P.thr, trim: P.trim, q: P.w.y / DEG, nz: P.nz, rpm: P.rpm, crashed: P.crashed })`),
  };
  return sim;
}
/** Equilíbrio em voo nivelado por Newton sobre a física real: incógnitas (α, manete, compensador); equações: aceleração ao longo da
 *  trajetória = 0, aceleração vertical = 0 e aceleração de arfagem = 0. Deixa o avião compensado, no ponto, com o manche solto. */
function trimNewton(sim, iasKt, { alt = 1500, flap = 0, fuel = 0.6 } = {}) {
  sim.run(`function __setup(V, altM, a, thr, trim, flap, fuel) {
      P.parking = false; P.onGround = false; P.crashed = false; P.wasFlying = true; P.engine = 'on'; P.starter = 2;
      P.pos.set(0, altM, 0); P.q.setFromEuler(new THREE.Euler(a * DEG, 0, 0, 'YXZ')); basis();
      P.vel.set(0, 0, -V); P.w.set(0, 0, 0); P.thr = thr; P.trim = trim; P.mix = 1; P.mag = 'both'; P.fuel = fuel;
      P.flapSel = flap; P.flapDeg = AC.FLAPS ? AC.FLAPS[flap] : 0; P.de = -trim * AC.trimDe; P.da = 0; P.dr = 0; P.inp = { pitch: 0, roll: 0, yaw: 0 };
      RAW.pitch = 0; RAW.roll = 0; RAW.yaw = 0; RAW.thrAbs = thr;
      const rho = DFS_ATM.densityAt(altM);
      P.engineState = { rpm: 2000, cht: 150, oilT: 90, oilP: 0.7, map: 70, ff: 0.007, power: 0.6, torque: 0, egt: 650, age: 10, clock: 0, rough: 0 };
      for (let i = 0; i < 900; i++) DFS_ENGINE.compute(1 / 120, P, AC, V, rho);
    }`);
  const sigma = sim.get('DFS_ATM.densityAt(' + alt + ') / 1.225'), V = iasKt / 1.944 / Math.sqrt(sigma), dt = 1 / 120;
  const resid = (x) => {
    sim.run(`__setup(${V}, ${alt}, ${x[0]}, ${x[1]}, ${x[2]}, ${flap}, ${fuel})`);
    const v0 = sim.get('({ s: P.vel.length(), y: P.vel.y, q: P.w.y })'); sim.step(1); const v1 = sim.get('({ s: P.vel.length(), y: P.vel.y, q: P.w.y })');
    return [(v1.s - v0.s) / dt, (v1.y - v0.y) / dt, (v1.q - v0.q) / dt];
  };
  const solve3 = (A, b) => { const M = A.map((r, i) => [...r, b[i]]);
    for (let i = 0; i < 3; i++) { let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]];
      for (let r = i + 1; r < 3; r++) { const f = M[r][i] / M[i][i]; for (let c = i; c < 4; c++) M[r][c] -= f * M[i][c]; } }
    const x = [0, 0, 0]; for (let i = 2; i >= 0; i--) { let s = M[i][3]; for (let c = i + 1; c < 3; c++) s -= M[i][c] * x[c]; x[i] = s / M[i][i]; } return x; };
  let x = [3, 0.6, 0.2], r = resid(x), iters = 0; const h = [0.15, 0.015, 0.015];
  for (; iters < 25; iters++) {
    const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let j = 0; j < 3; j++) { const xp = x.slice(); xp[j] += h[j]; const rp = resid(xp); for (let i = 0; i < 3; i++) J[i][j] = (rp[i] - r[i]) / h[j]; }
    const dx = solve3(J, r.map((v) => -v)); let lam = 1, xn, rn;
    for (let k = 0; k < 6; k++) { xn = [x[0] + lam * dx[0], Math.min(1, Math.max(0, x[1] + lam * dx[1])), Math.max(-1, Math.min(1, x[2] + lam * dx[2]))]; rn = resid(xn); if (Math.hypot(...rn) < Math.hypot(...r)) break; lam /= 2; }
    x = xn; r = rn; if (Math.hypot(...r) < 1e-3) break;
  }
  sim.run(`__setup(${V}, ${alt}, ${x[0]}, ${x[1]}, ${x[2]}, ${flap}, ${fuel})`); sim.run('P.inp = { pitch: 0, roll: 0, yaw: 0 }');
  return { iasKt, alt, alphaDeg: x[0], thr: x[1], trim: x[2], resid: r, iters, saturated: Math.abs(x[2]) > 0.98 || x[1] > 0.995 || x[1] < 0.005 };
}
async function ready() { if (!THREE) THREE = await loadThree(); return { makeSim, trimNewton }; }
module.exports = { ready };
