'use strict';
/* APROXIMAÇÃO: piloto automático real (arquivos do jogo) + física real, voando até a cabeceira de SNRU a partir de vários pontos. */
const { checker, read, vm } = require('./util.cjs'), T = checker('aproximacao');
const c = { window: {} }; vm.createContext(c); vm.runInContext(read('js/boot/frota-dados.js'), c); vm.runInContext(read('js/boot/frota-particular.js'), c);
const FLEET = c.window.DFS_FLEET, DEG = Math.PI / 180, NM = 1852, ELEV = 576.26;
const EXTRA = ['js/piloto-automatico/piloto-automatico.js', 'js/piloto-automatico/procedimentos.js', 'js/piloto-automatico/destino-e-aproximacao.js', 'js/piloto-automatico/comandos-e-controle.js'];
const h = 107 * DEG, SNRU = { code: 'SNRU', x: 0, z: 0, len: 1800, wid: 30, elev: ELEV, fx: Math.sin(h), fz: -Math.cos(h), rx: Math.cos(h), rz: Math.sin(h), numA: '13', numB: '31', hdg: 107 };
(async () => {
  const { makeSim, trimNewton } = await require('./hil.cjs').ready();
  const load = (id) => {
    const sim = makeSim({ DFS_FLEET: id === 'c172' ? {} : FLEET, DFS_ACT: {}, DFS_UI: () => ({}), airports: [SNRU] }, { extra: EXTRA, semAP: true });
    sim.run(`curAc = '${id}'; var __msgs = [], __t = 0;
      toast = (m) => __msgs.push(Math.round(__t) + 's ' + m);
      var localUV = (ap, x, z) => { const dx = x - ap.x, dz = z - ap.z; return [dx * ap.fx + dz * ap.fz, dx * ap.rx + dz * ap.rz]; };
      surfaceAt = () => ${ELEV}; heightAt = () => ${ELEV}; var colliders = [];`);
    if (id !== 'c172') sim.run(`window.DFS_CURRENT_AIRCRAFT = '${id}';
      Object.assign(AC, JSON.parse(JSON.stringify(DFS_FLEET['${id}'].profile)));
      var AV = (() => { const g = DFS_FLEET['${id}'].geo, V = (a) => new THREE.Vector3(a[0], a[1], a[2]), tx = g.tip[0] * 0.97, w = g.wheels;
        return { root: new THREE.Group(), parts: {}, base: {}, propR: g.propR || 0.1, radius: { L: w.L[3], R: w.R[3], N: w.N[3], BF: 0.02, BR: 0.02 },
          pts: { gearL: V(w.L), gearR: V(w.R), gearN: V(w.N), eye: V(g.eye), bellyF: V(g.bellyF), bellyR: V(g.bellyR), tail: V(g.tail), fin: V(g.fin), nose: V(g.nose),
            wingL: new THREE.Vector3(-tx, g.tip[1], g.tip[2]), wingR: new THREE.Vector3(tx, g.tip[1], g.tip[2]), hub: g.hubs.length ? V(g.hubs[0]) : V(g.nose), hubs: g.hubs.map(V) } }; })();`);
    return sim;
  };
  // ponto inicial em coordenadas da pista 13: s = NM antes da cabeceira 13, x = NM à direita de quem pousa; hdg relativo ao eixo
  const fly = (id, { s, x, rel, alt, rwy, wind = [0, 0] }) => {
    const sim = load(id), d = FLEET[id], kt = id === 'c172' ? 100 : Math.round((d.appr.ini + 30));
    trimNewton(sim, kt, { alt: alt / 3.28084 });
    const dir = rwy === '31' ? -1 : 1;
    const u = dir * (-SNRU.len / 2 - s * NM), v = dir * x * NM, hd = (107 + (rwy === '31' ? 180 : 0) + rel) * DEG;
    sim.run(`(() => { const V = P.vel.length(); P.pos.set(${SNRU.fx * u + SNRU.rx * v}, ${alt / 3.28084}, ${SNRU.fz * u + SNRU.rz * v});
      const pitch = new THREE.Euler().setFromQuaternion(P.q, 'YXZ').x; P.q.setFromEuler(new THREE.Euler(pitch, ${-hd}, 0, 'YXZ')); basis();
      P.vel.set(Math.sin(${hd}) * V, 0, -Math.cos(${hd}) * V); wind.set(${wind[0]}, 0, ${wind[1]}); P.vel.add(wind); })()`);
    sim.input({ thrAbs: null });
    sim.run(`window.DFS_NAV = { name: 'SNRU', x: 0, z: 0, x0: P.pos.x, z0: P.pos.z, rwy: '${rwy}', elev: ${ELEV}, last: true, cruise: 0 }; apCmd('toggle'); apCmd('appr');`);
    let t = 0, last = null, ga = 0, ph = '';
    for (; t < 1800; t += 0.5) {
      sim.run(`__t = ${t}; wind.set(${wind[0]}, 0, ${wind[1]})`); sim.step(60);
      const st = sim.get(`(() => { const A = apprGeo(); return { on: AP.on, ph: AP.apprPh, d: A.d, xte: A.xte, h: P.pos.y - ${ELEV}, crashed: P.crashed, ias: P.ias * KT, vs: P.vel.y * 196.85 }; })()`);
      if (st.ph !== ph) { ph = st.ph; if (ph === 'GA') ga++; }
      if (!st.on || st.crashed || ga) break;
      last = st;
    }
    return { t, last, ga, crashed: sim.get('P.crashed'), msgs: sim.get('__msgs') };
  };
  const CASOS = [
    ['direto na final', { s: 16, x: 0.3, rel: 0, alt: 6000, rwy: '13' }],
    ['pela esquerda', { s: 14, x: -12, rel: 90, alt: 7000, rwy: '13' }],
    ['pela direita', { s: 12, x: 12, rel: -90, alt: 7000, rwy: '13' }],
    ['vindo de trás da pista', { s: -12, x: 3, rel: 180, alt: 7000, rwy: '13' }],
    ['pista 31 pela esquerda', { s: 14, x: -10, rel: 90, alt: 6500, rwy: '31' }],
    ['vento de través 12 kt', { s: 18, x: 8, rel: -45, alt: 6500, rwy: '31', wind: [2, 6] }],
  ];
  const ids = process.argv[2] ? process.argv[2].split(',') : ['c172', 'kingair', 'erj145', 'atr72'];
  for (const id of ids) {
    T.section(`\n${id}`);
    for (const [nome, cfg] of CASOS) {
      const r = fly(id, cfg), l = r.last || {};
      const okk = !r.crashed && !r.ga && l.d < 800 && Math.abs(l.xte) < 15 && l.h > 5 && l.h < 30;
      T.ok(okk, `${nome}: ${Math.round(r.t)} s, a ${Math.round(l.d)} m da cabeceira, desvio ${(l.xte || 0).toFixed(1)} m, altura ${Math.round((l.h || 0) * 3.28084)} ft, ${Math.round(l.ias)} kt${r.crashed ? ' BATEU' : ''}${r.ga ? ' ARREMETEU' : ''}`);
      if (!okk && process.env.LOG) console.log(r.msgs.slice(0, 40).join('\n'));
    }
  }
  // arremetida publicada a 600 ft e nova aproximação completa
  T.section('\narremetida (erj145)');
  { const sim = load('erj145'); trimNewton(sim, 170, { alt: 6000 / 3.28084 });
    const u = -SNRU.len / 2 - 9 * NM, hd = 107 * DEG;
    sim.run(`P.pos.set(${SNRU.fx * u}, 1200, ${SNRU.fz * u}); P.q.setFromEuler(new THREE.Euler(0.04, ${-hd}, 0, 'YXZ')); basis(); P.vel.set(${Math.sin(hd) * 85}, 0, ${-Math.cos(hd) * 85});`);
    sim.input({ thrAbs: null });
    sim.run(`window.DFS_NAV = { name: 'SNRU', x: 0, z: 0, x0: P.pos.x, z0: P.pos.z, rwy: '13', elev: ${ELEV}, last: true, cruise: 0 }; apCmd('toggle'); apCmd('appr');`);
    let went = false, top = 0, st = null;
    for (let t = 0; t < 1500; t += 0.5) {
      sim.step(60); st = sim.get(`({ on: AP.on, gs: AP.gsCap, h: (P.pos.y - ${ELEV}) * 3.28084, d: apprGeo().d, xte: apprGeo().xte, crashed: P.crashed })`);
      if (!went && st.gs && st.h < 600) { sim.run("apGoAround('teste')"); went = true; }
      if (went) top = Math.max(top, st.h);
      if (!st.on || st.crashed) break;
    }
    T.ok(went && top > 2800 && !st.crashed && !st.on && st.d < 800 && Math.abs(st.xte) < 15, `arremete, sobe ${Math.round(top)} ft, volta pelo fixo de espera e chega à cabeceira (${Math.round(st.d)} m, desvio ${st.xte.toFixed(1)} m)`);
  }
  T.done();
})();
