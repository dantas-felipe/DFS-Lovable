'use strict';
/* Resolução adaptativa da cena 3D.
   O HUD e os instrumentos em canvas/DOM mantêm a própria resolução.
   A câmera do cockpit NÃO deve impor um piso alto de pixelRatio: em celulares
   isso bloqueava a redução automática e podia deixar o voo preso em ~10 FPS. */
(function () {
  try { window.DFS_AUTORES = localStorage.getItem('dfs_autores') !== '0'; } catch (e) { window.DFS_AUTORES = true; }

  let last = 0, frames = 0, time = 0, good = 0;

  function set(pr) {
    const next = Math.max(0.5, Math.min(BASE_PR, pr));
    if (Math.abs(pixelRatio - next) < 0.001) return;
    pixelRatio = next;
    renderer.setPixelRatio(next);
  }

  // Mantém um limite mínimo de legibilidade, mas permite reduzir a carga da GPU.
  // O piso não muda entre cockpit e câmeras externas.
  const minPixelRatio = () => {
    const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    return Math.min(BASE_PR, touch ? 0.65 : 0.75);
  };

  (function tick(now) {
    requestAnimationFrame(tick);

    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    if (!(dt > 0 && dt < 0.5) || state !== 'play' || document.hidden) return;

    frames++;
    time += dt;
    if (time < 3) return;

    const fpsNow = frames / time;
    frames = 0;
    time = 0;

    if (!window.DFS_AUTORES) {
      if (pixelRatio < BASE_PR) set(BASE_PR);
      good = 0;
      return;
    }

    const min = minPixelRatio();
    if (fpsNow < 27 && pixelRatio > min + 0.001) {
      set(Math.max(min, pixelRatio - 0.15));
      good = 0;
    } else if (fpsNow > 45 && pixelRatio < BASE_PR - 0.001) {
      if (++good >= 3) {
        set(Math.min(BASE_PR, pixelRatio + 0.1));
        good = 0;
      }
    } else {
      good = 0;
    }
  })(0);
})();
