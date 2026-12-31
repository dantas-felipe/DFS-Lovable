/* Caruaru (SNRU): pátio, taxiways e retornos traçados sobre imagem de satélite (medidas estimadas).
   u = ao longo da pista (+ para a cabeceira 31), v = para o sul; metros. */
window.DFS_SNRU = {
  add(ap, grp, L) {
    const PV = DFS_PAV;
    const asf = PV.surface(0x55575a, 1), con = PV.surface(0x93918a, 2, { grain: 0.22, patch: 0.3, slab: 7 });
    const yel = PV.surface(0xf0c62e, 4, { grain: 0.3, patch: 0.2 }), wht = PV.surface(0xe4e4dc, 4, { grain: 0.35 }), blu = PV.surface(0x2d55a8, 4), blk = PV.surface(0x161616, 3);
    const bufs = new Map([asf, con, blk, yel, wht, blu].map((m) => [m, PV.buf()]));
    const poly = (pts, m, y) => {
      const P = PV.smooth(pts.flat(), 8, true), B = bufs.get(m), v2 = [];
      for (let i = 0; i < P.length; i += 2) v2.push(new THREE.Vector2(P[i], P[i + 1]));
      const base = B.pos.length / 3;
      for (const q of v2) { const w = L(q.x, q.y, y); B.pos.push(w.x, w.y, w.z); }
      for (const t of THREE.ShapeUtils.triangulateShape(v2, [])) B.idx.push(base + t[0], base + t[1], base + t[2]);
    };
    // faixa contínua com cantos arredondados; dash > 0 = tracejada
    const line = (pts, w, m, y, dash = 0) => {
      const P = PV.smooth(pts.flat(), m === yel ? 12 : 1.5), B = bufs.get(m);
      if (dash) {
        const [[u0, v0], [u1, v1]] = pts, len = Math.hypot(u1 - u0, v1 - v0);
        for (let d = 0; d + dash <= len; d += dash * 2) PV.ribbon(B, L, [d, d + dash].flatMap((q) => [u0 + (u1 - u0) * q / len, v0 + (v1 - v0) * q / len]), w, y);
      } else {
        PV.ribbon(B, L, P, w, y);
        if (m === yel && w === 0.3) PV.ribbon(bufs.get(blk), L, P, 0.6, y - 0.004);
      }
    };
    const h = ap.len / 2;
    // retornos: cabeceira 13 (lado sul) e 31 (lado norte)
    poly([[-h, 14], [-h + 70, 14], [-h + 45, 30], [-h + 30, 43], [-h + 12, 45], [-h, 36]], asf, 0.03);
    poly([[h, -14], [h - 70, -14], [h - 45, -30], [h - 30, -45], [h - 10, -48], [h, -38]], asf, 0.03);
    // pátio: asfalto a oeste, placas de concreto a leste
    poly([[-64, 104], [-35, 98], [100, 100], [101, 163], [-53, 156]], con, 0.035);
    // taxiway principal (saída com curvas em Y) e taxiway diagonal oeste
    poly([[-25, 14], [31, 14], [15, 20], [11, 32], [11, 90], [16, 98], [28, 101], [-22, 101], [-9, 97], [-6, 88], [-6, 32], [-10, 20]], asf, 0.04);
    const diag = [[-297, 2], [-230, 26], [-132, 82], [-90, 115], [-52, 125]];
    line(diag, 15, asf, 0.038);
    line(diag, 0.3, yel, 0.06);
    line([[2.5, 14], [2.5, 112]], 0.3, yel, 0.06);
    line([[-24, 1], [-3, 16], [2.5, 34]], 0.3, yel, 0.06);
    line([[30, 1], [8, 16], [2.5, 34]], 0.3, yel, 0.06);
    line([[-52, 125], [-35, 112], [28, 112]], 0.3, yel, 0.06);
    // barra de espera antes da pista
    PV.holding(bufs.get(yel), L, 2.5, 75, 0, -1, 17, 0.064);
    PV.signs(grp, L, [
      { u: -10, v: 75, du: 0, dv: -1, hold: true, text: '13-31' }, { u: 15, v: 75, du: 0, dv: -1, text: 'A' },
      { u: -126, v: 70, du: 0.83, dv: 0.56, text: 'B' }, { u: 16, v: 95, du: 0, dv: 1, text: 'PÁTIO' },
    ]);
    // concordâncias curvas na saída da taxiway diagonal
    PV.disc(bufs.get(asf), L, -52, 125, 7.5, 0.037);
    // três posições de parada, nariz para o terminal
    for (const u of [-18, 5, 28]) {
      line([[u, 112], [u, 140]], 0.3, yel, 0.062);
      line([[u - 2, 140], [u + 2, 140]], 0.6, yel, 0.062);
      line([[u - 8, 124], [u + 8, 124], [u + 8, 147], [u - 8, 147], [u - 8, 124]], 0.18, wht, 0.06);
    }
    // via de serviço tracejada e faixa azul de pedestres junto ao terminal
    line([[-55, 151], [99, 156]], 0.3, wht, 0.062, 2.5);
    line([[-52, 156.5], [100, 162]], 2.2, blu, 0.058);

    for (const [m, B] of bufs) PV.mesh(B, m, grp);

    // pavimento para a física, vaga inicial e caminhão de abastecimento
    paved.push({ ap, u: 18, v: 131, hu: 83, hv: 33 });
    ap.apronD = 2 * (137.5 - ap.wid / 2 - ap.off - 0.5);
    Object.defineProperty(ap, 'apronU', { configurable: true, get: () => (window.DFS_START === 'gate' ? -18 : 5), set() {} });
    const truck = makeFuelTruck(), hu = 70, vr = 145;
    truck.position.copy(L(hu, vr, 0)); grp.add(truck);
    ap.L = L; ap.truck = { g: truck, u: hu, v: vr, th: 0, home: [hu, vr], hth: 0, beacon: truck.userData.beacon, path: null, fin: null };
    if (window.DFS_PATIO) DFS_PATIO.add(ap, grp, L, 5, ap.apronD, 160);
  },
};
