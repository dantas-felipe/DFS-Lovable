'use strict';
/* =========================================================================
   PISTA PRINCIPAL E SINALIZAÇÃO HORIZONTAL
   - DFS_PISTA.runway(ap, grp, L): marcações em geometria (nítidas a qualquer distância), nas medidas do
     RBAC 154 / Anexo 14 da OACI. Nada além do que a pista tem: cabeceira, designação, eixo, ponto de visada,
     zona de toque, bordas e, quando os dados informam, cabeceira deslocada.
   - DFS_PISTA.update(noite): asfalto e tinta continuam visíveis, de leve, à noite.
   O grão e as manchas do piso vêm de DFS_PAV.surface (pavimento-realista.js), o mesmo das taxiways.
   ========================================================================= */
(function () {
  const lit = [];   // materiais com brilho noturno
  let night = 0;
  function glow(m, color, k) { m.emissive.set(color); m.emissiveIntensity = k * night; m.userData.brilho = k; lit.push(m); return m; }
  function update(n) { night = n; for (const m of lit) m.emissiveIntensity = m.userData.brilho * n; }

  /* ---------- algarismos e letras de designação: traços de 0,75 m numa caixa de 3 × 9 m (x à direita, y à frente) ---------- */
  const G = {
    0: [[-0.6, 8.6, 0.6, 8.6, 1.1, 7.6, 1.1, 1.4, 0.6, 0.4, -0.6, 0.4, -1.1, 1.4, -1.1, 7.6, -0.6, 8.6]],
    1: [[-0.9, 6.8, 0.3, 8.6, 0.3, 0.1]],
    2: [[-1.1, 7.4, -0.6, 8.6, 0.6, 8.6, 1.1, 7.5, 1.1, 5.8, -1.1, 1.6, -1.1, 0.4, 1.4, 0.4]],
    3: [[-1.3, 8.6, 1.1, 8.6, -0.2, 5.4, 0.5, 5.4, 1.1, 4.3, 1.1, 1.5, 0.5, 0.4, -0.6, 0.4, -1.1, 1.5]],
    4: [[0.5, 0.1, 0.5, 8.9], [0.5, 8.6, -1.1, 2.8, 1.4, 2.8]],
    5: [[1.1, 8.6, -1.1, 8.6, -1.1, 5.2, 0.5, 5.2, 1.1, 4.2, 1.1, 1.4, 0.5, 0.4, -1.3, 0.4]],
    6: [[0.8, 8.9, -1.1, 4.4, -1.1, 1.4, -0.6, 0.4, 0.6, 0.4, 1.1, 1.4, 1.1, 3.8, 0.6, 4.8, -0.9, 4.8]],
    7: [[-1.3, 8.6, 1.1, 8.6, -0.3, 0.1]],
    8: [[-0.6, 4.8, -1, 5.8, -1, 7.6, -0.6, 8.6, 0.6, 8.6, 1, 7.6, 1, 5.8, 0.6, 4.8, -0.6, 4.8, -1.1, 3.8, -1.1, 1.4, -0.6, 0.4, 0.6, 0.4, 1.1, 1.4, 1.1, 3.8, 0.6, 4.8]],
    9: [[-0.8, 0.1, 1.1, 4.6, 1.1, 7.6, 0.6, 8.6, -0.6, 8.6, -1.1, 7.6, -1.1, 5.2, -0.6, 4.2, 0.9, 4.2]],
    L: [[-0.9, 8.9, -0.9, 0.4, 1.3, 0.4]],
    R: [[-1.1, 0.1, -1.1, 8.6, 0.6, 8.6, 1.1, 7.6, 1.1, 5.8, 0.6, 4.8, -1.1, 4.8], [0.1, 4.8, 1.1, 0.1]],
    C: [[1.1, 7.4, 0.6, 8.6, -0.6, 8.6, -1.1, 7.6, -1.1, 1.4, -0.6, 0.4, 0.6, 0.4, 1.1, 1.6]],
  };

  function wearTexture(len, wid, ends) {   // tom do asfalto, trilhas das rodas e borracha onde há toque
    const cw = 128, ch = 2048, cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d'), r = mulberry32((len * 7 + wid) | 0);
    g.fillStyle = '#404347'; g.fillRect(0, 0, cw, ch);
    g.setTransform(cw / wid, 0, 0, ch / len, 0, 0);
    const lane = g.createLinearGradient(0, 0, wid, 0);
    lane.addColorStop(0, 'rgba(120,120,122,0.10)'); lane.addColorStop(0.3, 'rgba(0,0,0,0)'); lane.addColorStop(0.5, 'rgba(0,0,0,0.16)'); lane.addColorStop(0.7, 'rgba(0,0,0,0)'); lane.addColorStop(1, 'rgba(120,120,122,0.10)');
    g.fillStyle = lane; g.fillRect(0, 0, wid, len);
    // remendos de selante transversais
    g.strokeStyle = 'rgba(18,18,20,0.45)'; g.lineWidth = 0.12;
    for (let y = 8; y < len; y += 14 + r() * 30) { g.beginPath(); g.moveTo(0, y); for (let x = 4; x <= wid + 4; x += 4) g.lineTo(x, y + (r() - 0.5) * 1.6); g.stroke(); }
    for (const [end, disp] of ends.entries()) for (let i = 0; i < 150; i++) {   // y do canvas cresce da cabeceira B para a A
      const d = disp + 130 + (r() + r()) * 150, x = wid / 2 + (r() < 0.5 ? -1 : 1) * (1.4 + r() * 2.2), l = 12 + r() * 45, y = end === 0 ? len - d - l : d;
      const gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(8,8,10,0)'); gr.addColorStop(0.5, `rgba(8,8,10,${0.08 + r() * 0.17})`); gr.addColorStop(1, 'rgba(8,8,10,0)');
      g.fillStyle = gr; g.fillRect(x, y, 0.25 + r() * 0.5, l);
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO; return t;
  }

  function runway(ap, grp, L) {
    const len = ap.len, wid = ap.wid, disp = [0, ap.displaced31 || 0];
    const tex = wearTexture(len, wid, disp);
    const asf = DFS_PAV.surface(0xffffff, 2, { grain: 0.45, patch: 0.3 }); asf.map = asf.emissiveMap = tex;
    // à noite o asfalto devolve um pouco do céu: a faixa da pista continua distinguível do terreno
    glow(asf, 0x8fa0c8, 0.8);
    const base = new THREE.Mesh(new THREE.PlaneGeometry(wid, len).rotateX(-Math.PI / 2), asf);
    base.position.y = 0.05; base.receiveShadow = true; grp.add(base);

    const pos = [], idx = [];
    const quad = (pts) => { const k = pos.length / 3; for (const [u, v] of pts) { const p = L(u, v, 0.064); pos.push(p.x, p.y, p.z); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const side = wid >= 30 ? 0.9 : 0.45;
    for (const s of [-1, 1]) quad([[-len / 2, s * (wid / 2 - side - 0.1)], [len / 2, s * (wid / 2 - side - 0.1)], [len / 2, s * (wid / 2 - 0.1)], [-len / 2, s * (wid / 2 - 0.1)]]);
    const clStart = [];
    [ap.numA, ap.numB].forEach((num, end) => {
      const dir = end ? -1 : 1, u0 = dir * (-len / 2 + disp[end]);   // cabeceira (deslocada, se houver)
      const P = (d, x) => [u0 + dir * d, dir * x];                    // d = metros à frente da cabeceira, x = à direita do piloto
      const rect = (d0, d1, x0, x1) => quad([P(d0, x0), P(d1, x0), P(d1, x1), P(d0, x1)]);
      // faixas da cabeceira: 4/6/8/12/16 conforme a largura
      const nb = wid >= 60 ? 16 : wid >= 45 ? 12 : wid >= 30 ? 8 : wid >= 23 ? 6 : 4, half = nb / 2, bw = Math.min(1.8, (wid / 2 - 2.4 - 0.9) / (2 * half - 1));
      for (let i = 0; i < half; i++) for (const s of [-1, 1]) { const x = 0.9 + i * bw * 2; rect(6, 36, s * x, s * (x + bw)); }
      // designação
      const m = String(num || '').toUpperCase().match(/^(\d{1,2})([LRC])?$/);
      let dNum = 48;
      if (m) {
        const k = Math.min(1, wid / 30);
        const glyph = (ch, cx, d0) => {
          for (const line of G[ch]) for (let i = 0; i + 3 < line.length; i += 2) {
            let [ax, ay, bx, by] = line.slice(i, i + 4); const l = Math.hypot(bx - ax, by - ay), ex = (bx - ax) / l * 0.3, ey = (by - ay) / l * 0.3;
            ax -= ex; ay -= ey; bx += ex; by += ey; const nx = -(by - ay) / (l + 0.6) * 0.375, ny = (bx - ax) / (l + 0.6) * 0.375;
            quad([P(d0 + ay + ny, cx + (ax + nx) * k), P(d0 + by + ny, cx + (bx + nx) * k), P(d0 + by - ny, cx + (bx - nx) * k), P(d0 + ay - ny, cx + (ax - nx) * k)]);
          }
        };
        if (m[2]) { glyph(m[2], 0, dNum); dNum += 15; }
        const digits = m[1].padStart(2, '0'); glyph(digits[0], -2.1 * k, dNum); glyph(digits[1], 2.1 * k, dNum);
        dNum += 9;
      }
      clStart[end] = disp[end] + dNum + 12;
      // ponto de visada e zona de toque (distâncias pela pista disponível para pouso)
      const lda = len - disp[end];
      const aim = lda < 800 ? 150 : lda < 1200 ? 250 : lda < 2400 ? 300 : 400, inner = Math.min(18, wid * 0.5), aw = Math.max(2, Math.min(6, wid / 2 - inner / 2 - 1.6));
      if (lda > 500) for (const s of [-1, 1]) rect(aim, aim + (lda >= 1200 ? 45 : 30), s * inner / 2, s * (inner / 2 + aw));
      if (len > 900) {
        const pairs = lda < 1200 ? 2 : lda < 1500 ? 3 : lda < 2400 ? 4 : 6;
        for (let i = 1; i <= pairs; i++) {
          const d = 150 * i; if (Math.abs(d - aim) <= 50) continue;
          for (const s of [-1, 1]) for (let j = 0; j < 2; j++) { const x = inner / 2 + j * 2.6; rect(d, d + 22.5, s * x, s * (x + 1.3)); }
        }
      }
      // cabeceira deslocada: barra transversal e setas no eixo até ela
      if (disp[end] > 0) {
        rect(-1.8, 0, -(wid / 2 - side - 0.1), wid / 2 - side - 0.1);
        for (let d = -disp[end] + 8; d + 26 < -2; d += 36) {
          rect(d, d + 18, -0.22, 0.22);
          quad([P(d + 18, -1.4), P(d + 26, 0), P(d + 26, 0), P(d + 18, 1.4)]);
        }
      }
    });
    // eixo: 30 m pintados, 20 m de intervalo
    for (let u = -len / 2 + clStart[0]; u <= len / 2 - clStart[1] - 15; u += 50) { const u1 = Math.min(u + 30, len / 2 - clStart[1]); quad([[u, -0.23], [u1, -0.23], [u1, 0.23], [u, 0.23]]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const mp = new THREE.Mesh(g, glow(DFS_PAV.surface(0xe6e5df, 4, { grain: 0.25, patch: 0.22 }), 0xe6e5df, 0.07)); mp.receiveShadow = true; grp.add(mp);
  }

  window.DFS_PISTA = { runway, update };
})();
