/* Pinturas (liveries) dos aviões: c = [cor base, cor 1, cor 2] · st = estilo (cheat = listras laterais, belly = barriga, tips = pontas, full = completo). Matrículas no formato brasileiro. */
window.DFS_LIVERIES = [
  { id: 'stock', g: 'FÁBRICA', n: 'ORIGINAL', s: 'ORIG.', c: ['#f2f4f6', '#c9ced4', '#8a929b'], st: 'cheat' },
  { id: 'sabia', g: 'COMPANHIAS (FICTÍCIAS)', n: 'SABIÁ', s: 'SABIÁ', name: 'SABIÁ', c: ['#f7f4ee', '#b4531d', '#4a2f22'], st: 'cauda' },
  { id: 'ipe', g: 'COMPANHIAS (FICTÍCIAS)', n: 'IPÊ LINHAS AÉREAS', s: 'IPÊ', name: 'IPÊ', c: ['#f7f6f2', '#5f2a84', '#f2c200'], st: 'onda' },
  { id: 'jangada', g: 'COMPANHIAS (FICTÍCIAS)', n: 'JANGADA', s: 'JANGADA', name: 'JANGADA', c: ['#f5f8f8', '#00666f', '#ff6b55'], st: 'cauda' },
  { id: 'mandacaru', g: 'COMPANHIAS (FICTÍCIAS)', n: 'MANDACARU', s: 'MANDAC.', name: 'MANDACARU', c: ['#f6f6f0', '#1d6338', '#b9cf3a'], st: 'onda' },
  { id: 'tucano', g: 'COMPANHIAS (FICTÍCIAS)', n: 'TUCANO AÉREA', s: 'TUCANO', name: 'TUCANO', c: ['#f4f5f6', '#14161a', '#f5a300'], st: 'cauda' },
  { id: 'exec-marinho', g: 'EXECUTIVAS', n: 'MARINHO E OURO', s: 'MARINHO', c: ['#f4f3ef', '#0f1f3d', '#b9974a'], st: 'linha' },
  { id: 'exec-grafite', g: 'EXECUTIVAS', n: 'GRAFITE', s: 'GRAFITE', c: ['#3a3f46', '#15171a', '#c7ccd2'], st: 'linha' },
  { id: 'exec-champanhe', g: 'EXECUTIVAS', n: 'CHAMPANHE', s: 'CHAMP.', c: ['#d9ccb0', '#5a4630', '#f4efe2'], st: 'linha' },
  { id: 'exec-vinho', g: 'EXECUTIVAS', n: 'PÉROLA E VINHO', s: 'VINHO', c: ['#f3f1ec', '#6e1428', '#9a9ea6'], st: 'cauda' },
  { id: 'azul', g: 'CLÁSSICAS', n: 'AEROCLUBE AZUL', s: 'AZUL', c: ['#f4f6f8', '#1f5fbf', '#7fb5ff'], st: 'cheat' },
  { id: 'brasil', g: 'CLÁSSICAS', n: 'BRASIL', s: 'BRASIL', c: ['#f6f7f4', '#0a8f3c', '#f7d117'], st: 'full' },
  { id: 'escola', g: 'CLÁSSICAS', n: 'ESCOLA DE VOO', s: 'ESCOLA', c: ['#f2c200', '#151515', '#f6f6f6'], st: 'cheat' },
  { id: 'vermelho', g: 'CLÁSSICAS', n: 'ESPORTIVO VERMELHO', s: 'VERM.', c: ['#f4f4f2', '#d6212a', '#1a1a1a'], st: 'belly' },
  { id: 'executivo', g: 'CLÁSSICAS', n: 'EXECUTIVO OURO', s: 'EXEC.', c: ['#2b2f36', '#c8a24a', '#e8e8e8'], st: 'cheat' },
  { id: 'costa', g: 'CLÁSSICAS', n: 'LITORAL', s: 'LITORAL', c: ['#f4f7f7', '#00a6a6', '#ff7a1a'], st: 'tips' },
  { id: 'noturna', g: 'CLÁSSICAS', n: 'NOTURNA', s: 'NOTURNA', c: ['#15171b', '#ff3b30', '#6b7480'], st: 'cheat' },
  { id: 'patrulha', g: 'CLÁSSICAS', n: 'PATRULHA CINZA', s: 'PATRULHA', c: ['#8b949c', '#f2c200', '#2f3a45'], st: 'tips' },
  { id: 'custom', g: 'CLÁSSICAS', n: 'PERSONALIZADA', s: 'PERS.', c: ['#f4f6f8', '#ff6a1a', '#1a2a44'], st: 'cheat' }
];
