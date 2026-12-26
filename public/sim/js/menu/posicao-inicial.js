/* Onde o voo começa: pátio, gate ou cabeceira (voo livre e plano de voo). */
(function () {
  window.DFS_START = 'patio';
  // as vagas chegam pela internet depois do avião: enquanto ele não se mexeu, leva para a vaga
  setInterval(() => {
    const s = window.DFS_SPAWN;
    if (!s || window.DFS_START === 'cab' || P.engine !== 'off' || P.vel.length() > 0.5 || Math.hypot(P.pos.x - s.x, P.pos.z - s.z) > 2) return;
    const v = osmSpawn(s.ap);
    if (!v || (Math.hypot(v.x - s.x, v.z - s.z) < 1 && s.hdg === v.hdg)) return;
    P.pos.set(v.x, 0, v.z); P.q.setFromAxisAngle(UP, -v.hdg * Math.PI / 180); basis(); placeOnGround();
    Object.assign(s, { x: v.x, z: v.z, hdg: v.hdg });
  }, 1000);
})();
