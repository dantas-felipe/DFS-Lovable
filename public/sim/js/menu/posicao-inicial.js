/* Onde o voo começa: pátio, gate ou cabeceira (voo livre e plano de voo). */
(function () {
  window.DFS_START = 'patio';
  const pick = document.createElement('select');
  pick.setAttribute('aria-label', 'Iniciar em');
  [['Iniciar no pátio', 'patio'], ['Iniciar no gate / vaga', 'gate'], ['Iniciar na cabeceira', 'cab']].forEach(([t, v]) => pick.add(new Option(t, v)));
  pick.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 6px);z-index:99;padding:8px 12px;border-radius:8px;background:#0d2440;color:#fff;border:1px solid #3d7fd6;font:600 13px system-ui,sans-serif';
  pick.addEventListener('change', () => {
    window.DFS_START = pick.value;
    if (!document.getElementById('sel').classList.contains('hidden')) respawn(airports[sel.ap]);
  });
  setInterval(() => {
    const host = [document.getElementById('sel')].find((e) => e && e.getClientRects().length);
    if (!host) pick.remove();
    else if (pick.parentNode !== host) host.appendChild(pick);
  }, 400);
})();
