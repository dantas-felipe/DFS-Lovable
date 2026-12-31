'use strict';
/* Pavimento realista: textura procedural em coordenadas do mundo, curvas arredondadas,
   concordâncias nas junções, linhas e placas. Tudo é montado uma vez, em poucas malhas. */
window.DFS_PAV = (() => {
  let noise = null;
  function noiseTex() {
    if (noise) return noise;
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'), img = g.createImageData(N, N), r = mulberry32(91);
    for (let i = 0; i < N * N; i++) { const v = 128 + (r() - 0.5) * 110; img.data.set([v, v, v, 255], i * 4); }
    g.putImageData(img, 0, 0);
    noise = new THREE.CanvasTexture(cv); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.anisotropy = MAX_ANISO;
    return noise;
  }
  // grain = brita, patch = manchas grandes, slab = tamanho da placa de concreto (m)
  function surface(color, offset, { grain = 0.5, patch = 0.35, slab = 0 } = {}) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.94, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset * 2 });
    const f = (x) => x.toFixed(3);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.pavNoise = { value: noiseTex() };
      sh.vertexShader = 'varying vec2 vPav;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPav = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = 'uniform sampler2D pavNoise;\nvarying vec2 vPav;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float gr = texture2D(pavNoise, vPav / 7.0).r - 0.5, pt = texture2D(pavNoise, vPav / 310.0).r - 0.5;
        diffuseColor.rgb *= 1.0 + gr * ${f(grain)} + pt * ${f(patch)};` + (slab ? `
        vec2 q = vPav / ${f(slab)}, e = min(fract(q), 1.0 - fract(q)) * ${f(slab)}, fw = fwidth(vPav);
        float joint = 1.0 - smoothstep(0.04, 0.04 + max(fw.x, fw.y), min(e.x, e.y));
        diffuseColor.rgb *= (0.94 + 0.12 * texture2D(pavNoise, (floor(q) + 0.5) / 256.0).r) * (1.0 - joint * 0.3 * clamp(1.5 - max(fw.x, fw.y), 0.0, 1.0));` : ''));
    };
    m.customProgramCacheKey = () => `pav-${grain}-${patch}-${slab}`;
    return m;
  }
  const buf = () => ({ pos: [], idx: [] });
  const vert = (B, L, u, v, y) => { const w = L(u, v, y); B.pos.push(w.x, w.y, w.z); return B.pos.length / 3 - 1; };
  function mesh(B, mat, grp) {
    if (!B.idx.length) return;
    const I = B.idx, P = B.pos;
    for (let i = 0; i < I.length; i += 3) {   // todas as faces viradas para cima (senão a luz escurece)
      const a = 3 * I[i], b = 3 * I[i + 1], c = 3 * I[i + 2];
      if ((P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]) < 0) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(B.idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; grp.add(m);
  }
  // arredonda os cantos de uma polilinha [u,v,...]
  function smooth(P, R = 20, closed = false) {
    const n = P.length / 2, out = [];
    for (let i = 0; i < n; i++) {
      const u = P[2 * i], v = P[2 * i + 1];
      if (!closed && (i === 0 || i === n - 1)) { out.push(u, v); continue; }
      const a = (i + n - 1) % n, b = (i + 1) % n;
      const au = P[2 * a] - u, av = P[2 * a + 1] - v, bu = P[2 * b] - u, bv = P[2 * b + 1] - v;
      const la = Math.hypot(au, av), lb = Math.hypot(bu, bv), d = Math.min(R, la * 0.48, lb * 0.48);
      if (d < 0.5) { out.push(u, v); continue; }
      for (let k = 0; k <= 8; k++) {
        const t = k / 8, s = 1 - t;
        out.push(u + s * s * au / la * d + t * t * bu / lb * d, v + s * s * av / la * d + t * t * bv / lb * d);
      }
    }
    return out;
  }
  function ribbon(B, L, P, w, y) {
    const n = P.length / 2; if (n < 2) return;
    const base = B.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      let du = P[2 * b] - P[2 * a], dv = P[2 * b + 1] - P[2 * a + 1]; const l = Math.hypot(du, dv) || 1; du /= l; dv /= l;
      vert(B, L, P[2 * i] - dv * w / 2, P[2 * i + 1] + du * w / 2, y); vert(B, L, P[2 * i] + dv * w / 2, P[2 * i + 1] - du * w / 2, y);
      if (i < n - 1) { const k = base + i * 2; B.idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  function fan(B, L, c, pts, y) {
    const k = vert(B, L, c[0], c[1], y);
    pts.forEach((p, i) => { const j = vert(B, L, p[0], p[1], y); if (i) B.idx.push(k, j - 1, j); });
  }
  const disc = (B, L, u, v, r, y) => fan(B, L, [u, v], Array.from({ length: 25 }, (_, i) => [u + Math.cos(i / 24 * 2 * Math.PI) * r, v + Math.sin(i / 24 * 2 * Math.PI) * r]), y);
  const bez = (a, b, c) => Array.from({ length: 17 }, (_, i) => { const t = i / 16, s = 1 - t; return [s * s * a[0] + 2 * s * t * b[0] + t * t * c[0], s * s * a[1] + 2 * s * t * b[1] + t * t * c[1]]; });
  // distância do ponto à polilinha, com a direção do trecho mais próximo
  function nearest(u, v, P) {
    let best = { d: Infinity };
    for (let i = 0; i + 3 < P.length; i += 2) {
      const du = P[i + 2] - P[i], dv = P[i + 3] - P[i + 1], l2 = du * du + dv * dv || 1;
      const t = Math.max(0, Math.min(1, ((u - P[i]) * du + (v - P[i + 1]) * dv) / l2));
      const pu = P[i] + du * t, pv = P[i + 1] + dv * t, d = Math.hypot(u - pu, v - pv);
      if (d < best.d) best = { d, u: pu, v: pv, tu: du / Math.sqrt(l2), tv: dv / Math.sqrt(l2) };
    }
    return best;
  }
  // concordância curva onde a ponta de uma taxiway encontra outra via (ou a pista)
  function fillets(lines, targets, L, pave, paint, y) {
    for (const a of lines) for (const end of [0, 1]) {
      const n = a.P.length / 2, i = end ? n - 1 : 0, k = end ? n - 2 : 1, u = a.P[2 * i], v = a.P[2 * i + 1];
      let du = a.P[2 * k] - u, dv = a.P[2 * k + 1] - v; const len = Math.hypot(du, dv) || 1; du /= len; dv /= len;
      let hit = null, o = null;
      for (const b of targets) { if (b === a) continue; const h = nearest(u, v, b.P); if (h.d < b.w / 2 && (!hit || h.d < hit.d)) { hit = h; o = b; } }
      if (!hit) continue;
      for (const s of [-1, 1]) {
        const tu = hit.tu * s, tv = hit.tv * s, cr = du * tv - dv * tu;
        if (Math.abs(cr) < 0.35) continue;
        const sg = Math.sign(cr), p = [hit.u - dv * sg * a.w / 2, hit.v + du * sg * a.w / 2], q = [hit.u + tv * sg * o.w / 2, hit.v - tu * sg * o.w / 2];
        const x = ((q[0] - p[0]) * tv - (q[1] - p[1]) * tu) / cr, C = [p[0] + du * x, p[1] + dv * x];
        const R = Math.min(16, len * 0.6, a.w);
        fan(pave, L, C, bez([C[0] + tu * R, C[1] + tv * R], C, [C[0] + du * R, C[1] + dv * R]), y);
        const D = Math.min(len, R + o.w / 2 + 6);
        paint(bez([hit.u + tu * D, hit.v + tv * D], [hit.u, hit.v], [hit.u + du * D, hit.v + dv * D]).flat());
      }
    }
  }
  // placas: um único atlas de textura e uma única malha por aeroporto
  function signs(grp, L, list) {
    if (!list.length) return;
    const texts = [...new Set(list.map((s) => `${s.hold ? 'R' : 'T'}|${s.text}`))].slice(0, 32), rows = texts.length;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96 * rows;
    const g = cv.getContext('2d');
    texts.forEach((key, i) => {
      const [kind, text] = key.split('|'), y = i * 96, red = kind === 'R';
      g.fillStyle = red ? '#b3141b' : '#0c0c0c'; g.fillRect(0, y, 256, 96);
      g.strokeStyle = red ? '#fff' : '#ffcc1f'; g.lineWidth = 5; g.strokeRect(7, y + 7, 242, 82);
      g.fillStyle = red ? '#fff' : '#ffcc1f'; g.font = 'bold 62px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 128, y + 51, 220);
    });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = MAX_ANISO;
    const pos = [], uv = [], idx = [], posts = buf();
    for (const s of list) {
      const i = texts.indexOf(`${s.hold ? 'R' : 'T'}|${s.text}`); if (i < 0) continue;
      const hw = s.hold ? 1.3 : 0.8, v0 = 1 - (i + 1) / rows, v1 = 1 - i / rows;
      for (const face of [1, -1]) {
        const ru = -s.du * face, rv = -s.dv * face, o = 0.04 * face, k = pos.length / 3;
        for (const [a, h] of [[-1, 0.45], [1, 0.45], [1, 1.4], [-1, 1.4]]) { const w = L(s.u + ru * hw * a + s.du * o, s.v + rv * hw * a + s.dv * o, h); pos.push(w.x, w.y, w.z); }
        uv.push(0, v0, 1, v0, 1, v1, 0, v1); idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
      for (const a of [-0.7, 0.7]) ribbon(posts, L, [s.u - s.du * hw * a - 0.06, s.v - s.dv * hw * a, s.u - s.du * hw * a + 0.06, s.v - s.dv * hw * a], 0.12, 0.08);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    grp.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })));
    mesh(posts, new THREE.MeshBasicMaterial({ color: 0x55585c }), grp);
  }
  // posição de espera: 2 linhas contínuas (lado da taxiway) e 2 tracejadas (lado da pista); (du,dv) aponta para a pista
  function holding(yel, L, u, v, du, dv, w, y) {
    const pu = -dv, pv = du, bar = (off, a, b) => ribbon(yel, L, [u + du * off + pu * a, v + dv * off + pv * a, u + du * off + pu * b, v + dv * off + pv * b], 0.3, y);
    bar(-0.9, -w / 2, w / 2); bar(-0.3, -w / 2, w / 2);
    for (let a = -w / 2; a < w / 2 - 0.5; a += 1.8) { bar(0.3, a, a + 0.9); bar(0.9, a, a + 0.9); }
  }
  return { surface, buf, mesh, smooth, ribbon, fan, disc, bez, nearest, fillets, signs, holding };
})();
