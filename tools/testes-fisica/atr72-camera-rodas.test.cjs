'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.resolve(__dirname, '../..');
const camera = fs.readFileSync(path.join(root, 'public/sim/js/mundo/ciclo-dia-noite.js'), 'utf8');
const models = fs.readFileSync(path.join(root, 'public/sim/js/aviao/frota-modelos.js'), 'utf8');

assert(camera.includes("if (window.DFS_CURRENT_AIRCRAFT === 'atr72') _v1.y += 0.05;"), 'câmera ATR72 deve ficar 0,05 m acima da altura original após ajuste de +0,6 m');
assert(models.includes("wheelBase: wheel ? wheel.position.clone() : null"), 'posição local da roda deve ser salva depois do attach ao trem');
assert(models.includes('AV.base.wheel_N.q.copy(AV.parts.wheel_N.quaternion)'), 'roda do nariz deve salvar quaternion-base no espaço local do pivô esterçável');
assert(camera.includes('o.position.copy(rig.wheelBase)'), 'compressão deve usar posição local da roda no grupo do trem');

const compressionStart = camera.indexOf('// compressão do trem (as rodas sobem com o peso)');
const compressionEnd = camera.indexOf('if (AV.gearRig) updateGearRig', compressionStart);
assert(compressionStart >= 0 && compressionEnd > compressionStart, 'bloco de compressão das rodas deve existir');

// Remover comentários antes de procurar código antigo: a explicação do bloco
// menciona a propriedade antiga intencionalmente.
const compressionCode = camera.slice(compressionStart, compressionEnd).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
assert(!compressionCode.includes('AV.base[n].p'), 'compressão não pode usar a posição antiga relativa à fuselagem');

console.log('ATR72 câmera e rodas: altura e pivô local validados.');
