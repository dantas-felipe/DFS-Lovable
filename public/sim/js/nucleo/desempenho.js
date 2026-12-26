'use strict';
/* Resolução automática: se o voo ficar abaixo de ~27 FPS, desenha com menos pixels; com folga, volta ao normal.
   Só muda a resolução da cena 3D (painéis e botões continuam nítidos). */
(function () {
  try { window.DFS_AUTORES = localStorage.getItem('dfs_autores') !== '0'; } catch (e) { window.DFS_AUTORES = true; }
  let last = 0, frames = 0, time = 0, good = 0;
  function set(pr) { pixelRatio = pr; renderer.setPixelRatio(pr); }
  // no cockpit a resolução nunca cai abaixo deste piso, seja qual for a qualidade escolhida
  let elevado = false;
  const piso = () => (typeof camMode !== 'undefined' && camMode === 'cockpit' ? Math.min(window.devicePixelRatio || 1, 1.75) : 0);
  (function tick(now) {
    requestAnimationFrame(tick);
    if (state === 'play') {
      if (pixelRatio < piso()) { set(piso()); elevado = true; }
      else if (elevado && !piso()) { set(BASE_PR); elevado = false; }
    }
    const dt = (now - last) / 1000; last = now;
    if (!(dt > 0 && dt < 0.5) || state !== 'play' || document.hidden) return;
    frames++; time += dt;
    if (time < 3) return;
    const fps = frames / time; frames = 0; time = 0;
    if (!window.DFS_AUTORES) { if (pixelRatio < BASE_PR) set(BASE_PR); return; }
    const min = Math.max(piso(), Math.min(0.85, BASE_PR));
    if (fps < 27 && pixelRatio > min) { set(Math.max(min, pixelRatio - 0.15)); good = 0; }
    else if (fps > 45 && pixelRatio < BASE_PR) { if (++good >= 3) { set(Math.min(BASE_PR, pixelRatio + 0.1)); good = 0; } }
    else good = 0;
  })(0);
})();
