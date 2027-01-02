'use strict';
/* =========================================================================
   PESO E BALANCEAMENTO
   C172S: estações do POH (FS em polegadas), convertidas para metros e
   referenciadas ao braço de CG vazio configurado para este perfil.
   Atenção: 39,5 in é uma referência de simulação; cada aeronave real exige
   sua própria ficha de pesagem e braço vazio.
   Eixo longitudinal: +x = para trás.
   ========================================================================= */
const DFS_WB = (() => {
  const IN = 0.0254;
  const profiles = {
    c172: {
      datum: 0,
      emptyMass: 762,
      emptyArmIn: 39.5,
      fuelArmIn: 48,
      stations: {
        pilot: { armIn: 37, max: 120 },
        copilot: { armIn: 37, max: 120 },
        rear: { armIn: 73, max: 160 },
        baggage1: { armIn: 95, max: 54.4 },
        baggage2: { armIn: 123, max: 22.7 },
      },
      baggageCombinedMax: 54.4,
      cgAftIn: 47.3,
      cgForwardAt1950In: 35,
      cgForwardAt2550In: 41,
      cgReferenceIn: 39.5,
      maxMass: 1157,
      cgRefNorm: 0.0268857,
    },
  };

  for (const [id, d] of Object.entries((typeof window !== 'undefined' && window.DFS_FLEET) || {})) {
    if (d.wb) profiles[id] = d.wb;
  }

  const load = { pilot: 82, copilot: 0, rear: 0, baggage1: 10, baggage2: 0 };

  function profile() {
    return profiles[window.DFS_CURRENT_AIRCRAFT || 'c172'] || profiles.c172;
  }

  function stationArm(spec, p) {
    if (Number.isFinite(spec.arm)) return spec.arm;
    return (spec.armIn - (p.emptyArmIn || p.cgReferenceIn || 0)) * IN;
  }

  function limitsForMass(mass, p, chord) {
    if (Number.isFinite(p.cgMin) && Number.isFinite(p.cgMax)) {
      return { minM: p.cgMin * chord, maxM: p.cgMax * chord };
    }
    const reference = Number.isFinite(p.cgReferenceIn) ? p.cgReferenceIn : (p.emptyArmIn || 0);
    const lb = mass * 2.20462262185;
    const fwdIn = lb <= 1950
      ? p.cgForwardAt1950In
      : p.cgForwardAt1950In + (p.cgForwardAt2550In - p.cgForwardAt1950In) * clamp((lb - 1950) / 600, 0, 1);
    return {
      minM: (fwdIn - reference) * IN,
      maxM: (p.cgAftIn - reference) * IN,
    };
  }

  function pointMassMoment(fuelKg, stations, cg, p, fuelArm) {
    // Momento de inércia longitudinal conhecido: massas pontuais distribuídas
    // somente no eixo x. A estrutura vazia é referenciada ao seu CG (x = 0).
    let value = p.emptyMass * cg * cg + fuelKg * (fuelArm - cg) ** 2;
    for (const key in stations) {
      const spec = stations[key];
      value += spec.kg * (spec.arm - cg) ** 2;
    }
    return value;
  }

  function c172LongitudinalDelta(wb, p, ac, fuelArm) {
    // Calibração incremental: conserva exatamente a inércia antiga na carga
    // padrão e corrige apenas a redistribuição longitudinal em relação a ela.
    // Sem coordenadas y/z, não estima Ixx nem produtos de inércia.
    // A referência usa o mesmo combustível efetivamente carregado no estado
    // atual. Usar ac.mf (capacidade total) deslocava a referência quando o
    // tanque estava parcial ou vazio, criando uma correção artificial de inércia.
    const referenceFuelKg = wb.fuelMass;
    let referenceMass = p.emptyMass + referenceFuelKg;
    let referenceMoment = referenceFuelKg * fuelArm;
    for (const key in p.stations) {
      const spec = p.stations[key];
      let kg = key === 'pilot' ? 82 : key === 'baggage1' ? 10 : 0;
      kg = clamp(kg, 0, spec.max);
      if (key === 'baggage1') kg = Math.min(kg, p.baggageCombinedMax || kg);
      referenceMass += kg;
      referenceMoment += kg * stationArm(spec, p);
    }
    const referenceCg = referenceMoment / referenceMass;
    let referenceJ = p.emptyMass * referenceCg * referenceCg
      + referenceFuelKg * (fuelArm - referenceCg) ** 2;
    for (const key in p.stations) {
      const spec = p.stations[key];
      const kg = clamp(key === 'pilot' ? 82 : key === 'baggage1' ? 10 : 0, 0, spec.max);
      referenceJ += kg * (stationArm(spec, p) - referenceCg) ** 2;
    }
    const currentJ = pointMassMoment(wb.fuelMass, wb.stations, wb.cg, p, fuelArm);
    return currentJ - referenceJ * (wb.mass / referenceMass);
  }

  function compute(fuelFrac, ac) {
    const p = profile();
    const fuel = (ac.mf || 0) * clamp(fuelFrac, 0, 1);
    let mass = p.emptyMass + fuel;
    let moment = p.emptyMass * (p.emptyArm !== undefined ? p.emptyArm : 0);
    const fuelArm = Number.isFinite(p.fuelArm) ? p.fuelArm : stationArm({ armIn: p.fuelArmIn || 48 }, p);
    moment += fuel * fuelArm;

    const actualStations = {};
    let baggage1 = 0, baggage2 = 0;
    for (const key of Object.keys(p.stations)) {
      const spec = p.stations[key];
      const kg = clamp(Number(load[key === 'baggage' ? 'baggage1' : key]) || 0, 0, spec.max);
      if (key === 'baggage1' || key === 'baggage') baggage1 = kg;
      else if (key === 'baggage2') baggage2 = kg;
    }
    if (p.baggageCombinedMax) {
      baggage2 = Math.min(baggage2, p.baggageCombinedMax);
      baggage1 = Math.min(baggage1, Math.max(0, p.baggageCombinedMax - baggage2));
    }

    for (const [key, spec] of Object.entries(p.stations)) {
      let kg = clamp(Number(load[key]) || 0, 0, spec.max);
      if (key === 'baggage1') kg = baggage1;
      if (key === 'baggage2') kg = baggage2;
      const arm = stationArm(spec, p);
      mass += kg;
      moment += kg * arm;
      actualStations[key] = { kg, arm };
    }

    const cg = mass > 0 ? moment / mass : 0;
    const cgNorm = cg / Math.max(ac.c || 1, 0.01);
    const limits = limitsForMass(mass, p, Math.max(ac.c || 1, 0.01));
    const min = limits.minM / Math.max(ac.c || 1, 0.01);
    const max = limits.maxM / Math.max(ac.c || 1, 0.01);
    return {
      mass, fuelMass: fuel, fuelArm, cg, cgNorm, cgMinM: limits.minM, cgMaxM: limits.maxM,
      min, max, maxMass: p.maxMass, cgRefNorm: p.cgRefNorm,
      cgWithin: cg >= limits.minM && cg <= limits.maxM,
      weightWithin: mass <= p.maxMass,
      within: cg >= limits.minM && cg <= limits.maxM && mass <= p.maxMass,
      stations: actualStations,
    };
  }

  function apply(ac, P) {
    const wb = compute(P.fuel, ac);
    ac.mass = wb.mass;
    P.mass = wb.mass;
    P.cg = wb.cg;
    P.cgNorm = wb.cgNorm;
    P.cgRefNorm = wb.cgRefNorm;
    P.wb = wb;
    const km = wb.mass / Math.max(ac.mRef, 1);
    const spread = 1 + Math.min(0.08, Math.abs(wb.cgNorm) * 0.10);
    const baseScale = km * spread;
    let deltaLongitudinal = 0;
    if ((window.DFS_CURRENT_AIRCRAFT || 'c172') === 'c172') {
      deltaLongitudinal = c172LongitudinalDelta(wb, profile(), ac, wb.fuelArm);
    }
    P.inertiaScale = baseScale;
    P.inertiaDeltaLongitudinal = deltaLongitudinal;
    const inertia = P.inertia || (P.inertia = { Ixx: 0, Iyy: 0, Izz: 0 });
    inertia.Ixx = Math.max(1, ac.Ixx * baseScale);
    inertia.Iyy = Math.max(1, ac.Iyy * baseScale + deltaLongitudinal);
    inertia.Izz = Math.max(1, ac.Izz * baseScale + deltaLongitudinal);
    return wb;
  }

  function setLoad(name, kg) {
    const p = profile();
    const key = name === 'baggage' ? (p.stations.baggage1 ? 'baggage1' : 'baggage') : name;
    const s = p.stations[key];
    if (!s) return false;
    load[key] = clamp(Number(kg) || 0, 0, s.max);
    return true;
  }

  function getLoad() {
    return { ...load, baggage: load.baggage1 || load.baggage || 0 };
  }
  function reset() {
    load.pilot = 82; load.copilot = 0; load.rear = 0;
    load.baggage1 = 10; load.baggage2 = 0;
  }

  return { profiles, load, compute, apply, setLoad, getLoad, reset };
})();
window.DFS_WB = DFS_WB;
