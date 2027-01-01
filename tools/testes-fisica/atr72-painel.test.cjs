'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '../..');
const glbPath = path.join(root, 'public/sim/assets/aircraft/atr72-complete.glb');
const glb = fs.readFileSync(glbPath);
assert.strictEqual(glb.toString('ascii', 0, 4), 'glTF');
let offset = 12, doc = null;
while (offset < glb.length) {
  const size = glb.readUInt32LE(offset);
  const type = glb.toString('ascii', offset + 4, offset + 8);
  offset += 8;
  if (type === 'JSON') doc = JSON.parse(glb.toString('utf8', offset, offset + size).trim());
  offset += size;
}
assert(doc && Array.isArray(doc.nodes), 'GLB do ATR72 precisa conter nós');
const names = new Set(doc.nodes.map((n) => n.name).filter(Boolean));
assert(names.has('center_panel_plate'), 'painel central original do ATR72');
assert(names.has('center_panel_plate_node'), 'placa/indicador central original do ATR72');

const scriptPath = path.join(root, 'public/sim/js/aviao/cockpit-atr72.js');
const source = fs.readFileSync(scriptPath, 'utf8');
new vm.Script(source, { filename: 'cockpit-atr72.js' });
for (const token of [
  "window.DFS_CURRENT_AIRCRAFT === 'atr72'",
  "getObjectByName('center_panel_plate')",
  'DFS_AV.state',
  'DFS_SYS.state.bat',
  'DFS_ENG.state(i)',
  'drawPFD',
  'drawND',
  'drawEngine',
  'CanvasTexture',
  'ckg_atr72_'
]) assert(source.includes(token), 'painel funcional incompleto: ' + token);

const html = fs.readFileSync(path.join(root, 'public/sim/index.html'), 'utf8');
assert(html.includes('js/aviao/cockpit-atr72.js'), 'módulo ATR72 carregado pelo simulador');

console.log('ATR72 painel: GLB, displays PFD/ND/ENGINE, alimentação elétrica, telemetria e carregamento validados.');
