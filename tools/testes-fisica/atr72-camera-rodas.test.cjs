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
assert(camera.includes('AV.base[n].p') === false, 'compressão não pode reutilizar posição relativa à fuselagem');

console.log('ATR72 câmera e rodas: altura e pivô local validados.');
