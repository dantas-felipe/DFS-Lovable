'use strict';
/* INTERFACE (jsdom): painel e teclas do motor (mistura/magnetos) e modo de voo (Assistido × Realista) no menu lateral.
   Carrega index.html sem executar os scripts do jogo e roda só os módulos testados, com um "estado do jogo" mínimo. */
const { checker, ROOT, fs } = require('./util.cjs'), T = checker('interface'), ok = T.ok;
const { JSDOM } = require('jsdom');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = () => { const dom = new JSDOM(fs.readFileSync(ROOT + 'index.html', 'utf8'), { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' }); dom.window.__toasts = []; return dom; };
const script = (w, rel) => w.eval(fs.readFileSync(ROOT + rel, 'utf8'));
const pd = (w, el, y = 0) => el.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 10, clientY: y, button: 0 }));

async function motorUi() {
  T.section('A) painel do motor: mistura e magnetos');
  const dom = page(), w = dom.window;
  w.eval(`var P = { mix: 1, mag: 'both', engine: 'on', thr: 0.5, fuel: 1 }; var state = 'play'; var toast = function(m){ window.__toasts.push(m); };`);
  w.DFS_CURRENT_AIRCRAFT = 'c172'; w.DFS_ENGINE = { isLegacy: () => false }; w.DFS_ACT = {}; w.DFS_UI = () => ({ acId: 'c172', cam: 'cockpit', fl: 'UP', trim: '▲0', trimV: 0 }); w.DFS_STAT = () => ({});
  script(w, 'js/aviao/motor-controles.js'); script(w, 'js/interface/menus-laterais.js');
  const sysTile = [...w.document.querySelectorAll('.tl')].find((t) => t.dataset.fn === 'engine'), panel = w.document.getElementById('dp_engine');
  ok(!!sysTile && !!panel && /MISTURA/.test(panel.textContent) && /MAGNETOS/.test(panel.textContent), 'tile ENGINE em SYSTEMS e janela "Motor a pistão" com MISTURA e MAGNETOS');
  const mixTile = panel.querySelector('[data-drag="mix"]'), magTile = panel.querySelector('[data-fn="mag"]');
  pd(w, sysTile); ok(panel.classList.contains('open'), 'tocar em ENGINE abre a janela');
  await wait(350); const val = (t) => (t.querySelector('.tv') || {}).textContent;
  ok(val(mixTile) === 'RICH' && val(magTile) === 'BOTH', 'valores iniciais: RICH e BOTH');
  const seq = []; for (let i = 0; i < 4; i++) { pd(w, magTile); seq.push(w.eval('P.mag')); } ok(seq.join('>') === 'off>r>l>both', 'cada toque avança magnetos OFF → R → L → BOTH');
  w.DFS_ACT.mix(0.74); await wait(350); ok(val(mixTile) === '74%', 'mistura 74% aparece no botão');
  w.DFS_ACT.mix(0); await wait(350); ok(val(mixTile) === 'CUT', 'mistura 0 mostra CUT'); w.DFS_ACT.mix(1);
  w.eval('P.mix = 0.5'); w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Comma', bubbles: true })); await wait(600); const m1 = w.eval('P.mix'); w.dispatchEvent(new w.KeyboardEvent('keyup', { code: 'Comma', bubbles: true }));
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Period', bubbles: true })); await wait(600); const m2 = w.eval('P.mix'); w.dispatchEvent(new w.KeyboardEvent('keyup', { code: 'Period', bubbles: true }));
  ok(m1 < 0.4 && m2 > m1 + 0.1, `segurar "," empobrece (0,50 → ${m1.toFixed(2)}) e "." enriquece (→ ${m2.toFixed(2)})`);
  w.eval('state = "menu"'); const m3 = w.eval('P.mix'); w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Comma', bubbles: true })); await wait(300); w.dispatchEvent(new w.KeyboardEvent('keyup', { code: 'Comma', bubbles: true })); ok(w.eval('P.mix') === m3, 'fora do jogo as teclas não mexem na mistura'); w.eval('state = "play"');
  w.DFS_ACT.mix(0.5); await wait(200);
  const mm = (y) => mixTile.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: y }));
  pd(w, mixTile, 300); mm(280); mm(240); mixTile.dispatchEvent(new w.MouseEvent('pointerup', { bubbles: true })); ok(Math.abs(w.eval('P.mix') - 0.77) < 0.011, 'arrastar 60 px para cima: 50% → 77% (2 px por 1%)');
  mixTile.dispatchEvent(new w.WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })); ok(w.eval('P.mix') > 0.77, 'roda do mouse também ajusta');
  w.DFS_CURRENT_AIRCRAFT = 'tbm930'; await wait(350); ok(val(mixTile) === 'N/D' && val(magTile) === 'N/D', 'no TBM 930 (turboélice) os botões mostram N/D');
  const before = w.eval('P.mix'); w.DFS_ACT.mix(0.3); ok(w.eval('P.mix') === before, 'no TBM 930 a mistura não é alterada');
  w.DFS_CURRENT_AIRCRAFT = 'c172'; w.DFS_ENGINE = { isLegacy: () => true }; await wait(350); ok(val(mixTile) === 'N/D', 'no modo clássico os botões mostram N/D');
  w.close();
}

