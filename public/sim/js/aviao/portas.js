'use strict';
/* PORTA do avião: botão em SYSTEMS (só nos modelos com porta móvel). No embarque ela abre sozinha e depois volta ao que o botão pediu. */
(function () {
  const has = () => {
    const d = window.DFS_FLEET && window.DFS_FLEET[window.DFS_CURRENT_AIRCRAFT];
    return !!(d && d.door) || (window.DFS_CURRENT_AIRCRAFT === 'atr72' &&
      !!(window.DFS_ATR72_ANIM && window.DFS_ATR72_ANIM.hasPassengerDoor && window.DFS_ATR72_ANIM.hasPassengerDoor()));
  };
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
      if (!P.doorSel && window.DFS_CURRENT_AIRCRAFT === 'atr72') {
        if (Math.hypot(P.vel.x, P.vel.z) > 1.5) return toast('Pare o avião antes de abrir a porta');
        if (P.engine !== 'off') return toast('Desligue os motores antes de abrir a porta dos passageiros');
        if (!P.parking) return toast('Acione o freio de estacionamento antes de abrir a porta');
      }
      P.doorSel = P.doorSel ? 0 : 1; toast(P.doorSel ? 'Porta abrindo' : 'Porta fechando');
    },
  };

  // Porta do compartimento de carga do ATR72 (peça independente no modelo GLB).
  const hasCargo = () => window.DFS_CURRENT_AIRCRAFT === 'atr72' && !!(AV.parts && AV.parts.cargoDoor);
  const cargoBusy = () => !!(window.DFS_GS && DFS_GS.busyCargo && DFS_GS.busyCargo());
  window.DFS_CARGO_DOOR = {
    available: hasCargo,
    open: () => {
      if (P.cargoDoorSel && (!P.onGround || P.engine !== 'off')) P.cargoDoorSel = 0;
      return hasCargo() && (!!P.cargoDoorSel || cargoBusy());
    },
    toggle() {
      if (!hasCargo() || P.crashed) return;
      if (window.DFS_GS && DFS_GS.busy()) return toast('Aguarde o fim da operação de solo');
      if (!P.onGround || Math.hypot(P.vel.x, P.vel.z) > 1.5) return toast('O bagageiro só abre com o avião parado no solo');
      if (P.engine !== 'off') return toast('Desligue os motores antes de abrir o bagageiro');
      if (!P.parking) return toast('Acione o freio de estacionamento antes de abrir o bagageiro');
      P.cargoDoorSel = P.cargoDoorSel ? 0 : 1;
      toast(P.cargoDoorSel ? 'Porta do bagageiro abrindo' : 'Porta do bagageiro fechando');
    },
  };
})();
