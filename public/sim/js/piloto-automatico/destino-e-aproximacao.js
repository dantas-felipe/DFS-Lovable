'use strict';
/* destino do plano de voo e aeroporto de aproximação */
function navDest() {
  const N = window.DFS_NAV; if (!N) return null; let best = null, bd = 6000;
  for (const a of airports) { const d = Math.hypot(a.x - N.x, a.z - N.z); if (d < bd) { bd = d; best = a; } }
  return best ? { ap: best, N } : null;
}
/* APROXIMAÇÃO como um FMS/GPS com o procedimento carregado: IAF → IF → FAF → cabeceira.
   Antes da final segue a PERNA publicada (curva antecipada "fly-by"); na final segue o eixo (LOC) e a rampa de 3° até a cabeceira.
   Referencial: s = distância antes da cabeceira (m, + = na final), x = desvio do eixo (m, + = direita de quem pousa).
   Dados dos procedimentos: procedimentos.js. */
const NM = 1852;
const APPR_ICPT = 30;        // ângulo máximo de interceptação do eixo da final (graus)
const APPR_RATE = 3;         // curva-padrão, °/s
const APPR_WIND_W = 2.5;     // km "equivalentes" por nó de vento de proa ao escolher a cabeceira
const APPR_SPD = { c172: { ini: 90, fin: 70 } };   // final ≈ 1,3 × Vs0
for (const [id, d] of Object.entries(window.DFS_FLEET || {})) APPR_SPD[id] = d.appr;
const apprAim = (ap) => Math.min(300, ap.len * 0.3);   // ponto de visada = posição do PAPI
const apprXZ = (ap, dir, s, x) => { const u = dir * (-ap.len / 2 - s), v = dir * x; return [ap.x + ap.fx * u + ap.rx * v, ap.z + ap.fz * u + ap.rz * v]; };
const apprCrs = (ap, dir) => ((Math.atan2(dir * ap.fx, -dir * ap.fz) / DEG) + 360 + MAGVAR) % 360;
const apprGsAlt = (ap, s) => (ap.elev + (s + apprAim(ap)) * TAN3) * FT;
const apprRwyId = (ap, dir) => (dir > 0 ? ap.numA : ap.numB);
function terrMax(x0, z0, x1, z1, half) {   // ponto mais alto (ft) num corredor entre dois pontos
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / 250)), nx = -dz / (L || 1), nz = dx / (L || 1);
  let m = -1e9;
  for (let i = 0; i <= n; i++) for (const o of [-half, -half / 2, 0, half / 2, half]) m = Math.max(m, surfaceAt(x0 + dx * i / n + nx * o, z0 + dz * i / n + nz * o));
  return m * FT;
}
function apprPlan(ap, dir) {   // monta o procedimento de uma cabeceira: fixos com posição e altitude
  const rwy = apprRwyId(ap, dir), of = (PROC_OFICIAIS[ap.code] || {})[rwy], up = (v) => Math.ceil(v / 100) * 100;
  const sFaf = PROC_DIST.faf * NM, sIf = PROC_DIST.if * NM, faf = up(apprGsAlt(ap, sFaf)), iff = faf + 900, iaf = iff + 600;
  const src = of || { name: `RNP ${rwy} (padrão)`, da: Math.round(ap.elev * FT + 300), L: ['IAF-E', iaf], R: ['IAF-D', iaf], C: ['IAF-C', iaf], IF: ['IF' + rwy, iff], FAF: ['FAF' + rwy, faf], missed: { alt: iaf, turnAlt: up(ap.elev * FT + 1000) } };
  const at = { L: [sIf, -PROC_DIST.arm * NM], R: [sIf, PROC_DIST.arm * NM], C: [PROC_DIST.c * NM, 0], IF: [sIf, 0], FAF: [sFaf, 0] };
  const fix = {};
  for (const [k, [s, o]] of Object.entries(at)) { const [x, z] = apprXZ(ap, dir, s, o); fix[k] = { key: k, id: src[k][0], alt: src[k][1], s, off: o, x, z }; }
  let raised = false;   // relevo do simulador acima da folga mínima: sobe a altitude do trecho (1000 ft; em carta oficial só se sobrar menos de 500 ft)
  const margem = of ? 500 : 1000;
  for (const [a, b] of [[fix.L, fix.IF], [fix.R, fix.IF], [fix.C, fix.IF], [fix.IF, fix.FAF]]) {
    const need = up(terrMax(a.x, a.z, b.x, b.z, 900) + margem);
    if (need > a.alt) { a.alt = need; raised = true; }
  }
  let clear = 1e9;   // folga da rampa sobre o relevo na final (ft)
  for (let s = 600; s <= sFaf; s += 250) { const [x, z] = apprXZ(ap, dir, s, 0); clear = Math.min(clear, apprGsAlt(ap, s) - surfaceAt(x, z) * FT); }
  return { name: src.name, official: !!of, da: src.da, missed: src.missed, fix, sFaf, sIf, plat: fix.IF.alt, clear, raised };
}
const apprBrg = (x, z) => ((Math.atan2(x - P.pos.x, -(z - P.pos.z)) / DEG) + 360 + MAGVAR) % 360;
/* Entrada no procedimento pela posição atual, pelos setores do "T": FINAL (já alinhado), direto ao IF, ou IAF esquerdo/direito/central. */
function apprEntry(ap, dir, plan, s, x, altFt) {
  const crs = apprCrs(ap, dir), aligned = Math.abs(wrapDeg(trackMag() - crs)) < 45 && s > 2500 && Math.abs(x) < 400 + s * 0.12;
  if (aligned && s < plan.sIf + 3 * NM && altFt <= apprGsAlt(ap, s) + 300) return ['FINAL'];
  const th = wrapDeg(apprBrg(plan.fix.IF.x, plan.fix.IF.z) - crs), arm = PROC_DIST.arm * NM;
  if (s > plan.sIf + 1500 && Math.abs(th) <= 70) return s > PROC_DIST.c * NM - NM && Math.abs(th) > 15 ? ['C', 'IF'] : ['IF'];
  if (Math.abs(x) < arm && s > plan.sIf - 2500 && s < plan.sIf + 3 * NM && Math.abs(th) <= 110) return ['IF'];
  return [(Math.abs(x) < 500 ? th > 0 : x < 0) ? 'L' : 'R', 'IF'];
}
function apprLen(plan, keys) {   // distância (m) a voar daqui até o FAF pelos fixos
  let px = P.pos.x, pz = P.pos.z, d = 0;
  for (const k of keys) { if (k === 'FINAL') break; const f = plan.fix[k]; d += Math.hypot(f.x - px, f.z - pz); px = f.x; pz = f.z; }
  return d + Math.hypot(plan.fix.FAF.x - px, plan.fix.FAF.z - pz);
}
function apprStart(keys) {   // ativa a rota (lista de fixos terminando na final)
  AP.route = keys.filter((k) => k !== 'FINAL'); AP.from = { x: P.pos.x, z: P.pos.z }; AP.apprPh = !AP.route.length ? 'FINAL' : AP.route[0] === 'IF' ? 'BASE' : 'IAF';
  AP.apprOrbit = false; AP.apprSafe = null; AP.apprT = 0; AP.apprFlyBy = false; AP.gsCap = false; AP.apprCap = Math.max(Math.round(apAlt() / 100) * 100, 0);
}
function apprPick(dest) {
  const D = navDest(); let ap = dest || (D && D.ap);
  if (!ap) { let bd = 60000; for (const a of airports) { const d = Math.hypot(a.x - P.pos.x, a.z - P.pos.z); if (d < bd) { bd = d; ap = a; } } }
  if (!ap) { toast('APPR: nenhum aeroporto por perto (60 km)'); return false; }
  // cabeceira em uso: a do plano de voo; senão contra o vento, com a final livre de relevo e exigindo menos voo
  const want = D && D.ap === ap && D.N.rwy ? (D.N.rwy === ap.numA ? 1 : D.N.rwy === ap.numB ? -1 : 0) : 0;
  const opt = [1, -1].map((dir) => {
    const plan = apprPlan(ap, dir), head = -(wind.x * ap.fx + wind.z * ap.fz) * dir * KT;
    const [u, v] = localUV(ap, P.pos.x, P.pos.z), s = -ap.len / 2 - dir * u, x = dir * v;
    const keys = apprEntry(ap, dir, plan, s, x, apAlt());
    let score = (keys[0] === 'FINAL' ? s - 5 * NM : apprLen(plan, keys)) / 1000;
    if (head < -5) score += 1000 - head;                    // vento de cauda acima de 5 kt: evitar
    else if (Math.abs(head) >= 3) score -= head * APPR_WIND_W;
    if (plan.clear < 80) score += 500;
    if (want && dir !== want) score += 1e6;                 // a pista do plano de voo manda
    return { dir, plan, score, keys };
  }).sort((a, b) => a.score - b.score)[0];
  const { dir, plan, keys } = opt;
  AP.apprAp = ap; AP.apprDir = dir; AP.apprPlan = plan; AP.apprMin = false; AP.apprDa = false; AP.apprVsI = 0; AP.apprTgt = null; AP.apprRwy = apprRw();
  apprStart(keys);
  if (want) { const hw = -(wind.x * ap.fx + wind.z * ap.fz) * dir * KT; if (hw < -8) toast(`APPR: pista ${apprRw()} do plano com vento de cauda de ${Math.round(-hw)} kt`, 6); }
  if (plan.clear < 80) toast('APPR: atenção, relevo alto próximo da rampa', 5);
  return true;
}
function apprGeo() {   // d = distância até a cabeceira (m), xte = desvio do eixo da pista (m, + = direita), crs = rumo magnético da final
  const ap = AP.apprAp; if (!ap) return null;
  const [u, v] = localUV(ap, P.pos.x, P.pos.z), dir = AP.apprDir;
  return { ap, d: -ap.len / 2 - dir * u, xte: dir * v, crs: apprCrs(ap, dir), elevFt: ap.elev * FT };
}
const apprRw = () => apprRwyId(AP.apprAp, AP.apprDir);
function apprSpeed(kt) { const S = apSpec(); if (AP.apprSpd && (AP.apprTgt !== kt || AP.apprSMin !== S.spdMin)) { AP.apprTgt = kt; AP.apprSMin = S.spdMin; AP.iasSel = clamp(kt, S.spdMin, S.spdMax); } }
function apGoAround(why) {   // arremetida publicada: sobe no rumo da pista até a altitude de curva, curva à direita ao fixo de espera
  AP.apprPh = 'GA'; AP.gsCap = false; AP.apprMin = false; AP.apprDa = false; AP.apprVsI = 0; AP.apprTurned = false; AP.spd = false; AP.apprSpd = false; P.thr = 1; P.flapSel = Math.min(P.flapSel, 1);
  const m = AP.apprPlan.missed; toast(`ARREMETIDA: ${why} · suba ${m.alt} ft, curva à direita para ${AP.apprPlan.fix.C.id}`, 6);
}
function apprFlaps(i) { const n = AC.apFlaps ? AC.apFlaps[i] : i + 1; if (P.flapSel < n) { P.flapSel = n; toast(`Flaps ${AC.FLAPS[n]}°`, 3); } }
function apprFly(dt, A) {   // sequencia os trechos e devolve rolamento e razão vertical desejados
  const S = apSpec(), V = APPR_SPD[curAc] || APPR_SPD.c172, plan = AP.apprPlan, ap = A.ap, dir = AP.apprDir;
  const alt = apAlt(), agl = alt - A.elevFt - (AC.gearH || 0) * FT, managed = AP.appr || AP.vert === 'VNAV', gsMs = Math.max(20, Math.hypot(P.vel.x, P.vel.z));
  const bkLim = clamp(Math.atan(gsMs * APPR_RATE * DEG / G) / DEG, 10, S.bank), R = gsMs * gsMs / (G * Math.tan(bkLim * DEG));
  const bankTo = (course) => clamp(wrapDeg(course - trackMag()) * 1.5, -bkLim, bkLim);
  const lead = (dl) => R * Math.tan(Math.min(Math.abs(dl), 100) * DEG / 2) + gsMs * 2.5;   // antecipação de curva fly-by
  const levelVs = (tgt) => clamp((tgt - alt) * 4, -S.vsAlt, S.vsAlt);
  const crsOf = (a, b) => ((Math.atan2(b.x - a.x, -(b.z - a.z)) / DEG) + 360 + MAGVAR) % 360;
  const toPath = (tgt, floor) => {   // descida contínua: nunca volta a subir, nunca abaixo do fixo seguinte
    const t = Math.max(floor, Math.min(AP.apprCap, tgt)); AP.apprCap = t;
    if (!managed) return levelVs(Math.max(floor, AP.apprCap));
    return alt > t + 80 ? clamp(-gsMs * TAN3 * FPM + (t - alt) * 1.5, -S.vs, 0) : levelVs(t);
  };
  let bkT = 0, vsT = 0;
  if (AP.apprPh === 'IAF' || AP.apprPh === 'BASE') {
    const f = plan.fix[AP.route[0]], nx = AP.route[1] ? plan.fix[AP.route[1]] : null, dist = Math.hypot(f.x - P.pos.x, f.z - P.pos.z);
    const rest = apprLen(plan, AP.route), tooHigh = managed && alt - plan.fix.FAF.alt > rest * TAN3 * FT * 1.5 + 300;
    if (AP.apprSafe === null || (AP.apprT -= dt) <= 0) { AP.apprT = 1; const k = Math.min(1, 20000 / (dist || 1)); AP.apprSafe = Math.ceil((terrMax(P.pos.x, P.pos.z, P.pos.x + (f.x - P.pos.x) * k, P.pos.z + (f.z - P.pos.z) * k, 600) + 800) / 100) * 100; }
    if (tooHigh && dist < 2500 && !AP.apprOrbit) { AP.apprOrbit = true; toast(`APPR: alto demais, descendo em órbita sobre ${f.id}`, 4); }
    if (AP.apprOrbit) {
      const Ro = Math.max(1400, R * 1.1), radial = apprBrg(f.x, f.z) + 180;
      bkT = bankTo(radial + 90 + clamp((dist - Ro) / 12, -60, 80));
      vsT = clamp((f.alt - alt) * 2, -S.vs, S.vs); AP.apprCap = Math.min(AP.apprCap, Math.max(f.alt, alt));
      if (alt < f.alt + 300) { AP.apprOrbit = false; AP.from = { x: P.pos.x, z: P.pos.z }; }
    } else {
      const lx = f.x - AP.from.x, lz = f.z - AP.from.z, L = Math.hypot(lx, lz) || 1, ux = lx / L, uz = lz / L;
      const xte = (P.pos.x - AP.from.x) * -uz + (P.pos.z - AP.from.z) * ux, togo = (f.x - P.pos.x) * ux + (f.z - P.pos.z) * uz;
      const legCrs = crsOf(AP.from, f);
      bkT = bankTo(dist < 600 && Math.abs(xte) > 200 ? apprBrg(f.x, f.z) : legCrs - clamp(Math.atan2(xte, Math.max(500, gsMs * 14)) / DEG, -45, 45));
      vsT = toPath(Math.max(AP.apprSafe, plan.fix.FAF.alt + rest * TAN3 * FT), Math.max(f.alt, Math.min(AP.apprSafe, alt)));
      const nextCrs = nx ? crsOf(f, nx) : apprCrs(ap, dir), turn = lead(wrapDeg(nextCrs - legCrs));
      if (togo < turn && dist < turn + R + 600) {   // passou do ponto de início da curva: próximo trecho
        AP.route.shift(); AP.from = { x: f.x, z: f.z };
        if (AP.route.length) { AP.apprPh = 'BASE'; toast(`APPR: ${f.id} · próximo ${plan.fix[AP.route[0]].id} ${plan.fix[AP.route[0]].alt} ft`, 4); if (managed) apprFlaps(0); }
        else { AP.apprPh = 'FINAL'; AP.apprFlyBy = true; toast(`APPR: ${f.id} · curva para a final, pista ${apprRw()}`, 4); }
      } else if (togo < -2000) AP.from = { x: P.pos.x, z: P.pos.z };   // passou do fixo sem capturar: direto a ele de novo
    }
    if (rest < 30000) apprSpeed(rest < 6000 ? V.ini : Math.round(V.ini + 20));
  } else if (AP.apprPh === 'FINAL') {
    // localizador: interceptação de no máximo APPR_ICPT°; na curva fly-by deixa fechar até o eixo
    const sg = A.xte >= 0 ? 1 : -1, close = sg * wrapDeg(A.crs - trackMag());
    if (AP.apprFlyBy && close < APPR_ICPT + 5) AP.apprFlyBy = false;
    const lagM = gsMs * Math.sin(clamp(close, 0, 90) * DEG) * 2;
    const icpt = clamp(Math.atan2(Math.max(0, Math.abs(A.xte) - lagM), clamp(gsMs * 12, 350, 900)) / DEG, 0, AP.apprFlyBy ? 90 : APPR_ICPT);
    bkT = bankTo(A.crs - sg * icpt);
    const gsAlt = apprGsAlt(ap, A.d), err = gsAlt - alt;
    if (managed && !AP.gsCap && Math.abs(A.xte) < 500 && err <= 60 && err > -300 && A.d > 1200) { AP.gsCap = true; toast('Rampa 3° capturada', 4); }
    if (managed) {   // configuração na aproximação: flape intermediário e trem antes do FAF, pouso no FAF
      if (A.d < plan.sFaf + 3 * NM && window.DFS_GEAR && DFS_GEAR.available() && DFS_GEAR.pos() < 0.98 && DFS_GEAR.sel() === false && P.ias * KT <= AC.gearRetract.vlo) DFS_GEAR.set(true);
      if (A.d < plan.sFaf + 1.5 * NM) apprFlaps(0);
      if (A.d < plan.sFaf + 0.3 * NM) { apprSpeed(V.fin); if (P.ias * KT <= V.fin + 15) apprFlaps(1); } else apprSpeed(V.ini);
    }
    if (AP.gsCap) {
      AP.apprVsI = clamp(AP.apprVsI + err * 0.3 * dt, -250, 250);
      vsT = clamp(-gsMs * TAN3 * FPM + err * 5 + AP.apprVsI, -1400, 300);
    } else {
      vsT = toPath(Math.max(plan.fix.FAF.alt, plan.fix.FAF.alt + (A.d - plan.sFaf) * TAN3 * FT), A.d > plan.sFaf ? plan.fix.FAF.alt : gsAlt);
      if (!managed) { if (A.d < plan.sFaf + NM && !AP.apprFafMsg) { AP.apprFafMsg = true; toast('Chegando ao FAF: ligue VNAV ou APPR para descer até a cabeceira', 8); } }
      else if (err < -300 && A.d < plan.sFaf) apGoAround('alto demais para a rampa');
    }
    if (!AP.apprDa && AP.gsCap && alt <= plan.da) { AP.apprDa = true; toast(`MÍNIMOS ${plan.da} ft · confirme a pista à vista`, 4); }
    if (!AP.apprMin && AP.gsCap && agl <= 200) {   // 200 ft: só continua se estiver estabilizado
      AP.apprMin = true;
      if (Math.abs(A.xte) > ap.wid || Math.abs(err) > 80) apGoAround('não estabilizado');
    }
    if (managed && A.d < 1200 && !AP.gsCap && AP.apprPh === 'FINAL') apGoAround('rampa não capturada');
  } else {   // GA: arremetida publicada
    const m = plan.missed, h = plan.fix.C;
    if (!AP.apprTurned && alt >= m.turnAlt) { AP.apprTurned = true; toast(`Arremetida: curva à direita, direto ${h.id}`, 4); }
    if (AP.apprTurned) {
      const d = wrapDeg(apprBrg(h.x, h.z) - trackMag());
      bkT = d < -30 && Math.abs(d) > 30 && !AP.apprHomed ? bkLim : bankTo(apprBrg(h.x, h.z));
      if (Math.abs(d) < 30) AP.apprHomed = true;
    } else { bkT = agl < 400 ? 0 : bankTo(A.crs); AP.apprHomed = false; }
    vsT = levelVs(m.alt);
    // como no avião: subindo, recolhe o trem; ganhando velocidade, recolhe o flape e o SPD volta a controlar a potência
    if (window.DFS_GEAR && DFS_GEAR.available() && DFS_GEAR.sel() && P.vel.y > 2) DFS_GEAR.set(false);
    if (P.flapSel > 0 && P.ias * KT > V.ini && alt - A.elevFt > 800) P.flapSel = 0;
    if (!AP.spd && P.ias * KT > V.ini + 10) { AP.spd = true; AP.at = null; AP.iasSel = clamp(Math.round(V.ini + 20), S.spdMin, S.spdMax); }
    if (AP.apprTurned && Math.hypot(h.x - P.pos.x, h.z - P.pos.z) < lead(150) && alt > m.alt - 300) {
      apprStart(['IF']); AP.from = { x: h.x, z: h.z }; AP.apprSpd = true; AP.apprTgt = null; AP.spd = true; AP.at = null; apprSpeed(V.ini); toast(`APPR: ${h.id} · nova aproximação`, 4);
    }
  }
  return { bkT, vsT };
}
/* LNAV: perto do destino a rota passa a seguir o procedimento (IAF → IF → FAF → cabeceira), como num GPS com aproximação carregada */
function lnavProc() {
  const N = window.DFS_NAV; if (!N) { AP.proc = false; return false; }
  const D = navDest();
  if (AP.proc) {
    if (D && D.ap === AP.apprAp) {
      const want = N.rwy ? (N.rwy === D.ap.numA ? 1 : N.rwy === D.ap.numB ? -1 : 0) : 0;   // cabeceira mudada no plano de voo: refaz o procedimento (se ainda não está na final)
      if (want && want !== AP.apprDir && AP.apprPh !== 'FINAL' && AP.apprPh !== 'GA' && apprPick(D.ap)) { AP.apprSpd = !!AP.spd; AP.apprOrbit = false; AP.apprFafMsg = false; toast(`LNAV: procedimento refeito para a pista ${apprRw()}`, 5); }
      return true;
    }
    AP.proc = false;
  }
  if (Math.hypot(N.x - P.pos.x, N.z - P.pos.z) > 60000) return false;   // carrega cedo, para dar tempo de descer
  if (!D) { if (AP.noRw !== N.name) { AP.noRw = N.name; toast('LNAV: destino sem pista carregada, sem procedimento de aproximação', 6); } return false; }
  if (!apprPick(D.ap)) return false;
  if (curAc === 'c172') toast('KAP 140: aperte APR para descer na rampa até a pista', 8); else AP.vert = 'VNAV';   // o KAP 140 não tem VNAV
  AP.proc = true; AP.apprSpd = !!AP.spd; AP.apprOrbit = false; AP.apprFafMsg = false;
  toast(`LNAV: ${D.ap.code} ${AP.apprPlan.name}${AP.route.length ? ' · via ' + AP.apprPlan.fix[AP.route[0]].id : ' · na final'}`, 6); return true;
}
function apDropAppr() { if (!AP.appr) return; AP.appr = false; AP.gsCap = false; AP.apprOrbit = false; AP.apprSpd = false; AP.lat = AP.proc ? 'LNAV' : 'ROL'; AP.vert = 'VS'; AP.vsSel = Math.round(apVS() / 100) * 100; }
