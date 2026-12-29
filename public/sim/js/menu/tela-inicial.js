/* Tela principal: título e botão Voo livre. O visual está em css/menu-principal.css. */
(function () {
  const start = document.getElementById('start'), free = document.getElementById('startBtn');
  if (!start || !free) return;
  const title = document.createElement('h1');
  title.className = 'hm-title';
  title.innerHTML = 'Prepare sua <em>decolagem.</em>';
  free.before(title);
  free.querySelector('.hm-t').textContent = 'Voo livre';
})();
