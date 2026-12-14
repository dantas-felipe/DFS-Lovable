'use strict';
/* =========================================================================
   MODO DE VOO — ASSISTIDO × REALISTA
   -------------------------------------------------------------------------
   Duas assistências escondem a física do avião:
   • Assistente de nariz (tecla T): mexe no compensador sozinho para segurar a atitude ao soltar o manche.
   • Leme automático (tecla K): anula a derrapagem nas curvas e na subida (coordena o avião).
   ASSISTIDO = as duas ligadas (padrão e comportamento de sempre).
   REALISTA  = as duas desligadas: compense a velocidade com PgUp/PgDn (ou [ e ]) e coordene com os pedais (Q/E).
   O avião é estável sem elas: compensado, ele segura a velocidade e a atitude com o manche solto
   (ver MODO_REALISTA.md e tools/testes-fisica). Assistente e leme continuam ligáveis um a um (T e K, ou Configurações);
   com só um deles ligado o modo aparece como PARCIAL.
   Escolha em: Configurações › Controles › Modo de voo · menu lateral › Assistência › MODO · etiqueta no canto do HUD.
   Depende de: entrada.js (pitchAssist, autoRudder), configuracoes.js (DFS_SET), abastecimento.js (DFS_ACT), instrumentos.js (DFS_UI).
   ========================================================================= */
(function () {
  const both = () => !!(pitchAssist && autoRudder), none = () => !pitchAssist && !autoRudder;
  const label = () => (both() ? 'ASSIST' : none() ? 'REAL' : 'PARCIAL');
  const say = (m) => { try { if (typeof toast === 'function') toast(m, 4); } catch (e) { /* sem HUD */ } };

  /** mode: 'real' | 'assist'. Aplica na hora e guarda nas Configurações. */
  function setMode(mode, quiet) {
    const real = mode === 'real';
    if (window.DFS_SET && DFS_SET.setInputMode) DFS_SET.setInputMode(mode);
    else { autoRudder = !real; if (!real && !pitchAssist) pitchAssistTarget = pitchDeg(); pitchAssist = !real; }
    if (!quiet) say(real ? 'Modo REALISTA — sem leme automático e sem assistente de nariz: compense com PgUp/PgDn e coordene com Q/E'
                         : 'Modo ASSISTIDO — leme automático e assistente de nariz ligados');
    return label();
  }
  /** Sem argumento: alterna. Parcial → vai para REALISTA. */
  function toggle() { return setMode(none() ? 'assist' : 'real'); }

  function install() {
    window.DFS_ACT = window.DFS_ACT || {};
    window.DFS_ACT.fmode = (m) => (m ? setMode(m) : toggle());
    if (typeof window.DFS_UI === 'function' && !window.DFS_UI.__fmode) {
      const ui0 = window.DFS_UI, ui1 = () => Object.assign(ui0(), { realMode: none(), fmodeTxt: label() });
      for (const k of Object.keys(ui0)) if (k.indexOf('__') === 0) ui1[k] = ui0[k];   // preserva as marcas de outros módulos (evita embrulhar de novo)
      ui1.__fmode = true; window.DFS_UI = ui1;
    }
  }
  install();
  window.addEventListener('load', install);
  window.DFS_FLIGHT_MODE = { set: setMode, toggle, label, isReal: none, isAssisted: both };
})();
