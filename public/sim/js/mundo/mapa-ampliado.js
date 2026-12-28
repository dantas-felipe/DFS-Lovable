'use strict';
/* =========================================================================
   MAPA AMPLIADO: o mundo detalhado continua com 40 × 40 km; em volta dele há um anel até 80 × 80 km, para caber os
   procedimentos de aproximação (o IAF fica a até ~28 km da cabeceira).
   Relevo do anel: elevação real (Terrarium/AWS z11), baixada no carregamento; sem rede (ou demorando), o relevo da borda
   é espelhado. Imagem: a textura base espelha e os tiles de satélite online (tiles.js) entram por cima perto do avião.
   No anel não há árvores, casas, rios nem lagos.
   ========================================================================= */
(function () {
  const STEP = 150, Z = 11, WAIT = 7000;
  const DEM = (x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`;
  const mirror = (v) => (v > HALF ? 2 * HALF - v : v < -HALF ? -2 * HALF - v : v);
  async function realRelief(ext, n) {   // grade de alturas reais, ou null
    const geo = window.DFST && window.DFST.latlon(0, 0); if (!geo) return null;
    const world = 2 ** Z * 256, px = new Float64Array(n * n), py = new Float64Array(n * n), tiles = new Map();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [la, lo] = window.DFST.latlon(-ext + i * STEP, -ext + j * STEP), s = Math.sin(la * DEG), k = j * n + i;
      px[k] = (lo + 180) / 360 * world - 0.5; py[k] = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world - 0.5;
      for (const dx of [0, 1]) for (const dy of [0, 1]) { const tx = Math.floor((px[k] + dx) / 256), ty = Math.floor((py[k] + dy) / 256); tiles.set(tx + '/' + ty, [tx, ty]); }
    }
    if (tiles.size > 80) return null;
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d', { willReadFrequently: true });
    await Promise.all([...tiles].map(async ([key, [tx, ty]]) => {
      const r = await fetch(DEM(tx, ty)); if (!r.ok) throw new Error('relevo ' + r.status);
      const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      g.drawImage(bmp, 0, 0); tiles.set(key, g.getImageData(0, 0, 256, 256).data);
    }));
    const at = (x, y) => { const d = tiles.get(Math.floor(x / 256) + '/' + Math.floor(y / 256)), o = (((y % 256) + 256) % 256 * 256 + ((x % 256) + 256) % 256) * 4; return d[o] * 256 + d[o + 1] + d[o + 2] / 256 - 32768; };
    const H = new Float32Array(n * n);
    for (let k = 0; k < n * n; k++) {
      const ix = Math.floor(px[k]), iy = Math.floor(py[k]), fx = px[k] - ix, fy = py[k] - iy;
      H[k] = Math.max(0, (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy);
    }
    return H;
  }
  function sample(o, x, z) {
    const gx = clamp((x + o.ext) / STEP, 0, o.n - 1.001), gz = clamp((z + o.ext) / STEP, 0, o.n - 1.001), i = Math.floor(gx), j = Math.floor(gz), tx = gx - i, tz = gz - j, H = o.H, n = o.n;
    return (H[j * n + i] * (1 - tx) + H[j * n + i + 1] * tx) * (1 - tz) + (H[(j + 1) * n + i] * (1 - tx) + H[(j + 1) * n + i + 1] * tx) * tz;
  }
  window.DFS_MAPA = {
    async prepare(colorTex) {
      const ext = HALF * 2, n = Math.ceil(2 * ext / STEP) + 1;
      W.outer = null; W.ext = ext;
      colorTex.wrapS = colorTex.wrapT = THREE.MirroredRepeatWrapping;
      let H = null, off = 0;
      try { H = await Promise.race([realRelief(ext, n), new Promise((r) => setTimeout(r, WAIT, null))]); } catch (e) { console.warn('[mapa] relevo externo indisponível', e); }
      if (H) {   // acerta o nível com o relevo detalhado pela mediana das diferenças na borda
        const o = { H, n, ext }, dif = [];
        for (let v = -HALF; v <= HALF; v += 500) for (const [x, z] of [[v, -HALF], [v, HALF], [-HALF, v], [HALF, v]]) dif.push(coreHeight(x, z) - sample(o, x, z));
        off = dif.sort((a, b) => a - b)[dif.length >> 1];
      }
      W.outer = { H, n, ext, off };
      return !!H;
    },
    height(x, z) {
      const o = W.outer, edge = coreHeight(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF));
      if (!o.H) return coreHeight(mirror(x), mirror(z));
      const d = Math.hypot(Math.max(0, Math.abs(x) - HALF), Math.max(0, Math.abs(z) - HALF));
      return lerp(edge, sample(o, x, z) + o.off, smooth(0, 2500, d));
    },
  };
})();
