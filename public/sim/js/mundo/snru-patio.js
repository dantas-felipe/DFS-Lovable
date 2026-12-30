/* Caruaru (SNRU): pátio, taxiways e retornos traçados sobre imagem de satélite (medidas estimadas).
   u = ao longo da pista (+ para a cabeceira 31), v = para o sul; metros. */
window.DFS_SNRU = {
  add(ap, grp, L) {
    const mat = (color, k) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k });
    const asf = mat(0x55575a, 1), con = mat(0x8d8b84, 2), joint = mat(0x66655f, 3), yel = mat(0xe8b923, 4), wht = mat(0xe4e4dc, 4), blu = mat(0x2d55a8, 4);
    const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; grp.add(o); return o; };
    const poly = (pts, m, y) => {
      const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(v, u)));
      mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), m).position.y = y;
    };
    // faixa ao longo de uma linha; dash > 0 = tracejada
    const line = (pts, w, m, y, dash = 0) => {
      for (let i = 1; i < pts.length; i++) {
        const [u0, v0] = pts[i - 1], [u1, v1] = pts[i], len = Math.hypot(u1 - u0, v1 - v0), n = dash ? Math.floor(len / (dash * 2)) : 1;
        for (let k = 0; k < n; k++) {
          const a = dash ? (k * 2 * dash) / len : 0, b = dash ? a + dash / len : 1, t = (a + b) / 2;
          const o = mesh(new THREE.PlaneGeometry(w, len * (b - a) + (dash ? 0 : w)).rotateX(-Math.PI / 2), m);
          o.position.copy(L(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, y)); o.rotation.y = Math.atan2(v1 - v0, -(u1 - u0));
        }
      }
    };
    const h = ap.len / 2;
    // retornos: cabeceira 13 (lado sul) e 31 (lado norte)
    poly([[-h, 14], [-h + 70, 14], [-h + 45, 30], [-h + 30, 43], [-h + 12, 45], [-h, 36]], asf, 0.03);
    poly([[h, -14], [h - 70, -14], [h - 45, -30], [h - 30, -45], [h - 10, -48], [h, -38]], asf, 0.03);
    // pátio: asfalto a oeste, placas de concreto a leste
    poly([[-64, 104], [-35, 98], [100, 100], [101, 163], [-53, 156]], con, 0.035);
    for (let u = -50; u <= 99; u += 7) line([[u, 103], [u, 154]], 0.15, joint, 0.046);
    for (let v = 103; v <= 154; v += 8.5) line([[-52, v], [99, v]], 0.15, joint, 0.046);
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
    for (let u = -5; u <= 10; u += 2.2) line([[u, 75], [u, 77.5]], 1.1, yel, 0.062);
    // três posições de parada, nariz para o terminal
    for (const u of [-18, 5, 28]) {
      line([[u, 112], [u, 140]], 0.3, yel, 0.062);
      line([[u - 2, 140], [u + 2, 140]], 0.6, yel, 0.062);
      line([[u - 8, 124], [u + 8, 124], [u + 8, 147], [u - 8, 147], [u - 8, 124]], 0.18, wht, 0.06);
    }
    // via de serviço tracejada e faixa azul de pedestres junto ao terminal
    line([[-55, 151], [99, 156]], 0.3, wht, 0.062, 2.5);
    line([[-52, 156.5], [100, 162]], 2.2, blu, 0.058);

    // Limites distintos: "pad" identifica o pátio para lógica de pouso;
    // "flat" define a faixa que precisa acompanhar a cota da pista na física.
    // Sem ap.flat, padFlat() usava ap.vExt (inexistente em SNRU), gerando NaN
    // e deixando o terreno irregular sob o pátio/taxiway.
    ap.pad = { u0: -64, u1: 101, v0: 98, v1: 163 };
    ap.flat = { u0: -910, u1: 910, v0: -30, v1: 170 };
    ap.vExt = ap.flat.v1;

    // Pavimento para a física, vaga inicial e caminhão de abastecimento.
    paved.push({ ap, u: 18, v: 131, hu: 83, hv: 33 });
    ap.apronD = 2 * (137.5 - ap.wid / 2 - ap.off - 0.5);
    Object.defineProperty(ap, 'apronU', { configurable: true, get: () => (window.DFS_START === 'gate' ? -18 : 5), set() {} });
    const truck = makeFuelTruck(), hu = 70, vr = 145;
    truck.position.copy(L(hu, vr, 0)); grp.add(truck);
    ap.L = L; ap.truck = { g: truck, u: hu, v: vr, th: 0, home: [hu, vr], hth: 0, beacon: truck.userData.beacon, path: null, fin: null };
    if (window.DFS_PATIO) DFS_PATIO.add(ap, grp, L, 5, ap.apronD, 160);
  },
};
