'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.resolve(__dirname, '../..');
const camera = fs.readFileSync(path.join(root, 'public/sim/js/mundo/ciclo-dia-noite.js'), 'utf8');
const models = fs.readFileSync(path.join(root, 'public/sim/js/aviao/frota-modelos.js'), 'utf8');
const frota = fs.readFileSync(path.join(root, 'public/sim/js/aviao/frota.js'), 'utf8');

assert(camera.includes("if (window.DFS_CURRENT_AIRCRAFT === 'atr72') _v1.y += 0.05;"), 'câmera ATR72 deve ficar 0,05 m acima da altura original após ajuste de +0,6 m');
assert(models.includes("wheelBase: wheel ? wheel.position.clone() : null"), 'posição local da roda deve ser salva depois do attach ao trem');
assert(models.includes('AV.base.wheel_N.q.copy(AV.parts.wheel_N.quaternion)'), 'roda do nariz deve salvar quaternion-base no espaço local do pivô esterçável');
assert(camera.includes('o.position.copy(rig.wheelBase)'), 'compressão deve usar posição local da roda no grupo do trem');
assert(camera.includes('noseGroup.position.copy(noseRig.nosegearBase)'), 'compressão dianteira deve mover o conjunto do nariz em coordenadas locais');
assert(models.includes('rig.N.nosegearBase = grp.position.clone()'), 'pivô do trem dianteiro deve guardar sua posição-base local');
assert(!frota.includes('wN.rotation.y = P.steer'), 'esterçamento não pode ser aplicado diretamente à roda; deve ocorrer somente no pivô nosegear');
assert(!frota.includes('updateGroundGearVisuals(dt)'), 'não pode haver animação duplicada das rodas durante a física');

const compressionStart = camera.indexOf('// Compressão do trem em coordenadas locais de cada conjunto.');
const compressionEnd = camera.indexOf('if (AV.gearRig) updateGearRig', compressionStart);
assert(compressionStart >= 0 && compressionEnd > compressionStart, 'bloco de compressão das rodas deve existir');

// Remover comentários antes de procurar código antigo: a explicação do bloco
// menciona a propriedade antiga intencionalmente.
const compressionCode = camera.slice(compressionStart, compressionEnd).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
assert(!compressionCode.includes('AV.base[n].p'), 'compressão não pode usar a posição antiga relativa à fuselagem');

console.log('ATR72 câmera e rodas: altura e pivô local validados.');
