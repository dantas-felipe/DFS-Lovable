'use strict';
/* =========================================================================
   PARTICULARIDADES DE CADA AERONAVE (complementa boot/frota-dados.js)
   -------------------------------------------------------------------------
   Posições reais de flape, velocidades de estol e de limite, forma da curva de
   sustentação e tipo de indicação de motor. Velocidades em KIAS no peso máximo.
   Fontes públicas e materiais de estudo; estimativas onde não há dado aberto.
   NÃO substituem o POH/AFM.
     flaps : [nome, graus, limite de velocidade (kt), arrasto, momento]
     vs1/vs0 : estol limpo / em configuração de pouso
     wing  : slope = inclinação de sustentação (CL/grau); aPeak = ângulo do CLmax;
             drop = quanto a sustentação cai 4° depois do pico (maior = estol mais brusco)
   ========================================================================= */
(function () {
  const F = window.DFS_FLEET; if (!F) return;
  const AIR = {
    tbm930: { vs1: 83, vs0: 65, wing: { slope: 0.088, aPeak: 16, drop: 0.20 }, apFlaps: [1, 2],
      flaps: [['UP', 0], ['T/O', 10, 178, 0.014, -0.016], ['LDG', 34, 122, 0.070, -0.048]], spd: { vyse: 0, vmca: 0 } },
    kingair: { vs1: 96, vs0: 81, wing: { slope: 0.093, aPeak: 16, drop: 0.14 }, apFlaps: [1, 2],
      flaps: [['UP', 0], ['APPROACH', 14, 202, 0.016, -0.018], ['DOWN', 35, 158, 0.072, -0.046]], spd: { vyse: 125, vmca: 94 } },
    c421: { vs1: 86, vs0: 77, wing: { slope: 0.085, aPeak: 15.5, drop: 0.18 }, apFlaps: [1, 2],
      flaps: [['UP', 0], ['15°', 15, 176, 0.015, -0.016], ['45°', 45, 143, 0.090, -0.052]], spd: { vyse: 111, vmca: 80 } },
    m20m: { vs1: 66, vs0: 59, wing: { slope: 0.084, aPeak: 16, drop: 0.24 }, apFlaps: [1, 2],
      flaps: [['UP', 0], ['T/O', 10, 140, 0.010, -0.012], ['FULL', 33, 110, 0.058, -0.040]], spd: { vyse: 0, vmca: 0 } },
    phenom100: { vs1: 97, vs0: 77, wing: { slope: 0.082, aPeak: 17, drop: 0.10 }, apFlaps: [1, 3],
      flaps: [['0', 0], ['1', 10, 200, 0.010, -0.010], ['2', 26, 160, 0.034, -0.030], ['FULL', 36, 145, 0.070, -0.045]], spd: { vyse: 0, vmca: 97 } },
    erj145: { vs1: 136, vs0: 107, wing: { slope: 0.080, aPeak: 17, drop: 0.09 }, apFlaps: [2, 4],
      flaps: [['0', 0], ['9', 9, 250, 0.008, -0.008], ['18', 18, 200, 0.018, -0.018], ['22', 22, 200, 0.026, -0.024], ['45', 45, 145, 0.085, -0.050]], spd: { vyse: 0, vmca: 0 } },
    atr72: { vs1: 119, vs0: 94, wing: { slope: 0.100, aPeak: 15, drop: 0.16 }, apFlaps: [1, 2],
      flaps: [['0', 0], ['15', 15, 185, 0.018, -0.018], ['30', 30, 150, 0.060, -0.044]], spd: { vyse: 0, vmca: 97 } },
  };
  const G = 9.80665, RHO = 1.225, KT = 1.943844, A = [-18, -15, -12, -10, -8, -5, 0];
  const NEG = [-0.68, -0.90, -0.82, -0.65, -0.45, -0.18];
  for (const [id, x] of Object.entries(AIR)) {
    const d = F[id]; if (!d) continue;
    // braço lateral de cada motor (m), para o empuxo desigual
    if (d.engine.n === 2) d.engine.arm = d.geo.hubs.length ? Math.abs(d.geo.hubs[0][0]) : id === 'erj145' ? 2.4 : 1.5;
    // portas móveis: ângulo da articulação com a porta fechada e aberta (o modelo do ERJ vem com ela aberta)
    if (id === 'kingair') d.door = { closed: 0, open: 2.5 };
    if (id === 'erj145') { d.door = { closed: -2.41, open: 0 }; d.geo.hinges = { door: { p: [-0.91, -0.25, -10.335], axis: [0, 0, 1], local: 'z' } }; }
    const p = d.profile, m = d.wb.maxMass, clFor = (kt) => 2 * m * G / (RHO * p.S * Math.pow(kt / KT, 2));
    const clMax = clFor(x.vs1), clLand = clFor(x.vs0), w = x.wing, CL0 = 0.24, pk = w.aPeak;
    // curva: reta até ~5° antes do pico, arredonda até o CLmax e cai conforme o tipo de asa
    const knee = Math.max(6, (clMax - CL0) / w.slope - 3), lin = (a) => CL0 + w.slope * a, k = Math.min(knee, pk - 4);
    const alphaDeg = A.concat([k / 2, k, (k + pk) / 2, pk, pk + 2, pk + 4, pk + 8, 30]);
    const CL = NEG.concat([CL0, lin(k / 2), lin(k), lin(k) + (clMax - lin(k)) * 0.78, clMax, clMax - w.drop * 0.35, clMax - w.drop, clMax - w.drop - 0.30, 0.42]);
    const Cm = alphaDeg.map((a) => { const xs = [-18, -15, -12, -10, -8, -5, 0, 5, 8, 10, 12, 14, 16, 18, 20, 24, 30], ys = [0.38, 0.30, 0.22, 0.17, 0.12, 0.06, 0, -0.08, -0.13, -0.17, -0.20, -0.22, -0.21, -0.16, -0.11, -0.04, 0.03];
      let i = 0; while (i < xs.length - 2 && a > xs[i + 1]) i++; return +(ys[i] + (ys[i + 1] - ys[i]) * (a - xs[i]) / (xs[i + 1] - xs[i])).toFixed(3); });
    const last = x.flaps[x.flaps.length - 1][1], full = clLand - clMax;
    p.polar = { alphaDeg: alphaDeg.map((v) => +v.toFixed(2)), CL: CL.map((v) => +v.toFixed(3)), Cm };
    p.aStall = +((pk + 0.6) * Math.PI / 180).toFixed(3);
    p.FLAPS = x.flaps.map((f) => f[1]);
    p.flapNames = x.flaps.map((f) => f[0]);
    p.vfe = x.flaps.map((f) => f[2] || 0);
    // o primeiro ponto de flape dá a maior parte da sustentação; o último, a maior parte do arrasto
    p.dCL = x.flaps.map((f) => +(full * Math.pow(f[1] / last, 0.65)).toFixed(3));
    p.dCD = x.flaps.map((f) => f[3] || 0);
    p.dCm = x.flaps.map((f) => f[4] || 0);
    p.dAs = x.flaps.map((f) => +(-0.035 * f[1] / 45).toFixed(3));
    p.vfe1 = p.vfe[1]; p.vfe2 = p.vfe[p.vfe.length - 1]; p.vfeA = p.vfe2;
    p.apFlaps = x.apFlaps;
    d.ap.spdMin = Math.min(d.ap.spdMin, d.appr.fin); d.ap.vmin = Math.min(d.ap.vmin, d.appr.fin);   // o piloto automático precisa aceitar a velocidade de final
    d.spd = { vs1: x.vs1, vs0: x.vs0, vfe1: p.vfe1, vfe: p.vfe2, max: p.vne, vmo: d.engine.type !== 'piston', vno: id === 'c421' ? 201 : id === 'm20m' ? 174 : 0, vyse: x.spd.vyse, vmca: x.spd.vmca };
  }
})();
