'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.resolve(__dirname, '../..');
const camera = fs.readFileSync(path.join(root, 'public/sim/js/mundo/ciclo-dia-noite.js'), 'utf8');
const models = fs.readFileSync(path.join(root, 'public/sim/js/aviao/frota-modelos.js'), 'utf8');
const frota = fs.readFileSync(path.join(root, 'public/sim/js/aviao/frota.js'), 'utf8');

assert(camera.includes("if (window.DFS_CURRENT_AIRCRAFT === 'atr72') _v1.y -= 0.25;"), 'câmera ATR72 deve baixar mais 0,05 m sem alterar outras aeronaves');
assert(models.includes("wheelBase: wheel ? wheel.position.clone() : null"), 'posição local da roda deve ser salva depois do attach ao trem');
assert(models.includes('AV.base.wheel_N.q.copy(AV.parts.wheel_N.quaternion)'), 'roda do nariz deve salvar quaternion-base no espaço local do pivô esterçável');
assert(camera.includes('o.position.copy(rig.wheelBase)'), 'compressão deve usar posição local da roda no grupo do trem');
assert(camera.includes('noseGroup.position.copy(noseRig.nosegearBase)'), 'compressão dianteira deve mover o conjunto do nariz em coordenadas locais');
assert(models.includes('rig.N.nosegearBase = grp.position.clone()'), 'pivô do trem dianteiro deve guardar sua posição-base local');
assert(models.includes('grp.position.y -= noseGearExtension'), 'perna do nariz deve estender até a altura de contato com o solo');
assert(models.includes('gearNPoint.y -= noseGearExtension'), 'ponto físico da bequilha deve acompanhar a extensão visual');
assert(models.includes('AV.cgOffset = new THREE.Vector3(0, 0, cgOffsetZ)'), 'modelo deve preservar a posição visual com o CG deslocado');
assert(models.includes('const V = (a) => new THREE.Vector3(a[0], a[1], a[2])'), 'pivôs, rodas e dobradiças visuais devem permanecer nas coordenadas originais do GLB');
assert(models.includes('const PV = (a) => new THREE.Vector3(a[0], a[1], a[2] + cgOffsetZ)'), 'pontos físicos devem ser convertidos separadamente para o referencial do CG');
assert(models.includes('gearL: PV(g.wheels.L), gearR: PV(g.wheels.R), gearN: PV(g.wheels.N)'), 'contatos físicos das rodas devem usar coordenadas relativas ao CG');
assert(frota.includes("'cgOffset', 'root'"), 'offset do CG deve acompanhar a aeronave ativa ao trocar de modelo');
assert(camera.includes('_v1.copy(AV.cgOffset).applyQuaternion(P.q)'), 'offset visual do modelo deve girar junto com a atitude da aeronave');
assert(frota.includes('P.pos.sub(cgWorldOffset)'), 'spawn deve converter origem visual para posição física do CG');
assert(models.includes('g.wheels.N[3] - g.wheels.N[1] - 0.025'), 'compressão inicial da bequilha deve ser recalibrada para a carga estática');
assert(frota.includes("window.DFS_CURRENT_AIRCRAFT === 'atr72' ? 0.025 : 0.05"), 'placeOnGround deve usar a compressão inicial do ATR72');
assert(!frota.includes('wN.rotation.y = P.steer'), 'esterçamento não pode ser aplicado diretamente à roda; deve ocorrer somente no pivô nosegear');
assert(!frota.includes('updateGroundGearVisuals(dt)'), 'não pode haver animação duplicada das rodas durante a física');

const compressionStart = camera.indexOf('// Compressão do trem em coordenadas locais de cada conjunto.');
const compressionEnd = camera.indexOf('if (AV.gearRig) updateGearRig', compressionStart);
assert(compressionStart >= 0 && compressionEnd > compressionStart, 'bloco de compressão das rodas deve existir');

// Remover comentários antes de procurar código antigo: a explicação do bloco
// menciona a propriedade antiga intencionalmente.
const compressionCode = camera.slice(compressionStart, compressionEnd).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
assert(!compressionCode.includes('AV.base[n].p'), 'compressão não pode usar a posição antiga relativa à fuselagem');


const glb = fs.readFileSync(path.join(root, 'public/sim/assets/aircraft/atr72-complete.glb'));
assert.strictEqual(glb.toString('ascii', 0, 4), 'glTF', 'cabeçalho GLB do ATR72');
let offset = 12, gltf = null;
while (offset < glb.length) {
  const size = glb.readUInt32LE(offset);
  const type = glb.toString('ascii', offset + 4, offset + 8);
  offset += 8;
  if (type === 'JSON') { gltf = JSON.parse(glb.toString('utf8', offset, offset + size).trim()); break; }
  offset += size;
}
assert(gltf && Array.isArray(gltf.nodes), 'nós do GLB do ATR72');
const wheelIndex = gltf.nodes.findIndex((node) => node.name === 'wheel_N_source');
assert(wheelIndex >= 0, 'malha real da roda do nariz no GLB');
const wheelNode = gltf.nodes[wheelIndex];
const parentIndex = gltf.nodes.findIndex((node) => (node.children || []).includes(wheelIndex));
assert(parentIndex >= 0, 'roda do nariz deve ter nó pai no GLB');
const parent = gltf.nodes[parentIndex], primitive = gltf.meshes[wheelNode.mesh].primitives[0];
const bounds = gltf.accessors[primitive.attributes.POSITION];
assert(bounds.min && bounds.max, 'limites geométricos da roda do nariz');
const local = bounds.min.map((v, i) => (v + bounds.max[i]) * 0.5);
const matrix = parent.matrix || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...(parent.translation || [0, 0, 0]), 1];
const sourceCenter = [
  matrix[0] * local[0] + matrix[4] * local[1] + matrix[8] * local[2] + matrix[12],
  matrix[1] * local[0] + matrix[5] * local[1] + matrix[9] * local[2] + matrix[13],
  matrix[2] * local[0] + matrix[6] * local[1] + matrix[10] * local[2] + matrix[14]
];
const modelCenter = [-sourceCenter[2], sourceCenter[1], sourceCenter[0]];
const fleetText = fs.readFileSync(path.join(root, 'public/sim/js/boot/frota-dados.js'), 'utf8');
const fleetStart = fleetText.indexOf('window.DFS_FLEET =');
assert(fleetStart >= 0, 'declaração DFS_FLEET encontrada');
const fleetJson = JSON.parse(fleetText.slice(fleetStart + 'window.DFS_FLEET ='.length, fleetText.lastIndexOf(';')));
const configuredWheel = fleetJson.atr72.geo.wheels.N;
assert.strictEqual(fleetJson.atr72.geo.cgOffsetZ, 0.8, 'CG do ATR72 deve ficar 0,8 m à frente do ponto de referência do modelo');
for (let axis = 0; axis < 3; axis++) {
  assert(Math.abs(configuredWheel[axis] - modelCenter[axis]) < 0.02,
    'ponto de contato/pivô da roda do nariz deve coincidir com o centro da malha GLB no eixo ' + axis);
}

console.log('ATR72 câmera e rodas: altura, eixo, CG e contato geométrico validados.');
