'use strict';
// Roda todos os testes de física/interface em sequência (cada um em um processo) e resume. Uso: npm run test:fisica
const { spawnSync } = require('child_process'), path = require('path');
const testes = ['motor', 'vento', 'clima-e2e', 'magnetismo', 'estabilidade', 'resposta', 'frota', 'interface', 'atr72-animacoes', 'atr72-camera-rodas', 'atr72-painel', 'alertas-voz'];
const filtro = process.argv[2]; let falhou = [];
for (const t of testes) {
  if (filtro && !t.includes(filtro)) continue;
  console.log(`\n══════════ ${t} ══════════`);
  const r = spawnSync(process.execPath, [path.join(__dirname, t + '.test.cjs')], { stdio: 'inherit', timeout: 600000 });
  if (r.status !== 0) falhou.push(t);
}
console.log(falhou.length ? `\n✗ FALHARAM: ${falhou.join(', ')}` : '\n✓ TODOS OS TESTES PASSARAM');
process.exit(falhou.length ? 1 : 0);
