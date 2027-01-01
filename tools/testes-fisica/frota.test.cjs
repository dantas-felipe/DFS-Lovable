'use strict';
/* FROTA: cada aeronave de boot/frota-dados.js, com a física real — parada no solo, decolagem, cruzeiro e aproximação. */
const { checker, read, vm } = require('./util.cjs'), T = checker('frota');
const f = (v, d = 0) => v.toFixed(d);
const c = { window: {} }; vm.createContext(c); vm.runInContext(read('js/boot/frota-dados.js'), c); vm.runInContext(read('js/boot/frota-particular.js'), c);
const FLEET = c.window.DFS_FLEET;
(async () => {
  const { makeSim, trimNewton } = await require('./hil.cjs').ready();
  const load = (id) => {
    const sim = makeSim({ DFS_FLEET: FLEET });
    sim.run(`window.DFS_CURRENT_AIRCRAFT = '${id}';
      Object.assign(AC, JSON.parse(JSON.stringify(DFS_FLEET['${id}'].profile)));
      var AV = (() => { const g = DFS_FLEET['${id}'].geo, off = Number(g.cgOffsetZ) || 0, V = (a) => new THREE.Vector3(a[0], a[1], a[2] + off), tx = g.tip[0] * 0.97, w = g.wheels;
        return { root: new THREE.Group(), parts: {}, base: {}, propR: g.propR || 0.1,
          radius: { L: w.L[3], R: w.R[3], N: w.N[3], BF: 0.02, BR: 0.02 },
          pts: { gearL: V(w.L), gearR: V(w.R), gearN: (() => { const n = V(w.N); if ('${id}' === 'atr72') n.y -= Math.max(0, (w.L[3] - w.L[1] - 0.09) - (w.N[3] - w.N[1] - 0.025)); return n; })(), eye: V(g.eye), bellyF: V(g.bellyF), bellyR: V(g.bellyR), tail: V(g.tail), fin: V(g.fin), nose: V(g.nose),
            wingL: new THREE.Vector3(-tx, g.tip[1], g.tip[2] + off), wingR: new THREE.Vector3(tx, g.tip[1], g.tip[2] + off), hub: g.hubs.length ? V(g.hubs[0]) : V(g.nose), hubs: g.hubs.map(V) } }; })();
      var colliders = [];`);
    return sim;
  };
  for (const [id, d] of Object.entries(FLEET)) {
    T.section(`\n${d.name}`);
    const P = d.profile, vr = d.appr.fin * 0.95;
    // parado no solo e decolagem com 1 ponto de flape, puxando o manche na velocidade de rotação
    let sim = load(id);
    sim.run(`P.pos.set(0, ${-d.geo.wheels.L[1] + d.geo.wheels.L[3] - 0.08}, 0); P.q.identity(); basis(); P.vel.set(0,0,0); P.w.set(0,0,0); P.parking = true; P.engine = 'on'; P.mix = 1; P.mag = 'both'; P.fuel = 1; P.flapSel = 1; P.flapDeg = 10; P.onGround = true;
      for (const k of ['L','R','N','T','BF','BR']) P.gear[k] = { comp: 0, prev: 0, spin: 0, contact: false, touchV: 0, warned: false };`);
    sim.input({ thrAbs: 0 }); sim.step(120 * 6);
    let s = sim.state();
    T.ok(!s.crashed && sim.get('P.vel.length()') < 0.5 && Math.abs(s.pitch) < 4 && Math.abs(s.bank) < 1, `parado no pátio (atitude ${f(s.pitch, 1)}°, inclinação ${f(s.bank, 1)}°, ${f(sim.get('P.vel.length()'), 2)} m/s)`);
    sim.run('P.parking = false'); sim.input({ thrAbs: 1 });
    let t = 0, liftoff = null, roll = 0;
    for (; t < 90 && !sim.state().crashed; t += 0.1) {
      s = sim.state();
      const pitchCmd = s.ias > vr ? Math.max(-0.5, Math.min(0.8, (8 - s.pitch) * 0.12 - s.q * 0.08)) : 0;
      sim.input({ pitch: pitchCmd, roll: Math.max(-0.3, Math.min(0.3, -s.bank * 0.04)), yaw: Math.max(-0.4, Math.min(0.4, -((s.hdg + 180) % 360 - 180) * 0.08)) });
      sim.step(12);
      if (!liftoff && !sim.get('P.onGround') && s.alt * 0.3048 > -d.geo.wheels.L[1] + 3) { liftoff = sim.state().ias; roll = Math.abs(sim.get('P.pos.z')); }
      if (s.alt > 500) break;
    }
    s = sim.state();
    T.ok(!s.crashed && liftoff && s.alt > 500, `decola: sai do chão a ${f(liftoff || 0)} kt após ${f(roll)} m, ${f(s.alt)} ft em ${f(t)} s${s.crashed ? ' (BATEU)' : ''}`);
    // cruzeiro nivelado compensado e manche solto
    sim = load(id); let r = trimNewton(sim, d.crz.ias * 0.9, { alt: 1500 });
    T.ok(Math.hypot(...r.resid) < 0.1 && !r.saturated, `cruzeiro ${f(r.iasKt)} kt: compensa (α ${f(r.alphaDeg, 1)}°, manete ${f(r.thr * 100)}%, comp ${f(r.trim, 2)})`);
    sim.assists(false, false); sim.step(120 * 60); s = sim.state();
    T.ok(!s.crashed && Math.abs(s.bank) < 15 && Math.abs(s.ias - r.iasKt) < 12, `60 s manche solto: ${f(s.ias)} kt, inclinação ${f(s.bank, 1)}°`);
    // resposta de rolagem
    sim.input({ roll: 0.6 }); sim.step(120 * 3); s = sim.state();
    T.ok(!s.crashed && s.bank > 12 && s.bank < 130, `aileron: ${f(s.bank)}° de inclinação em 3 s`);
    // aproximação com flape cheio e trem baixado
    sim = load(id); r = trimNewton(sim, d.appr.fin + 5, { alt: 500, flap: P.FLAPS.length - 1, fuel: 0.4 });
    T.ok(Math.hypot(...r.resid) < 0.1 && !r.saturated && r.alphaDeg < 13, `aproximação ${f(r.iasKt)} kt flape cheio (α ${f(r.alphaDeg, 1)}°, manete ${f(r.thr * 100)}%, comp ${f(r.trim, 2)})`);
  }
  // ATR72: a bequilha precisa tocar o solo para transmitir a direção durante o taxiamento.
  T.section('ATR72 taxi: contato da bequilha e resposta de guinada');
  T.ok(FLEET.atr72.profile.steerDeg === 30, 'ATR72 limita o esterçamento da bequilha a 30°');
  let taxi = load('atr72');
  taxi.run(`P.pos.set(0, 0, 0); P.q.identity(); basis(); placeOnGround();
    P.vel.set(0, 0, -4); P.w.set(0, 0, 0); P.onGround = true; P.parking = false;
    P.engine = 'on'; P.thr = 0.15;`);
  taxi.input({ yaw: 0, thrAbs: 0.15 });
  taxi.step(1);
  T.ok(taxi.get('P.gear.N.contact'), 'bequilha dianteira em contato com o solo desde o início do táxi');
  const taxiHeading0 = taxi.state().hdg;
  taxi.input({ yaw: 0.55, thrAbs: 0.15 });
  let maxNoseLoad = 0, maxNoseSide = 0, maxNoseYawMoment = 0, sumNoseLoad = 0, sumNoseSide = 0, sumNoseYawMoment = 0, contactFrames = 0, maxYawRate = 0;
  for (let i = 0; i < 120 * 3; i++) {
    taxi.step(1);
    maxNoseLoad = Math.max(maxNoseLoad, taxi.get('P.gear.N.normalForce') || 0);
    maxNoseSide = Math.max(maxNoseSide, Math.abs(taxi.get('P.gear.N.lateralForce') || 0));
    maxNoseYawMoment = Math.max(maxNoseYawMoment, Math.abs(taxi.get('P.gear.N.yawMoment') || 0));
    if (taxi.get('P.gear.N.contact')) { contactFrames++; sumNoseLoad += taxi.get('P.gear.N.normalForce') || 0; sumNoseSide += Math.abs(taxi.get('P.gear.N.lateralForce') || 0); sumNoseYawMoment += Math.abs(taxi.get('P.gear.N.yawMoment') || 0); }
    maxYawRate = Math.max(maxYawRate, Math.abs(taxi.get('P.w.z') || 0));
  }
  const contactRatio = contactFrames / 360, meanNoseLoad = sumNoseLoad / Math.max(contactFrames, 1);
  console.log(`   diagnóstico: carga N máx/média ${f(maxNoseLoad,0)}/${f(meanNoseLoad,0)} N · força lateral máx/média ${f(maxNoseSide,0)}/${f(sumNoseSide/Math.max(contactFrames,1),0)} N · momento yaw máx/média ${f(maxNoseYawMoment,0)}/${f(sumNoseYawMoment/Math.max(contactFrames,1),0)} Nm · contato ${(contactRatio*100).toFixed(0)}% · yaw máx/final ${f(maxYawRate,4)}/${f(taxi.get('P.w.z'),4)} rad/s`);
  const taxiState = taxi.state();
  const taxiTurn = Math.abs(((taxiState.hdg - taxiHeading0 + 540) % 360) - 180);
  T.ok(taxi.get('P.steer') > 0.25, 'comando do leme chega à bequilha com esterçamento útil');
  T.ok(contactRatio > 0.7, `bequilha permanece em contato durante o táxi (${f(contactRatio*100,0)}% dos frames)`);
  T.ok(meanNoseLoad > 5000, `bequilha mantém carga útil durante o táxi (média ${f(meanNoseLoad,0)} N)`);
  T.ok(maxNoseLoad > 1000, `bequilha transmite carga vertical ao solo (máx. ${f(maxNoseLoad, 0)} N)`);
  T.ok(maxNoseSide > 1000, `pneu da bequilha gera força lateral ao esterçar (máx. ${f(maxNoseSide, 0)} N)`);
  T.ok(taxiTurn > 8, `leme/roda dianteira produz guinada útil no taxiamento (${f(taxiTurn, 1)}° em 3 s)`);

  // velocidade mínima do piloto automático: acima do estol com flape recolhido e sem travar a aproximação com flape cheio
  T.section('piloto automático: velocidade mínima por flape');
  const src = read('js/piloto-automatico/piloto-automatico.js'), bloco = src.slice(src.indexOf('const apFloor'), src.indexOf('const apAlt'));
  for (const [id, d] of Object.entries(FLEET)) {
    const min = (deg) => new Function('window', 'curAc', 'P', 'AP_SPEC', 'clamp', bloco + ' return apSpec().spdMin;')({ DFS_FLEET: FLEET }, id, { flapDeg: deg }, { [id]: d.ap }, (v, a, b) => Math.max(a, Math.min(b, v)));
    const F = d.profile.FLAPS, limpo = min(0), cheio = min(F[F.length - 1]);
    T.ok(limpo >= 1.19 * d.spd.vs1 && cheio <= d.appr.fin, `${id}: mínima ${limpo} kt limpo (estol ${d.spd.vs1}) e ${cheio} kt flape cheio (final ${d.appr.fin})`);
  }
  T.done();
})();
