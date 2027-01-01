'use strict';
/* =========================================================================
   AERÓDROMOS
   ========================================================================= */
/* Aeroporto de Caruaru (SNRU — Oscar Laranjeira): pista 13/31 de 1.803 × 31 m; prédios e modelos 3D do pacote FlyNordeste (assets/snru).
   Posições dos objetos já convertidas para o referencial da pista (u ao longo, v à direita) em assets/snru/snru.json. */
let SNRU = null;   // [objetos, ...GLTF dos 11 modelos] ou null se não carregou
const airports = [];
const colliders = [], papis = [], beacons = [], towerBeacons = [], worldObjs = [];
const lightsMat = new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, map: (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.28, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})() });
const rwNum = (deg) => pad2(Math.round((((deg % 360) + 360) % 360) / 10) || 36);
function localUV(ap, x, z) { const dx = x - ap.x, dz = z - ap.z; return [dx * ap.fx + dz * ap.fz, dx * ap.rx + dz * ap.rz]; }
function runwayAt(x, z) { for (const ap of airports) { const [u, v] = localUV(ap, x, z); if (Math.abs(u) <= ap.len / 2 + 6 && Math.abs(v) <= ap.wid / 2 + 3) return ap; } return null; }
function padAt(x, z) { for (const ap of airports) { const [u, v] = localUV(ap, x, z), pd = ap.pad; if (pd && u >= pd.u0 && u <= pd.u1 && v >= pd.v0 && v <= pd.v1) return ap; if (Math.abs(u) <= ap.len / 2 + 90 && v >= -(ap.wid / 2 + 70) && v <= ap.vExt) return ap; } return null; }
function nearRunway(x, z, m = 0) {
  for (const ap of airports) {
    const [u, v] = localUV(ap, x, z), pd = ap.pad;
    if (pd && u > pd.u0 - m && u < pd.u1 + m && v > pd.v0 - m && v < pd.v1 + m) return true;   // área do traçado real (OSM)
    if (Math.abs(u) < ap.len / 2 + 100 + m && v > -(ap.wid / 2 + 80 + m) && v < ap.vExt + 10 + m) return true;
    if (Math.abs(v) < 70 + m * 0.5 && Math.abs(u) < ap.len / 2 + 900) return true;
  }
  return false;
}
const matConcrete = new THREE.MeshStandardMaterial({ color: 0x9a9c9c, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
const matRedLight = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });
function addCollider(ap, name, u, v, hu, hv, top) {
  const x = ap.x + ap.fx * u + ap.rx * v, z = ap.z + ap.fz * u + ap.rz * v;
  colliders.push({ name, x, z, fx: ap.fx, fz: ap.fz, rx: ap.rx, rz: ap.rz, hu, hv, top: ap.elev + top, base: ap.elev - 2, r2: (hu + hv + 10) ** 2 });
}
const windsocks = [];
const B = {};   // modelos do Blender (buildings.glb)
// distância entre o bordo da pista e o pátio (cabe a taxiway paralela): definida por aeroporto em ap.off
function addRealBuildings(ap, grp, L) {
  if (!SNRU) return;
  const [objs, ...gl] = SNRU, DEG_ = Math.PI / 180, solid = new Set([0, 1, 2, 3, 4, 6, 7, 8]);
  const bbs = gl.map((g) => new THREE.Box3().setFromObject(g.scene));
  for (const o of objs) {
    const g = gl[o.m]; if (!g) continue;
    const m = g.scene.clone(true), th = -o.rel * DEG_;
    m.position.copy(L(o.u, o.v, o.y)); m.rotation.y = th; m.scale.setScalar(o.s);
    m.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } });
    grp.add(m);
    if (solid.has(o.m)) {   // colisão: retângulo da base do modelo, girado para o referencial da pista
      const b = bbs[o.m], c = Math.cos(th), s = Math.sin(th); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const x of [b.min.x, b.max.x]) for (const z of [b.min.z, b.max.z]) {
        const X = (x * c + z * s) * o.s, Z = (-x * s + z * c) * o.s, uu = o.u - Z, vv = o.v + X;
        u0 = Math.min(u0, uu); u1 = Math.max(u1, uu); v0 = Math.min(v0, vv); v1 = Math.max(v1, vv);
      }
      addCollider(ap, 'um prédio do aeroporto', (u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2, (v1 - v0) / 2, b.max.y * o.s);
    }
  }
}
/* Luzes de cabeceira e de fim de pista: a mesma luminária mostra verde para quem se aproxima e vermelho para quem está na pista. */
function addEndLights(ap, grp, L) {
  for (const end of [0, 1]) {
    const dir = end ? -1 : 1, disp = end ? ap.displaced31 || 0 : 0, thr = dir * (-ap.len / 2 + disp), half = ap.wid / 2;
    const make = (pts, fixed) => {
      const lp = [], col = new Float32Array(pts.length * 3);
      for (const [u, v] of pts) { const w = L(u, v, 0.4); lp.push(w.x, w.y, w.z); }
      for (let i = 0; i < pts.length; i++) col.set(fixed || [0.25, 1, 0.45], i * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const pt = new THREE.Points(g, lightsMat); grp.add(pt); return pt;
    };
    const across = []; for (let v = -half; v <= half + 0.1; v += 3) across.push([thr - dir * 1, v]);
    const wings = []; for (let k = 0; k < 4; k++) for (const s of [-1, 1]) wings.push([thr, s * (half + 1 + k * 2.5)]);
    const pt = make(disp ? wings : across);   // cabeceira deslocada: barras laterais, fora da pista
    if (disp) { const ends = []; for (let v = -half; v <= half + 0.1; v += 3) ends.push([dir * (-ap.len / 2 - 1), v]); make(ends, [1, 0.2, 0.12]); }
    let was = null;
    pt.onBeforeRender = (r, sc, cam) => {
      const onApproach = dir * (localUV(ap, cam.position.x, cam.position.z)[0] - thr) < 0;
      if (onApproach === was) return; was = onApproach;
      const c = pt.geometry.attributes.color;
      for (let i = 0; i < c.count; i++) c.setXYZ(i, onApproach ? 0.25 : 1, onApproach ? 1 : 0.2, onApproach ? 0.45 : 0.12);
      c.needsUpdate = true;
    };
  }
}

function buildAirport(ap) {
  const APRON_OFF = ap.off;
  const grp = new THREE.Group(); grp.position.set(ap.x, ap.elev, ap.z); grp.rotation.y = -ap.h; scene.add(grp); ap.grp = grp;
  const L = (u, v, y = 0) => new THREE.Vector3(v, y, -u);
  DFS_PISTA.runway(ap, grp, L);
  const apronD = ap.apD, apronL = ap.apL, apronU = ap.apU0 ?? (ap.main ? -ap.len / 2 + 170 + apronL / 2 : -ap.len / 4);
  ap.apronU = apronU; ap.apronD = apronD; ap.apronL = apronL;
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(apronD, apronL).rotateX(-Math.PI / 2), matConcrete);
  const osm = typeof osmHas === 'function' && osmHas(ap);   // com traçado real (OSM) o pátio e os prédios genéricos não são criados
  apron.position.copy(L(apronU, ap.wid / 2 + APRON_OFF + 0.5 + apronD / 2, 0.04)); apron.receiveShadow = true; if (!osm && ap.real && !window.DFS_SNRU) grp.add(apron);   // só Caruaru (dados AISWEB) usa o pátio do gerador
  const place = (src, u, v, rotY, s = 1) => {
    const o = src.clone(true); o.position.copy(L(u, v)); o.rotation.y = rotY; o.scale.setScalar(s);
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    grp.add(o); return o;
  };
  // hangar do Blender: 32 m de largura (porta voltada para a pista), 26 m de fundo, ~15 m de altura
  const hangar = (u, v, s) => {
    place(B.hangar, u, v, Math.PI / 2, s);
    addCollider(ap, 'um hangar', u, v, 24 * s, 14 * s, 15 * s);
  };
  if (ap.real) addRealBuildings(ap, grp, L);
  else if (osm) { /* prédios reais desenhados por DFS_OSM.build */ }
  /* sem dados reais: nenhum hangar, torre ou pátio é inventado — só a pista (OurAirports) */
  const ws = place(B.windsock, -ap.len / 2 + 120, -(ap.wid / 2 + 28), 0);
  windsocks.push({ pivot: ws, ap });
  if (ap.lit !== false) {   // pista sem iluminação nos dados (OurAirports "lighted" = 0) não ganha luzes nem PAPI
    const lp = [], lc = [];
    const pushL = (u, v, c) => { const w = L(u, v, 0.5); lp.push(w.x, w.y, w.z); lc.push(c[0], c[1], c[2]); };
    for (let u = -ap.len / 2; u <= ap.len / 2 + 0.1; u += 60) { pushL(u, ap.wid / 2 + 1, [1, 0.88, 0.6]); pushL(u, -ap.wid / 2 - 1, [1, 0.88, 0.6]); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
    grp.add(new THREE.Points(lg, lightsMat));
    addEndLights(ap, grp, L);
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 0.9, 0.9), new THREE.MeshBasicMaterial({ toneMapped: false }), 8);
    const dA = Math.min(300, ap.len * 0.3), m4 = new THREE.Matrix4();
    for (let e = 0; e < 2; e++) for (let i = 0; i < 4; i++) {
      const u = e === 0 ? -ap.len / 2 + dA : ap.len / 2 - dA, v = (e === 0 ? -1 : 1) * (ap.wid / 2 + 14 + i * 7);
      const w = L(u, v, 0.6), idx = e * 4 + i;
      pm.setMatrixAt(idx, m4.makeTranslation(w.x, w.y, w.z)); pm.setColorAt(idx, new THREE.Color(1, 1, 1));
      papis.push({ mesh: pm, idx, i, x: ap.x + ap.fx * u + ap.rx * v, z: ap.z + ap.fz * u + ap.rz * v, y: ap.elev + 0.6 });
    }
    pm.computeBoundingSphere(); grp.add(pm);
  }
  addAirportDetails(ap, grp, L, apronU, apronD, apronL);
}
function updateBeaconColors() { for (const b of beacons) b.mesh.material.color.setHex(b.ap.visited ? 0x47e08a : 0xffc23a); }
