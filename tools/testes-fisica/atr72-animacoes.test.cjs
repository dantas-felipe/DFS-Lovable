'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.resolve(__dirname, '../..');
const glbPath = path.join(root, 'public/sim/assets/aircraft/atr72-complete.glb');
const glb = fs.readFileSync(glbPath);
assert.strictEqual(glb.toString('ascii', 0, 4), 'glTF', 'cabeçalho GLB');
assert.strictEqual(glb.readUInt32LE(4), 2, 'versão GLB 2');
assert.strictEqual(glb.readUInt32LE(8), glb.length, 'tamanho GLB');

let offset = 12, document = null;
while (offset < glb.length) {
  const size = glb.readUInt32LE(offset);
  const type = glb.toString('ascii', offset + 4, offset + 8);
  offset += 8;
  if (type === 'JSON') document = JSON.parse(glb.toString('utf8', offset, offset + size).replace(/\\0+$/g, ''));
  offset += size;
}
assert(document && Array.isArray(document.nodes), 'estrutura de nós do ATR72');
const names = new Set(document.nodes.map((node) => node.name).filter(Boolean));
const required = [
  'yokepitch_node', 'yokeroll0', 'yokeroll1',
  'throttleL', 'throttleR', 'pedal0_node', 'pedal1_node',
  'flapsLever', 'gearlever', 'cargodr'
];
for (const name of required) assert(names.has(name), 'nó GLB ausente: ' + name);

const animation = fs.readFileSync(path.join(root, 'public/sim/js/aviao/atr72-animacoes.js'), 'utf8');
for (const name of required) assert(animation.includes("'" + name + "'"), 'mapeamento de animação ausente: ' + name);
assert(animation.includes('DFS_CARGO_DOOR'), 'porta do bagageiro ligada ao controle');
const doors = fs.readFileSync(path.join(root, 'public/sim/js/aviao/portas.js'), 'utf8');
const menu = fs.readFileSync(path.join(root, 'public/sim/js/interface/menus-laterais.js'), 'utf8');
const ground = fs.readFileSync(path.join(root, 'public/sim/js/interface/embarque-carga.js'), 'utf8');
assert(doors.includes('window.DFS_CARGO_DOOR'), 'API da porta de carga');
assert(menu.includes("fn: 'cargoDoor'"), 'comando de bagageiro no menu');
assert(ground.includes("busyCargo: () => !!(G.run && G.run.k === 'cargo')"), 'abertura automática durante carregamento');

console.log('ATR72 animações: GLB, manche, manetes, pedais, alavancas e bagageiro validados.');
