'use strict';
/* REFERÊNCIA C172 — trava de regressão dos parâmetros-base antes da calibração.
   Os valores geométricos e de inércia são comparados com a referência JSBSim C172P
   após conversão para SI. O XML JSBSim é uma referência técnica aproximada, não dado
   certificado nem substituto do POH da variante exata do C172 usada no simulador.
   Este teste não altera a física nem pretende provar fidelidade certificada. */
const { checker } = require('./util.cjs'), T = checker('referência C172');
const near = (a, b, tol) => Math.abs(a - b) <= tol;

(async () => {
  const { makeSim } = await require('./hil.cjs').ready();
  const sim = makeSim();
  const ac = sim.get('({ S: AC.S, b: AC.b, c: AC.c, Ixx: AC.Ixx, Iyy: AC.Iyy, Izz: AC.Izz, m0: AC.m0, mf: AC.mf, vne: AC.vne })');

  T.section('1) geometria e inércia — referência C172P em unidades SI');
  T.ok(near(ac.S, 16.2, 0.15), `área alar ${ac.S} m² (referência ≈ 16,16 m²)`);
  T.ok(near(ac.b, 11.0, 0.15), `envergadura ${ac.b} m (referência ≈ 10,91 m)`);
  T.ok(near(ac.c, 1.49, 0.08), `corda média ${ac.c} m (valor-base DFS)`);
  T.ok(near(ac.Ixx, 1285, 30), `Ixx ${ac.Ixx} kg·m² (referência ≈ 1.285)`);
  T.ok(near(ac.Iyy, 1825, 40), `Iyy ${ac.Iyy} kg·m² (referência ≈ 1.825)`);
  T.ok(near(ac.Izz, 2667, 55), `Izz ${ac.Izz} kg·m² (referência ≈ 2.667)`);

  T.section('2) polar própria do C172 — sustentação e pós-estol');
  const cl0 = sim.get('aircraftLiftAt(0, 0)');
  const cl12 = sim.get('aircraftLiftAt(12 * DEG, 0)');
  const cl14 = sim.get('aircraftLiftAt(14 * DEG, 0)');
  const cl20 = sim.get('aircraftLiftAt(20 * DEG, 0)');
  T.ok(near(cl0, 0.31, 0.02), `CL a 0° = ${cl0.toFixed(3)} (base da polar C172)`);
  T.ok(cl12 > cl0 && cl14 > cl12, 'CL cresce na região pré-estol');
  T.ok(cl20 < cl14, 'CL cai depois do pico de sustentação (pós-estol)');
  T.ok(Number.isFinite(sim.get('aircraftMomentAt(12 * DEG, 0)')), 'momento de arfagem finito na região pré-estol');

  T.section('3) peso e balanceamento inicial');
  const wb = sim.get('DFS_WB.compute(1, AC)');
  T.ok(near(wb.mass, 998, 0.1), `massa inicial calculada ${wb.mass.toFixed(1)} kg`);
  T.ok(wb.within, 'configuração inicial dentro dos limites de massa e CG');
  T.ok(wb.mass < wb.maxMass, 'massa inicial abaixo do MTOW configurado');

  T.section('4) estações do POH C172S e deslocamento do CG');
  const base = sim.get('DFS_WB.compute(1, AC)');
  T.ok(near(base.stations.pilot.arm, -0.0635, 0.0001), 'assento dianteiro na estação FS 37');
  T.ok(near(base.stations.rear.arm, 0.8509, 0.0001), 'assento traseiro na estação FS 73');
  T.ok(near(base.stations.baggage1.arm, 1.4097, 0.0001), 'bagageiro 1 na estação FS 95');
  T.ok(near(base.stations.baggage2.arm, 2.1209, 0.00005), 'bagageiro 2 na estação FS 123');

  sim.run('DFS_WB.reset(); DFS_WB.setLoad("pilot", 0); DFS_WB.setLoad("rear", 50)');
  const rear = sim.get('DFS_WB.compute(1, AC)');
  T.ok(Number.isFinite(rear.cg) && rear.cg > base.cg, 'passageiro traseiro desloca o CG para trás');
  sim.run('DFS_WB.reset(); DFS_WB.setLoad("baggage1", 10)');
  const area1 = sim.get('DFS_WB.compute(1, AC)').cg;
  sim.run('DFS_WB.reset(); DFS_WB.setLoad("baggage1", 0); DFS_WB.setLoad("baggage2", 10)');
  const area2 = sim.get('DFS_WB.compute(1, AC)').cg;
  T.ok(area2 > area1, 'mesma massa no bagageiro 2 desloca mais o CG para trás que no 1');

  sim.run('DFS_WB.reset(); DFS_WB.setLoad("baggage1", 54.4); DFS_WB.setLoad("baggage2", 22.7)');
  const baggageLimit = sim.get('DFS_WB.compute(1, AC)');
  T.ok(near(baggageLimit.stations.baggage1.kg + baggageLimit.stations.baggage2.kg, 54.4, 0.01), 'bagagem combinada limitada a 120 lb');
  T.ok(near(baggageLimit.stations.baggage2.kg, 22.7, 0.01), 'bagageiro 2 respeita limite de 50 lb');

  T.section('5) inércia incremental pela distribuição longitudinal');
  sim.run('DFS_WB.reset(); DFS_WB.apply(AC, P)');
  const inertiaBase = sim.get('({ ...P.inertia, delta: P.inertiaDeltaLongitudinal, scale: P.inertiaScale })');
  T.ok(Math.abs(inertiaBase.delta) < 1e-8, 'carga padrão conserva a referência anterior de inércia');
  T.ok(near(inertiaBase.Ixx, ac.Ixx * inertiaBase.scale, 1e-8), 'Ixx mantém a escala-base sem inventar coordenadas laterais/verticais');

  for (const fuel of [1, 0.5, 0]) {
    sim.run(`DFS_WB.reset(); P.fuel = ${fuel}; DFS_WB.apply(AC, P)`);
    const atFuel = sim.get('P.inertiaDeltaLongitudinal');
    T.ok(Math.abs(atFuel) < 1e-8, `carga padrão conserva a referência de inércia com combustível ${fuel * 100}%`);
  }

  sim.run('DFS_WB.reset(); P.fuel = 0.5; DFS_WB.setLoad("baggage1", 10); DFS_WB.apply(AC, P)');
  const inertiaArea1 = sim.get('({ ...P.inertia, delta: P.inertiaDeltaLongitudinal, scale: P.inertiaScale })');
  sim.run('DFS_WB.reset(); P.fuel = 0.5; DFS_WB.setLoad("baggage1", 0); DFS_WB.setLoad("baggage2", 10); DFS_WB.apply(AC, P)');
  const inertiaArea2 = sim.get('({ ...P.inertia, delta: P.inertiaDeltaLongitudinal, scale: P.inertiaScale })');
  T.ok(inertiaArea2.Iyy > inertiaArea1.Iyy && inertiaArea2.Izz > inertiaArea1.Izz, 'carga mais afastada no bagageiro 2 aumenta inércia de arfagem e guinada');
  T.ok(near((inertiaArea2.Iyy - ac.Iyy * inertiaArea2.scale) - (inertiaArea1.Iyy - ac.Iyy * inertiaArea1.scale), (inertiaArea2.Izz - ac.Izz * inertiaArea2.scale) - (inertiaArea1.Izz - ac.Izz * inertiaArea1.scale), 1e-7), 'correção longitudinal incremental é igual em Iyy e Izz');
  T.ok(near(inertiaArea2.Ixx, ac.Ixx * inertiaArea2.scale, 1e-8), 'Ixx recebe somente a escala-base, sem correção longitudinal inventada');

  sim.run('DFS_WB.reset()');

  T.done();
})();