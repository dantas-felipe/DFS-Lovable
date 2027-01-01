'use strict';
/* =========================================================================
   ALERTAS DE VOZ (GPWS / TAWS)
   Chamadas de altura pelo radioaltímetro e alertas de proximidade do solo, com as
   gravações do FlightGear (assets/audio/gpws, GPL-2.0). Os limites são aproximações
   simplificadas do EGPWS, não a curva certificada.
   DFS_GPWS.novo(cfg) é só lógica (sem áudio), para os testes.
   ========================================================================= */
(function () {
  // quem tem o quê: linha aérea conta até 10 ft; executivos só "500" e "minimums"; monomotores/bimotor a pistão não têm
  const AERO = {
    erj145: { chamadas: [1000, 500, 400, 300, 200, 100, 50, 40, 30, 20, 10] },
    atr72: { chamadas: [1000, 500, 400, 300, 200, 100, 50, 40, 30, 20, 10], gravados: ['altitude-500', 'bank-angle'] },   // já tocam pelo pacote do ATR
    phenom100: { chamadas: [500, 200] }, kingair: { chamadas: [500, 200] }, tbm930: { chamadas: [500, 200] },
  };
  const PRIO = ['pull-up', 'terrain', 'sink-rate', 'too-low-gear', 'too-low-flaps', 'dont-sink', 'bank-angle'];
  const INTERVALO = { 'pull-up': 1.6, terrain: 2, 'sink-rate': 2.5, 'too-low-gear': 3, 'too-low-flaps': 3, 'dont-sink': 3, 'bank-angle': 3 };

  /* e = { t, noSolo, alt (ft do radioaltímetro), vs (ft/min), kias, banco (°), altMsl (ft),
           tremBaixo, flapPouso, tremRetratil, pertoPista, aFrente (s até bater no terreno ou null) } */
  function novo(cfg) {
    let ant = null, armada = {}, decolou = false, topo = 0, ultimo = {};
    return function passo(e) {
      const fora = [];
      if (e.noSolo) { ant = e.alt; armada = {}; decolou = true; topo = e.altMsl; return fora; }
      // chamadas de altura: só descendo e uma vez por aproximação (rearma 100 ft acima)
      for (const h of cfg.chamadas) {
        if (e.alt > h + Math.min(100, h * 0.5 + 10)) armada[h] = true;
        else if (armada[h] && ant !== null && ant > h && e.alt <= h && e.vs < 0) {
          armada[h] = false;
          fora.push(h === 200 && e.pertoPista ? 'minimums' : 'altitude-' + h);
        }
      }
      if (fora.length > 1) fora.splice(0, fora.length - 1);   // descida muito rápida: só a mais baixa
      ant = e.alt;
      // alertas
      topo = Math.max(topo, e.altMsl);
      if (e.alt > 700) decolou = false;
      const desce = -e.vs, pousando = e.pertoPista && e.tremBaixo, al = [];
      if (e.alt > 30 && e.alt < 2450 && desce > 1600 + e.alt * 2.5) al.push('pull-up');
      else if (e.alt > 30 && e.alt < 2450 && desce > 1000 + e.alt * 1.5) al.push('sink-rate');
      if (e.aFrente !== null && e.alt > 100 && !pousando) al.push(e.aFrente <= 10 ? 'pull-up' : 'terrain');
      if (decolou && e.alt > 30 && desce > 300 && topo - e.altMsl > Math.max(15, e.alt * 0.1)) al.push('dont-sink');
      else if (!decolou && desce > 100 && e.alt > 10) {
        if (e.tremRetratil && !e.tremBaixo && e.alt < 500 && e.kias < 190) al.push('too-low-gear');
        else if (e.tremBaixo && !e.flapPouso && e.alt < 245 && e.alt > 50) al.push('too-low-flaps');
      }
      if (e.banco > 40 && e.alt > 150) al.push('bank-angle');
      const a = PRIO.find((n) => al.includes(n));
      if (a && e.t - (ultimo[a] ?? -1e9) >= INTERVALO[a]) { ultimo[a] = e.t; fora.unshift(a); }
      return fora;
    };
  }
  window.DFS_GPWS = { novo, AERO };
  if (typeof Sound === 'undefined') return;   // testes

  /* ---------- ligação com o jogo ---------- */
  const buf = {}; let carregando = false, bus = null, tocando = null, fila = null, passo = null, id = null, base = null, frente = null, proxFrente = 0;
  const NOMES = ['altitude-1000', 'altitude-500', 'altitude-400', 'altitude-300', 'altitude-200', 'altitude-100', 'altitude-50', 'altitude-40', 'altitude-30', 'altitude-20', 'altitude-10', 'minimums', ...PRIO];
  function carregar(ctx) {
    carregando = true;
    for (const n of NOMES) fetch('assets/audio/gpws/' + n + '.wav')
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then((a) => new Promise((ok, falha) => ctx.decodeAudioData(a, ok, falha)))
      .then((b) => { buf[n] = b; })
      .catch((err) => console.warn('[gpws] ' + n + ' indisponível:', err));
  }
  function tocar(n) {
    if (!buf[n]) return;
    const s = Sound.ctx.createBufferSource(); s.buffer = buf[n]; s.connect(bus); s.start();
    tocando = { n, s }; s.onended = () => { if (tocando && tocando.s === s) tocando = null; };
  }
  function pedir(n) {
    if (!tocando) return tocar(n);
    if (n === 'pull-up' && tocando.n !== 'pull-up') { try { tocando.s.stop(); } catch (e) { /* já parou */ } tocando = null; return tocar(n); }
    fila = n;   // só o aviso mais recente espera: altura velha não é dita atrasada
  }
  function terrenoAFrente(alturaBase) {
    if (Math.hypot(P.vel.x, P.vel.z) < 40) return null;
    for (let s = 5; s <= 25; s += 5) {
      const x = P.pos.x + P.vel.x * s, z = P.pos.z + P.vel.z * s;
      if (P.pos.y - alturaBase + P.vel.y * s < surfaceAt(x, z) + 15) return runwayAt(x, z) ? null : s;   // tocar a pista não é "terreno"
    }
    return null;
  }
  const update = Sound.update;
  Sound.update = function (active, inside) {
    update.call(this, active, inside);
    if (!this.ctx) return;
    const atual = window.DFS_CURRENT_AIRCRAFT, cfg = AERO[atual];
    if (atual !== id) { id = atual; passo = null; base = null; }
    if (!bus) { bus = this.ctx.createGain(); bus.gain.value = 0; bus.connect(this.master); }
    const vivo = active && !P.crashed;
    bus.gain.setTargetAtTime(vivo ? 0.9 : 0, this.ctx.currentTime, 0.05);
    if (!cfg) return;
    if (!carregando) carregar(this.ctx);
    if (P.crashed) { passo = null; fila = null; return; }
    if (!active) return;
    const chao = surfaceAt(P.pos.x, P.pos.z);
    // altura do centro do avião sobre o chão quando pousado = zero do radioaltímetro
    if (P.onGround) base = P.pos.y - chao;
    if (base === null) { const g = window.DFS_FLEET[atual].geo.wheels.L; base = g[3] - g[1]; }
    if (!passo) passo = novo(cfg);
    const t = this.ctx.currentTime, ft = 3.28084, alt = (P.pos.y - chao - base) * ft;
    if (t >= proxFrente) { proxFrente = t + 0.5; frente = P.onGround ? null : terrenoAFrente(base); }
    let perto = false;
    for (const a of airports) if (Math.hypot(a.x - P.pos.x, a.z - P.pos.z) < 6000) { perto = true; break; }
    const ditos = passo({ t, noSolo: P.onGround, alt, vs: P.vel.y * ft * 60, kias: P.ias * KT, banco: Math.abs(bankAngle()) / DEG, altMsl: P.pos.y * ft,
      tremRetratil: !!AC.gearRetract, tremBaixo: !AC.gearRetract || P.gearPos >= 0.98, flapPouso: P.flapSel >= (AC.apFlaps ? AC.apFlaps[1] : 2), pertoPista: perto, aFrente: frente });
    for (const n of ditos) if (!(cfg.gravados || []).includes(n)) pedir(n);
    if (!tocando && fila) { const n = fila; fila = null; tocar(n); }
  };
})();
