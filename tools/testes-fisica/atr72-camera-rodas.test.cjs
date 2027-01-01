'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.resolve(__dirname, '../..');
const camera = fs.readFileSync(path.join(root, 'public/sim/js/mundo/ciclo-dia-noite.js'), 'utf8');
const models = fs.readFileSync(path.join(root, 'public/sim/js/aviao/frota-modelos.js'), 'utf8');

assert(camera.includes("if (window.DFS_CURRENT_AIRCRAFT === 'atr72') _v1.y -= 0.55;"), 'câmera ATR72 deve baixar exatamente 0,55 m');
assert(models.includes("wheelBase: wheel ? wheel.position.clone() : null"), 'posição local da roda deve ser salva depois do attach ao trem');
assert(camera.includes('o.position.copy(rig.wheelBase)'), 'compressão deve usar posição local da roda no grupo do trem');

// A verificação deve ficar restrita ao bloco de compressão das rodas.
// AV.base[n].p é usado legitimamente em outras animações (ex.: manche),
// portanto procurá-lo no arquivo inteiro gera falso positivo.
const compressionStart = camera.indexOf('// compressão do trem (as rodas sobem com o peso)');
const compressionEnd = camera.indexOf('if (AV.gearRig) updateGearRig', compressionStart);
assert(compressionStart >= 0 && compressionEnd > compressionStart, 'bloco de compressão das rodas deve existir');
const compressionBlock = camera.slice(compressionStart, compressionEnd);
assert(!compressionBlock.includes('AV.base[n].p'), 'compressão não pode reutilizar posição relativa à fuselagem');

console.log('ATR72 câmera e rodas: altura e pivô local validados.');