async function modoUi() {
  T.section('B) modo de voo: Assistido × Realista');
  const dom = page(), w = dom.window;
  w.eval(`var P = { mix: 1, mag: 'both', engine: 'on' }; var state = 'play'; var toast = function(m){ window.__toasts.push(m); };
    var pitchAssist = true, autoRudder = true, pitchAssistTarget = 0; var pitchDeg = function(){ return 4.5; }; var __saved = null;`);
  w.DFS_CURRENT_AIRCRAFT = 'c172'; w.DFS_ENGINE = { isLegacy: () => false }; w.DFS_ACT = {}; w.DFS_UI = () => ({ acId: 'c172', cam: 'cockpit', fl: 'UP', trim: '▲0', trimV: 0 }); w.DFS_STAT = () => ({});
  w.DFS_SET = { setInputMode(mode) { w.eval(`autoRudder = ${mode !== 'real'}; if (${mode !== 'real'} && !pitchAssist) pitchAssistTarget = pitchDeg(); pitchAssist = ${mode !== 'real'}; __saved = '${mode}';`); } };
  script(w, 'js/aviao/motor-controles.js'); script(w, 'js/controles/modo-de-voo.js'); script(w, 'js/interface/menus-laterais.js');
  const g = (e) => w.eval(e);
  ok(g('window.DFS_FLIGHT_MODE.label()') === 'ASSIST' && g('window.DFS_FLIGHT_MODE.isAssisted()'), 'começa ASSISTIDO (as duas ligadas, como sempre)');
  const u0 = w.DFS_UI(); ok(w.DFS_UI.__motor && w.DFS_UI.__fmode && u0.fmodeTxt === 'ASSIST' && u0.mixTxt === 'RICH', 'módulo do modo e do motor estendem DFS_UI sem se atrapalhar');
  w.DFS_ACT.fmode(); ok(g('!pitchAssist && !autoRudder') && g('window.DFS_FLIGHT_MODE.label()') === 'REAL' && g('__saved') === 'real', 'alternar → REALISTA (as duas desligadas e persistido)');
  ok(/REALISTA/.test(w.__toasts[w.__toasts.length - 1]) && /PgUp/.test(w.__toasts[w.__toasts.length - 1]), 'o aviso explica como pilotar sem assistência');
  w.DFS_ACT.fmode(); ok(g('pitchAssist && autoRudder') && g('pitchAssistTarget') === 4.5, 'alternar de volta → ASSISTIDO e o assistente captura a atitude atual');
  w.eval('autoRudder = false'); ok(g('window.DFS_FLIGHT_MODE.label()') === 'PARCIAL', 'só o assistente de nariz ligado → PARCIAL');
  w.DFS_ACT.fmode(); ok(g('!pitchAssist && !autoRudder'), 'alternar a partir de PARCIAL vai para REALISTA'); w.DFS_ACT.fmode('assist'); ok(g('pitchAssist && autoRudder'), 'fmode("assist") força ASSISTIDO');
  const tile = [...w.document.querySelectorAll('.tl')].find((t) => t.dataset.fn === 'fmode'); ok(!!tile && /MODO/.test(tile.textContent), 'tile MODO existe no painel Menu');
  await wait(350); const val = () => (tile.querySelector('.tv') || {}).textContent; ok(val() === 'ASSIST' && !tile.classList.contains('on'), 'tile mostra ASSIST e fica apagado');
  pd(w, tile); await wait(350); ok(g('!pitchAssist && !autoRudder') && val() === 'REAL' && tile.classList.contains('on'), 'tocar no tile liga o REALISTA: mostra REAL e acende');
  w.eval('pitchAssist = true'); await wait(350); ok(val() === 'PARCIAL' && !tile.classList.contains('on'), 'ligar só o assistente (tecla T) mostra PARCIAL e apaga');
  w.close();
}
(async () => { await motorUi(); await modoUi(); T.done(); })();
