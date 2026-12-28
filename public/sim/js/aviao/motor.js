'use strict';
/* combustível por tanque (seletor-combustivel.js); sem ele, vale o total */
function hasFuel(P) { return typeof window !== 'undefined' && window.DFS_FUEL ? window.DFS_FUEL.has(P) : P.fuel > 0; }
function burnFuel(P, amount) {
  if (typeof window !== 'undefined' && window.DFS_FUEL) window.DFS_FUEL.burn(P, amount);
  else P.fuel = Math.max(0, P.fuel - amount);
}
/* ========================================================================
   PROPULSÃO V11.6.1 + MOTOR C172 REALISTA (V12.2)
   - C172: modelo novo (computeC172): IO-360-L2A com hélice de passo fixo. O RPM sai do equilíbrio de
     torque motor × hélice (varia com manete, velocidade e altitude), com mistura (relação ar/combustível),
     magnetos (OFF/R/L/BOTH), EGT/CHT, fluxo de combustível e empuxo coerentes com a mesma hélice.
     O modelo anterior (V11.5.3) continua disponível como computeC172Legacy: abra o jogo com ?motor=classico
     (ou DFS_ENGINE.setLegacy(true)) para compará-los.
   - Demais aeronaves: computeFleet (pistão turbo, turboélice e turbofan) com os dados de boot/frota-dados.js.
   ======================================================================== */
