'use strict';
/* =========================================================================
   BIMOTORES DA FROTA: estado de cada motor (0 = esquerdo, 1 = direito).
   P.engine continua sendo o resumo que o resto do jogo lê: 'on' se algum motor
   roda, 'starting' se nenhum roda e algum está em partida, senão 'off'.
   Quando outra parte do jogo muda P.engine (tecla I, colisão, reinício, falta
   de combustível), a mudança vale para os dois motores.
   ========================================================================= */
(function () {
  const START = 1.8, NAME = ['Motor esquerdo', 'Motor direito'];
  const fleet = () => (window.DFS_FLEET && window.DFS_FLEET[window.DFS_CURRENT_AIRCRAFT]) || null;
  const count = () => { const d = fleet(); return d ? d.engine.n : 1; };
  const summary = () => (P.eng.some((e) => e.st === 'on') ? 'on' : P.eng.some((e) => e.st === 'starting') ? 'starting' : 'off');
  function refresh() { P.engine = P.engAgg = summary(); P.starter = Math.max(0, ...P.eng.map((e) => (e.st === 'starting' ? e.t : 0))); }
  /** Alinha os motores com P.engine; devolve false em monomotor. */
  function align() {
    if (count() < 2) { P.eng = null; return false; }
    if (!P.eng) { P.eng = [0, 1].map(() => ({ st: P.engine, t: 0, spool: 0 })); P.engAgg = P.engine; }
    else if (P.engine !== P.engAgg) {
      for (const e of P.eng) if (P.engine !== 'starting' || e.st === 'off') { e.st = P.engine; e.t = 0; }
      P.engAgg = P.engine;
    }
    return true;
  }
  window.DFS_ENG = {
    count,
    state: (i) => (align() ? P.eng[i].st : P.engine),
    /** Avança as partidas; chamada a cada passo da física. */
    sync(dt) {
      if (!align()) return false;
      for (const e of P.eng) if (e.st === 'starting') { e.t += dt; if (e.t > START) { e.st = 'on'; toast(`${NAME[P.eng.indexOf(e)]} funcionando`); } }
      refresh(); return true;
    },
    toggle(i) {
      if (!align()) return toggleEngine();
      if (FUEL.busy()) return toast('Aguarde o fim do abastecimento');
      if (window.DFS_GS && DFS_GS.busy()) return toast('Aguarde o fim do embarque');
      if (P.crashed) return;
      if (P.propStrike) return toast('Hélice danificada — reinicie o voo (R)');
      const e = P.eng[i];
      if (e.st === 'off') {
        if (window.DFS_SYS && !DFS_SYS.state.bat) return toast('Bateria desligada — ligue a BATERIA antes de dar partida', 3);
        if (P.fuel <= 0) return toast('Sem combustível!');
        e.st = 'starting'; e.t = 0; toast(`${NAME[i]}: dando partida…`);
        if (P.engine === 'off') Sound.starter();
      } else { e.st = 'off'; toast(`${NAME[i]} desligado`); }
      refresh();
    },
  };
})();
