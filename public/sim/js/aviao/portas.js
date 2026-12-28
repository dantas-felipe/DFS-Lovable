'use strict';
/* PORTA do avião: botão em SYSTEMS (só nos modelos com porta móvel). No embarque ela abre sozinha e depois volta ao que o botão pediu. */
(function () {
  const has = () => { const d = window.DFS_FLEET && window.DFS_FLEET[window.DFS_CURRENT_AIRCRAFT]; return !!(d && d.door); };
  const busy = () => !!(window.DFS_GS && DFS_GS.busy());
  window.DFS_DOOR = {
    available: has,
    open: () => {
      if (P.doorSel && !P.onGround) P.doorSel = 0; // saiu do chão: a porta fecha sozinha
      return has() && (!!P.doorSel || busy());
    },
    toggle() {
      if (!has() || P.crashed) return;
      if (busy()) return toast('A porta fica aberta durante o embarque');
      if (!P.doorSel && !P.onGround) return toast('A porta só abre no solo');
      P.doorSel = P.doorSel ? 0 : 1; toast(P.doorSel ? 'Porta abrindo' : 'Porta fechando');
    },
  };
})();