const DFS_ENGINE = (() => {
  const C172 = {
    idleRpm: 650, maxRpm: 2700, starterRpm: 220,
    ratedPowerW: 134228,
    displacementL: 5.9,
    cylinders: 4,
    maxMAPkPa: 101.3,
    fuelFlowIdleKgS: 0.0000040,
    fuelFlowMaxKgS: 0.0000300,
    warmRate: 0.020, coolRate: 0.004,
    oilWarmRate: 0.012, oilCoolRate: 0.0025,
    chtMin: 120, chtMax: 230,
  };
  const clamp01 = (x) => clamp(Number.isFinite(x) ? x : 0, 0, 1);
  const safe = (x, fallback = 0) => Number.isFinite(x) ? x : fallback;

  function computeC172Legacy(dt, P, AC, V, rho) {
    const e = P.engineState || (P.engineState = { rpm:0, cht:20, oilT:20, oilP:0, map:0, ff:0, power:0, torque:0 });
    const sigma = clamp(rho / 1.225, 0.25, 1.05);
    const running = P.engine === 'on';
    const starting = P.engine === 'starting';
    const throttle = clamp01(P.thr);
    const starter = clamp01(P.starter / 1.8);
    if (starting) {
      e.rpm += (C172.starterRpm - e.rpm) * Math.min(1, dt * 5);
      e.map = 25 + 20 * throttle;
      e.power = 0.02 * starter;
    } else if (!running) {
      const windRpm = Math.max(0, 7 * V - 120);
      e.rpm += (windRpm - e.rpm) * Math.min(1, dt * 2.5);
      e.map = 0; e.power = 0;
    } else {
      const rpmTarget = C172.idleRpm + (C172.maxRpm - C172.idleRpm) * (0.12 + 0.88 * throttle) * (0.82 + 0.18 * sigma);
      e.rpm += (rpmTarget - e.rpm) * Math.min(1, dt * (1.7 + 2.2 * throttle));
      e.rpm = clamp(e.rpm, C172.idleRpm * 0.78, C172.maxRpm * 1.04);
      e.map = 29 + (C172.maxMAPkPa - 29) * throttle * (0.75 + 0.25 * sigma);
      const rpmFrac = clamp(e.rpm / C172.maxRpm, 0, 1.08);
      e.power = clamp01((0.08 + 0.92 * throttle) * (0.55 + 0.45 * sigma) * (0.72 + 0.28 * rpmFrac));
    }
    const thermalLoad = running ? (0.22 + 0.78 * e.power) : 0;
    e.cht += ((running ? C172.chtMin + 95 * thermalLoad : 25) - e.cht) * Math.min(1, dt * (running ? C172.warmRate : C172.coolRate));
    e.oilT += ((running ? 55 + 55 * thermalLoad : 20) - e.oilT) * Math.min(1, dt * (running ? C172.oilWarmRate : C172.oilCoolRate));
    e.oilP = running ? clamp(0.35 + 0.65 * (e.rpm / C172.maxRpm) - 0.002 * Math.max(0, e.oilT - 100), 0.05, 1) : 0;
    e.ff = running ? (AC.burn0 + AC.burn1 * Math.pow(clamp01(e.power), 1.08)) * AC.mf : 0;
    e.torque = running ? (C172.ratedPowerW * e.power) / Math.max(2 * Math.PI * e.rpm / 60, 20) : 0;
    P.rpm = e.rpm;
    P.pf = running ? clamp01(e.power) : starting ? 0.03 * starter : 0;
    if (running) burnFuel(P, e.ff * dt / Math.max(AC.mf, 1));
    if (!hasFuel(P) && running) { P.engine = 'off'; P.pf = 0; }
    P.engineData = { type:'piston', map:e.map, cht:e.cht, oilT:e.oilT, oilP:e.oilP, fuelFlow:e.ff, power:e.power, torque:e.torque, torqueNm:e.torque, thrust:0 };
    return e;
  }

  /* =====================================================================================
     C172 — MOTOR LYCOMING IO-360-L2A (180 hp @ 2700 rpm, injeção) + HÉLICE DE PASSO FIXO
     -------------------------------------------------------------------------------------
     • POTÊNCIA: P = Prated · rpm/2700 · ( 1,045·p_amb·abertura^1,2·dens·f_mistura·f_magneto − atrito ); abertura = MAP/p_amb.
       O MAP segue a pressão ambiente (cai com a altitude); a densidade do coletor cai com o calor.
     • MISTURA: relação combustível/ar φ (1,0 = estequiométrica). A cheia-rica dá φ≈1,18 ao nível do mar (potência máxima)
       e fica rica demais com a altitude (a injeção não compensa). f_mistura(φ) tem pico em 1,18, cai ~8% no pico de EGT
       (φ≈1,0) e o motor para abaixo de φ≈0,65 (pobre) ou acima de φ≈2,6 (rico). Alavanca em corte = motor para.
     • MAGNETOS: BOTH normal; R ou L = perda de ~4–10% (queda de ~60–110 rpm em 1800 rpm) e marcha irregular; OFF = para.
     • HÉLICE: coeficientes CT(J) e CP(J) com J = V/(nD). O RPM de equilíbrio sai de torque do motor = torque da hélice
       (inércia 1 kg·m²): ~2345 rpm estático, ~2420 na subida (75 kt), ~2600 no cruzeiro (117 kt); sobe em mergulho e
       cai ao puxar o nariz. Sem potência, a hélice "moinha" (≈880 rpm a 75 kt) e freia o avião.
     • O empuxo líquido (e o arrasto da hélice em moinho) são calculados aqui com a MESMA hélice e entregues a frota.js.
     Coeficientes ajustados por mínimos quadrados a: RPM estático 2345, subida 2430, cruzeiro 2570–2600, η ≤ 0,82,
     empuxo estático ≈ 2400 N, marcha lenta ≈ 700 rpm. Resultado no voo nivelado (nível do mar, 1043 kg):
     plena potência ≈ 128 kt / 2680 rpm; 70% de manete ≈ 106 kt / 2260 rpm; 50% ≈ 86 kt / 1920 rpm.
     ===================================================================================== */
  const MAGS = ['off', 'r', 'l', 'both'];
  const PROP172 = { CT0: 0.07601, J0: 0.87955, p: 3.30358, CP0: 0.04536, c1: -0.3907, c2: 1.4245, c3: -1.82906, CTmin: -0.05, Jmax: 1.25, CPmin: -0.16 };
  const ENG172 = { inertia: 1.0, fricBase: 0.045, fricPump: 0.15, indK: 1.045, mapExp: 1.2, idleMap: 0.29, mapSlope: 0.695,
    dispM3: 0.0059, etaVol: 0.88, stoich: 0.0668, phiBest: 1.18, phiAltExp: 0.75, starterRpm: 220, starterTorque: 150, starterRpmMax: 450, fireMin: 0.12 };
  const MIX_TABLE = [[0.60, 0], [0.70, 0.30], [0.85, 0.72], [1.00, 0.92], [1.18, 1.00], [1.40, 0.92], [1.70, 0.74], [2.00, 0.52], [2.40, 0.30], [2.80, 0]];
  const interp1 = (tb, x) => {
    if (x <= tb[0][0]) return tb[0][1];
    for (let i = 1; i < tb.length; i++) if (x <= tb[i][0]) { const a = tb[i - 1], b = tb[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
    return tb[tb.length - 1][1];
  };
  const propCT = (J) => Math.max(PROP172.CT0 * (1 - Math.pow(Math.max(J, 0) / PROP172.J0, PROP172.p)), PROP172.CTmin);
  const propCPpoly = (j) => PROP172.CP0 * (1 + PROP172.c1 * j + PROP172.c2 * j * j + PROP172.c3 * j * j * j);
  const CP_AT_JMAX = propCPpoly(PROP172.Jmax), CP_SLOPE_JMAX = PROP172.CP0 * (PROP172.c1 + 2 * PROP172.c2 * PROP172.Jmax + 3 * PROP172.c3 * PROP172.Jmax * PROP172.Jmax);
  // acima de Jmax (hélice em moinho) o coeficiente segue em reta com a inclinação do ponto Jmax, com piso: a hélice continua freando o motor
  const propCP = (J) => { const j = Math.max(J, 0); return j <= PROP172.Jmax ? propCPpoly(j) : Math.max(CP_AT_JMAX + CP_SLOPE_JMAX * (j - PROP172.Jmax), PROP172.CPmin); };
  const fuelMeter = (m) => 0.28 + 0.72 * clamp01(m);                                              // alavanca (0–1) → vazão relativa de combustível
  const phiOf = (m, sigma) => ENG172.phiBest * fuelMeter(m) / Math.pow(Math.max(sigma, 0.2), ENG172.phiAltExp);
  const mixPowerFactor = (phi) => interp1(MIX_TABLE, phi);
  const magFactor = (mag, mf) => {
    if (mag === 'both') return 1;
    if (mag !== 'r' && mag !== 'l') return 0;
    const pen = (0.035 + 0.075 * (1 - mf)) * (mag === 'l' ? 1.2 : 1);                          // a ignição simples queima mais devagar (pior em baixa carga)
    return 1 - pen;
  };
  let legacy = false;
  try { legacy = /[?&]motor=(classico|clássico|legado|legacy)/i.test((window.location && window.location.search) || ''); } catch (e) { /* sem location */ }
  const say = (m) => { try { if (typeof toast === 'function') toast(m, 3.6); } catch (e) { /* sem HUD */ } };
  const whyNoFire = (P, phi) => !hasFuel(P) ? 'sem combustível no tanque selecionado' : P.mag === 'off' ? 'magnetos em OFF' : P.mix < 0.08 ? 'mistura em corte (IDLE CUT-OFF)' : phi < 1 ? 'mistura pobre demais' : 'mistura rica demais para esta altitude';

  function computeC172New(dt, P, AC, V, rho) {
    const e = P.engineState || (P.engineState = {});
    const def = { rpm: 0, cht: 20, oilT: 20, oilP: 0, map: 0, ff: 0, power: 0, torque: 0, egt: 20, age: 0, rough: 0, clock: 0 };
    for (const k in def) if (!Number.isFinite(e[k])) e[k] = def[k];
    if (!Number.isFinite(P.mix)) P.mix = 1;
    if (MAGS.indexOf(P.mag) < 0) P.mag = 'both';
    P.mix = clamp01(P.mix);
    const PR = C172.ratedPowerW, D = AC.propD || 2.03;
    const running = P.engine === 'on', starting = P.engine === 'starting';
    // ar ambiente: pressão e temperatura vêm da atmosfera do jogo (a densidade já chega em rho)
    const atm = window.DFS_ATM, h = P.pos ? P.pos.y : 0;
    const T_K = atm && atm.temperatureAt ? atm.temperatureAt(h) : 288.15 - 0.0065 * Math.max(0, h);
    const sigma = clamp(rho / 1.225, 0.2, 1.1);
    const pr = clamp(rho * 287.05 * T_K / 101325, 0.2, 1.1), tf = clamp(288.15 / T_K, 0.8, 1.25);
    const thr = clamp01(P.thr);
    const tfrac = ENG172.idleMap + ENG172.mapSlope * thr;                                          // abertura da borboleta: MAP / pressão ambiente
    const mf = clamp(tfrac * pr, 0.04, 1.1);                                                      // MAP / 101,3 kPa
    const rf = e.rpm / 2700;
    // combustão: mistura × magnetos
    const phi = phiOf(P.mix, sigma);
    const fmix = hasFuel(P) ? mixPowerFactor(phi) : 0, fmag = magFactor(P.mag, mf);
    const fire = running && fmix * fmag > ENG172.fireMin;
    // torque do motor × torque da hélice → aceleração angular
    const ind = fire ? ENG172.indK * pr * Math.pow(tfrac, ENG172.mapExp) * rf * tf * fmix * fmag : 0;   // ∝ pressão ambiente; a borboleta fechada perde mais que linear
    const fric = rf * (ENG172.fricBase + ENG172.fricPump * (1 - tfrac));                            // bombeamento: depende da borboleta, não da altitude
    const Pnet = PR * (ind - fric);
    const n = Math.max(e.rpm / 60, 0.3), J = V / (n * D);
    const Pprop = propCP(J) * rho * n * n * n * D ** 5;
    const thrustNet = propCT(J) * rho * n * n * D ** 4;                                          // pode ser negativo: hélice em moinho freia
    const w = Math.max(e.rpm * 2 * Math.PI / 60, 15);
    const Qstart = starting ? Math.max(0, ENG172.starterTorque * (1 - e.rpm / ENG172.starterRpmMax)) : 0;   // motor de partida: ~236 rpm de equilíbrio; cede acima de 450 rpm
    e.rpm += (((Pnet - Pprop) / w + Qstart) / ENG172.inertia) * (60 / (2 * Math.PI)) * dt;
    e.rpm = clamp(e.rpm, 0, 3400);
    // o motor para por falta de combustível/ignição/mistura (ou afogado em baixa rotação)
    if (running) {
      e.age += dt;
      let why = null;
      if (!fire) why = whyNoFire(P, phi);
      else if (e.age > 2.5 && e.rpm < 300) why = 'rotação muito baixa';
      if (why) { say((e.age < 0.4 ? 'O motor não pegou: ' : 'Motor parou: ') + why); P.engine = 'off'; P.starter = 0; }
    } else e.age = 0;
    const alive = P.engine === 'on' && fire;
    // consumo: vazão de ar (cilindrada × rpm × densidade no coletor) × φ × relação estequiométrica
    const air = rho * tfrac * ENG172.dispM3 * ENG172.etaVol * (e.rpm / 120);
    e.ff += ((alive ? air * phi * ENG172.stoich : 0) - e.ff) * Math.min(1, dt * 6);
    if (alive) burnFuel(P, e.ff * dt / Math.max(AC.mf, 1));
    // temperaturas
    const load = alive ? clamp01(Pnet / PR) : 0;
    const bell = Math.exp(-Math.pow((phi - 0.98) / 0.30, 2));                                     // EGT: pico perto da mistura estequiométrica
    e.egt += ((alive ? 250 + 620 * bell * (0.35 + 0.65 * load) : 25) - e.egt) * Math.min(1, dt * (alive ? 0.45 : 0.08));
    const thermalLoad = alive ? 0.22 + 0.78 * load : 0;
    const leanHeat = alive ? clamp(ENG172.phiBest - phi, 0, 0.45) * 55 * load : 0;                // pobre + potência = cilindros mais quentes
    const slowHeat = alive ? 26 * load * (1 - clamp(V / 50, 0, 1)) : 0;                            // pouca ventilação com o avião parado
    e.cht += ((alive ? C172.chtMin + 95 * thermalLoad + leanHeat + slowHeat : 25) - e.cht) * Math.min(1, dt * (alive ? C172.warmRate : C172.coolRate));
    e.oilT += ((alive ? 55 + 55 * thermalLoad : 20) - e.oilT) * Math.min(1, dt * (alive ? C172.oilWarmRate : C172.oilCoolRate));
    e.oilP = alive ? clamp(0.35 + 0.65 * (e.rpm / C172.maxRpm) - 0.002 * Math.max(0, e.oilT - 100), 0.05, 1) : 0;
    e.map = mf * 101.325;
    e.power = alive ? clamp01(Pnet / PR) : 0;
    e.torque = alive ? Pnet / w : 0;
    // marcha irregular (magneto simples, mistura longe do ideal): só no RPM exibido/som, não realimenta a física
    e.clock += dt;
    e.rough = alive ? clamp01((P.mag !== 'both' ? 0.38 : 0) + Math.max(0, 0.93 - fmix) * 2.4 + (e.rpm < 560 ? 0.3 : 0)) : 0;
    const jit = e.rough * (16 * Math.sin(e.clock * 43.7) + 10 * Math.sin(e.clock * 29.3 + 1.1) + 7 * Math.sin(e.clock * 71.9 + 2.3));
    P.rpm = Math.max(0, e.rpm + jit);
    P.pf = alive ? e.power : starting ? 0.03 * clamp01(P.starter / 1.8) : 0;
    P.engineData = { type: 'piston', propModel: true, map: e.map, cht: e.cht, oilT: e.oilT, oilP: e.oilP, egt: e.egt, fuelFlow: e.ff, power: e.power,
      torque: e.torque, torqueNm: e.torque, thrust: Math.max(0, thrustNet), drag: Math.max(0, -thrustNet), mix: P.mix, mag: P.mag, phi, rough: e.rough, fire: alive };
    return e;
  }

  function computeC172(dt, P, AC, V, rho) { return legacy ? computeC172Legacy(dt, P, AC, V, rho) : computeC172New(dt, P, AC, V, rho); }

  /* FROTA (pistão turbo, turboélice e turbofan): o empuxo e o consumo saem dos dados em boot/frota-dados.js.
     manete -> regime (com atraso de carretel) -> potência/empuxo, corrigidos por altitude e velocidade. */
  function computeFleet(dt, P, AC, V, rho, E) {
    const e = P.engineState || (P.engineState = {});
    const defaults = { spool: 0, np: 0, oilT: 20, oilP: 0, itt: 20, ff: 0, power: 0, thrust: 0, torque: 0, torqueNm: 0 };
    for (const [k, v] of Object.entries(defaults)) if (!Number.isFinite(e[k])) e[k] = v;
    const running = P.engine === 'on', starting = P.engine === 'starting', jet = E.type === 'jet', piston = E.type === 'piston';
    const lever = clamp01(P.thr), starter = clamp01(P.starter / 1.8), sigma = clamp(rho / 1.225, 0.15, 1.05);
    const target = running ? E.idle + (1 - E.idle) * Math.pow(lever, jet ? 1.2 : 1.0) : starting ? 0.02 * starter : 0;
    const tau = jet ? 2.0 : piston ? 0.45 : 1.0;   // s: turbinas demoram mais para responder
    e.spool += (target - e.spool) * Math.min(1, dt / tau);
    const lapse = jet ? Math.pow(sigma, 0.75) : Math.min(1, sigma * E.flat);
    e.power = running ? clamp01(e.spool * lapse) : 0;
    if (jet) e.thrust = E.staticN * e.power * (1 - 0.28 * clamp(V / 340, 0, 0.85));
    else e.thrust = Math.min(E.staticN * e.power, E.powerW * E.n * e.power * 0.83 / Math.max(V, 12));
    const n1 = jet ? (running ? 20 + 80 * e.spool : 25 * starter * (starting ? 1 : 0) + (running || starting ? 0 : Math.min(12, V * 0.1))) : 0;
    const npTarget = jet ? 25 * n1 : running ? E.idleRpm + (E.rpm - E.idleRpm) * clamp(lever * 4, 0, 1) : starting ? 250 : Math.min(400, V * 6);
    e.np += (npTarget - e.np) * Math.min(1, dt * (jet ? 3 : 2.5));
    if (P.eng && E.n === 2) return computeTwin(dt, P, AC, V, E, e, lapse);
    const load = clamp01((e.spool - E.idle) / (1 - E.idle));
    e.ff = running ? E.ffIdle + (E.ffMax - E.ffIdle) * Math.pow(load, 1.1) * (0.4 + 0.6 * lapse) : 0;
    e.torque = e.power;
    e.torqueNm = !jet && E.n === 1 ? e.power * E.powerW / (2 * Math.PI * E.rpm / 60) : 0;
    e.itt += ((running ? (piston ? 130 + 90 * e.power : 480 + 340 * e.power) : starting ? 250 + 400 * starter : 20) - e.itt) * Math.min(1, dt * (running || starting ? 1.6 : 0.4));
    e.oilT += ((running ? 65 + 35 * e.power : 20) - e.oilT) * Math.min(1, dt * (running ? 0.008 : 0.002));
    e.oilP = running ? clamp(0.45 + 0.55 * e.power, 0.05, 1.2) : 0;
    if (running) burnFuel(P, e.ff * dt / Math.max(AC.mf, 1));
    if (!hasFuel(P) && running) { P.engine = 'off'; P.pf = 0; }
    P.rpm = safe(e.np);
    P.pf = running ? clamp01(e.spool) : starting ? 0.02 * starter : 0;
    const ng = jet ? n1 : running ? 55 + 45 * load : starting ? 18 * starter : 0;
    P.engineData = { type: E.type, engines: E.n, map: ng, ng, n1, np: e.np, itt: e.itt, cht: e.itt, oilT: e.oilT, oilP: e.oilP, fuelFlow: e.ff, power: e.power, torque: e.torque, torqueNm: e.torqueNm, thrust: e.thrust };
    return e;
  }

  /* Bimotor: cada motor tem seu regime; empuxo, consumo e indicações somam os dois. */
  function computeTwin(dt, P, AC, V, E, e, lapse) {
    const jet = E.type === 'jet', piston = E.type === 'piston', lever = clamp01(P.thr), tau = jet ? 2.0 : piston ? 0.45 : 1.0;
    const arm = [-(E.arm || 2), E.arm || 2];
    let T = 0, yaw = 0, ff = 0;
    const each = P.eng.map((m, i) => {
      const on = m.st === 'on', st = m.st === 'starting', k = clamp01(m.t / 1.8);
      m.spool += ((on ? E.idle + (1 - E.idle) * Math.pow(lever, jet ? 1.2 : 1.0) : st ? 0.02 * k : 0) - m.spool) * Math.min(1, dt / tau);
      const power = on ? clamp01(m.spool * lapse) : 0;
      const th = (jet ? E.staticN * power * (1 - 0.28 * clamp(V / 340, 0, 0.85)) : Math.min(E.staticN * power, E.powerW * E.n * power * 0.83 / Math.max(V, 12))) / 2;
      const load = clamp01((m.spool - E.idle) / (1 - E.idle)), f = on ? (E.ffIdle + (E.ffMax - E.ffIdle) * Math.pow(load, 1.1) * (0.4 + 0.6 * lapse)) / 2 : 0;
      const n1 = jet ? (on ? 20 + 80 * m.spool : st ? 25 * k : Math.min(12, V * 0.1)) : 0;
      const npT = jet ? 25 * n1 : on ? E.idleRpm + (E.rpm - E.idleRpm) * clamp(lever * 4, 0, 1) : st ? 250 : clamp((V - 15) * 6, 0, 400);   // parada no solo com o vento; só gira sozinha em voo
      m.np = (m.np || 0) + (npT - (m.np || 0)) * Math.min(1, dt * (jet ? 3 : 2.5));
      m.itt = (m.itt || 20) + ((on ? (piston ? 130 + 90 * power : 480 + 340 * power) : st ? 250 + 400 * k : 20) - (m.itt || 20)) * Math.min(1, dt * (on || st ? 1.6 : 0.4));
      T += th; yaw -= th * arm[i]; ff += f;
      return { st: m.st, power, torque: power, n1, ng: jet ? n1 : on ? 55 + 45 * load : st ? 18 * k : 0, np: m.np, itt: m.itt, cht: m.itt, fuelFlow: f };
    });
    const max = (key) => Math.max(each[0][key], each[1][key]), running = P.engine === 'on';
    e.power = (each[0].power + each[1].power) / 2; e.thrust = T; e.torque = e.power; e.torqueNm = 0; e.ff = ff; e.itt = max('itt'); e.np = max('np');
    e.oilT += ((running ? 65 + 35 * e.power : 20) - e.oilT) * Math.min(1, dt * (running ? 0.008 : 0.002));
    e.oilP = running ? clamp(0.45 + 0.55 * e.power, 0.05, 1.2) : 0;
    if (ff > 0) burnFuel(P, ff * dt / Math.max(AC.mf, 1));
    if (!hasFuel(P) && running) { P.engine = 'off'; P.pf = 0; }
    P.rpm = safe(e.np);
    P.pf = running ? clamp01(Math.max(P.eng[0].spool, P.eng[1].spool)) : P.engine === 'starting' ? 0.02 * clamp01(P.starter / 1.8) : 0;
    P.engineData = { type: E.type, engines: 2, each, yaw, map: max('ng'), ng: max('ng'), n1: max('n1'), np: e.np, itt: e.itt, cht: e.itt, oilT: e.oilT, oilP: e.oilP, fuelFlow: ff, power: e.power, torque: e.torque, torqueNm: 0, thrust: T };
    return e;
  }

  function compute(dt, P, AC, V, rho) {
    const id = window.DFS_CURRENT_AIRCRAFT || 'c172';
    const f = typeof window !== 'undefined' && window.DFS_FLEET && window.DFS_FLEET[id];
    return f ? computeFleet(dt, P, AC, V, rho, f.engine) : computeC172(dt, P, AC, V, rho);
  }
  return {
    compute,
    isLegacy: () => legacy,
    /** Motivo pelo qual a partida não vai pegar (ou null): usado para não anunciar "motor funcionando" à toa. */
    startBlocked: (P) => (legacy || (window.DFS_CURRENT_AIRCRAFT || 'c172') !== 'c172') ? null : (!hasFuel(P) ? 'sem combustível no tanque selecionado' : P.mag === 'off' ? 'magnetos em OFF' : (Number.isFinite(P.mix) && P.mix < 0.08) ? 'mistura em corte' : null),
    setLegacy: (v) => { legacy = !!v; },
    // internos expostos para testes e ajustes finos
    c172: { PROP: PROP172, ENG: ENG172, MIX_TABLE, MAGS, propCT, propCP, phiOf, mixPowerFactor, magFactor, computeNew: computeC172New, computeLegacy: computeC172Legacy },
  };
})();
window.DFS_ENGINE = DFS_ENGINE;
