'use strict';
/* =========================================================================
   RESPOSTA DOS COMANDOS — SUAVE · NORMAL · ÁGIL
   -------------------------------------------------------------------------
   Só mexe no CAMINHO DO COMANDO (teclado e toque); a aerodinâmica do avião não muda.
   O avião já responde rápido ao manche: com comando total a 90 kt, +10° de nariz em ~0,3 s e 30° de inclinação em ~0,6 s
   (ver tools/testes-fisica/resposta.test.cjs). A sensação de "lento" vem do caminho do comando:
   • Teclado: o comando entra em rampa (antes: profundor 0,7/s, aileron 1,8/s, pedal 2,2/s; volta ao centro mais rápido).
   • Toque: o manche virtual usa uma curva que suaviza pequenos desvios (expoente 1,25) e precisa do curso inteiro para o comando total.
   Normal = comportamento de sempre. Ágil = rampas ~2× mais rápidas, curva quase linear e ganho 1,3× no toque.
   Escolha: Configurações › Controles › Resposta dos comandos (e Sensibilidade do toque, 50–200%).
   Quem usa: frota.js (rampas do teclado), entrada.js (ganho do toque), toque.js (curva do manche virtual).
   ========================================================================= */
(function () {
  // rampas: [subida do comando, volta ao centro] em "curso total" por segundo
  const TABLE = {
    soft:   { pitch: [0.5, 2.0], roll: [1.2, 3.0], yaw: [1.6, 3.0], touchGain: 0.85, touchExp: 1.5 },
    normal: { pitch: [0.7, 2.5], roll: [1.8, 4.0], yaw: [2.2, 4.0], touchGain: 1.0, touchExp: 1.25 },
    agile:  { pitch: [1.6, 4.0], roll: [3.2, 6.0], yaw: [3.6, 6.0], touchGain: 1.3, touchExp: 1.05 },
  };
  const mode = () => { const I = window.DFS_INPUT; return (I && TABLE[I.resp]) || TABLE.normal; };
  window.DFS_RESP = {
    TABLE,
    rates: () => mode(),
    /** Ganho total do manche virtual: preset × sensibilidade do toque (50–200%). */
    touchGain: () => { const I = window.DFS_INPUT; const s = I && Number.isFinite(I.tsens) ? Math.max(0.5, Math.min(2, I.tsens)) : 1; return mode().touchGain * s; },
    /** Curva do manche virtual: sinal(v)·|v|^expoente (1 = linear). */
    curve: (v) => Math.sign(v) * Math.pow(Math.abs(v), mode().touchExp),
  };
})();
