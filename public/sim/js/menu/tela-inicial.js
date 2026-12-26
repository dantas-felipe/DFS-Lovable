/* Tela principal: título e modos (Voo livre, Multiplayer, Desafio de pouso). O visual está em css/menu-principal.css. */
(function () {
  const start = document.getElementById('start'), free = document.getElementById('startBtn');
  if (!start || !free) return;
  const title = document.createElement('h1');
  title.className = 'hm-title';
  title.innerHTML = 'Prepare sua <em>decolagem.</em>';
  free.before(title);
  free.querySelector('.hm-t').textContent = 'Voo livre';
  const multi = start.querySelector('.hm-multi');
  multi.querySelector('.hm-s').textContent = 'Espaço aéreo compartilhado';
  const desafio = multi.cloneNode(true);
  desafio.classList.replace('hm-multi', 'hm-desafio');
  desafio.querySelector('.hm-t').textContent = 'Desafio de pouso';
  desafio.querySelector('.hm-s').textContent = 'Final, vento e nota do toque';
  multi.after(desafio);
})();
