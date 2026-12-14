'use strict';
// Utilidades comuns dos testes de física: caminhos do projeto, verificador simples e carregador de scripts clássicos.
const path = require('path'), fs = require('fs'), vm = require('vm'), { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '../../public/sim') + path.sep;

/** Verificador: ok(cond, mensagem) imprime ✓/✗; done() encerra o processo com 0 (tudo certo) ou 1. */
function checker(nome) {
  let fails = 0, total = 0;
  const ok = (c, m) => { total++; if (!c) { fails++; console.log('  ✗ FALHOU:', m); } else console.log('  ✓', m); return !!c; };
  const near = (a, b, t) => Math.abs(a - b) <= t;
  const angd = (a, b) => Math.abs(((a - b + 540) % 360) - 180);       // diferença angular em graus
  const done = () => { console.log(fails ? `\n[${nome}] ${fails} FALHA(S) em ${total} verificações` : `\n[${nome}] TODOS OS ${total} TESTES PASSARAM`); process.exit(fails ? 1 : 0); };
  return { ok, near, angd, done, section: (t) => console.log(t) };
}
const read = (rel) => fs.readFileSync(ROOT + rel, 'utf8');
/** Contexto vm "navegador mínimo" para rodar um script isolado (ex.: motor.js, weather.js). */
function miniCtx(extra = {}) {
  const c = { console, Math, Number, Object, Date, Promise, AbortController, setTimeout, clearTimeout, location: { search: '' }, setInterval: () => 0, ...extra };
  c.window = c; vm.createContext(c); return c;
}
async function loadThree() { return import(pathToFileURL(ROOT + 'vendor/three/three.module.js').href); }
module.exports = { ROOT, path, fs, vm, checker, read, miniCtx, loadThree };
