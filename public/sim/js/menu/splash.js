'use strict';
/* Tela de abertura: espelha o carregamento real (#loadBar, #loadText) e sai quando o jogo fica pronto. */
(() => {
  const el = document.getElementById('splash'), $ = (id) => document.getElementById(id);
  let shown = 0, bytes = 0;
  const count = (list) => list.forEach((r) => { bytes += r.encodedBodySize || 0; });
  try { new PerformanceObserver((l) => count(l.getEntries())).observe({ type: 'resource', buffered: true }); } catch (e) { /* navegador sem suporte */ }
  const t0 = performance.now();
  const timer = setInterval(() => {
    const ready = !$('startBtn').disabled;
    // a porcentagem nunca volta, mesmo quando um arquivo novo entra na conta
    shown = ready ? 100 : Math.max(shown, Math.min(99, parseFloat($('loadBar').style.width) || 0));
    const mb = bytes / 1048576, speed = mb / Math.max(1, (performance.now() - t0) / 1000);
    const n = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
    $('spPct').textContent = Math.round(shown) + '%';
    $('spMb').textContent = mb ? ` • ${n(mb)} MB (${n(speed)} MB/s)` : '';
    $('spFill').style.width = shown + '%';
    $('spStep').textContent = $('loadText').textContent;
    const failed = !$('loadErr') || !$('loadErr').classList.contains('hidden');
    if (ready || failed) {
      clearInterval(timer);
      if (ready) $('spStep').textContent = 'Pronto para voar';
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 600); }, ready ? 400 : 0);
    }
  }, 150);
})();
