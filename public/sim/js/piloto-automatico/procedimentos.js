'use strict';
/* =========================================================================
   PROCEDIMENTOS DE APROXIMAÇÃO (RNP em T)
   OFICIAIS: cartas IAC do DECEA (AISWEB). Fonte: Departamento de Controle do Espaço Aéreo - DECEA. Uso em simulador, NÃO usar em voo real.
   Das cartas vêm: nomes dos fixos, altitudes, mínimos e arremetida. As DISTÂNCIAS dos fixos abaixo são a geometria padrão RNP
   (FAF 5 NM, IF 10 NM, IAFs a 5 NM do IF); com a carta em mãos, ajuste em `dist` (NM).
   Aeroportos sem carta aqui usam o mesmo desenho com altitudes calculadas (mostrado como "RNP padrão").
   ========================================================================= */
const PROC_OFICIAIS = {
  SNRU: {
    13: { name: 'RNP RWY 13', amdt: 'AIRAC 2409A1', da: 2891,
      L: ['RU004', 5000], R: ['RU007', 5000], C: ['RU006', 5000], IF: ['RU003', 4400], FAF: ['RU002', 3540], missed: { alt: 5000, turnAlt: 3500 } },
    31: { name: 'RNP RWY 31', amdt: 'AIRAC 2413A1', da: 2840,
      L: ['RU012', 4000], R: ['RU013', 4000], C: ['RU001', 4300], IF: ['RU008', 4000], FAF: ['RU009', 3500], missed: { alt: 4300, turnAlt: 3500 } },
  },
};
const PROC_DIST = { faf: 5, if: 10, arm: 5, c: 15 };   // NM a partir da cabeceira (arm = afastamento lateral do IF)
window.DFS_PROCS = PROC_OFICIAIS;
