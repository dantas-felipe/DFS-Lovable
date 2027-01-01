'use strict';
/* =========================================================================
   AVIÃO — montagem genérica dos modelos da frota (boot/frota-dados.js)
   AC3D/FlightGear: X longitudinal (positivo para trás), Y vertical e Z lateral
   (positivo para a esquerda). DFS: X lateral (positivo para a direita),
   Y vertical e Z longitudinal (positivo para trás).
   Conversão correta: DFS X = -AC3D Z; DFS Y = AC3D Y; DFS Z = AC3D X.
   ========================================================================= */
const ATR_SOURCE_TO_DFS = new THREE.Matrix4().set(
  0, 0, -1, 0,
  0, 1,  0, 0,
  1, 0,  0, 0,
  0, 0,  0, 1
);
function setupFleet(id, gltf) {
  const data = window.DFS_FLEET[id], g = data.geo, model = gltf.scene;
  const cgOffsetZ = Number(g.cgOffsetZ) || 0;
  AV.cgOffset = new THREE.Vector3(0, 0, cgOffsetZ);
  // V mantém pivôs e peças no referencial visual original do GLB.
  // PV converte pontos físicos para o referencial do centro de gravidade.
  const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const PV = (a) => new THREE.Vector3(a[0], a[1], a[2] + cgOffsetZ);
  // Extensão calculada para assentar também a bequilha do ATR72: compensa a diferença
  // entre altura/raio das rodas principais e dianteira, mantendo o GLB como referência.
  const noseGearExtension = id === 'atr72'
    ? Math.max(0, (g.wheels.L[3] - g.wheels.L[1] - 0.09) - (g.wheels.N[3] - g.wheels.N[1] - 0.025))
    : 0;
  // O ATR72 possui várias texturas grandes. Em telas touch, limitar a 1024 px
  // evita picos de memória/GPU durante a primeira renderização em celulares.
  const textureLimit = id === 'atr72' && TOUCH
    ? Math.min(QUAL[qual].tex, 1024)
    : (qual === 'high' ? 4096 : QUAL[qual].tex);
  shrinkTextures(model, textureLimit);
  // Exterior e Flight Deck FGMEMBERS compartilham coordenadas AC3D; conversão aplicada uma única vez no grupo completo.
  if (id === 'atr72') {
    model.position.set(0, 0, 0);
    model.quaternion.setFromRotationMatrix(ATR_SOURCE_TO_DFS);
    model.scale.set(1, 1, 1);
    model.traverse((o) => {
      if (o.name === 'lpropblur' || o.name === 'rpropblur') o.visible = false;
      // "tailsupport" é uma haste de suporte/exportação sob a cauda, não uma
      // superfície ou peça operacional do ATR72.
      if (o.name === 'tailsupport') o.visible = false;
    });
  }
  AV.root.add(model); AV.root.updateMatrixWorld(true);
  const meshes = []; model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  // Partes do piloto/mãos do Flight Deck não devem ocupar a câmera em primeira pessoa.
  AV.pilotOccluders = id === 'atr72' ? meshes.filter((o) => /pilot|crew|(^|[_ .-])hands?([_ .-]|$)|(^|[_ .-])arms?([_ .-]|$)/i.test(o.name)).map((mesh) => ({ mesh, visible: mesh.visible })) : [];
  for (const o of meshes) {
    let see = false;
    for (const m of [].concat(o.material)) {
      if (m.transparent) { m.depthWrite = false; see = true; }
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) if (m[k]) m[k].anisotropy = MAX_ANISO;
    }
    o.castShadow = !see; o.receiveShadow = !see; if (see) o.renderOrder = 2;
  }
  const byPrefix = (p) => meshes.filter((m) => m.name.startsWith(p));
  const group = (name, list, center, parent) => {
    if (!list.length) return null;
    const grp = new THREE.Group(); grp.name = name;
    if (center) grp.position.copy(center); else { const b = new THREE.Box3(); list.forEach((m) => b.expandByObject(m)); b.getCenter(grp.position); }
    (parent || AV.root).add(grp); grp.updateMatrixWorld(true);
    list.forEach((m) => grp.attach(m));
    return grp;
  };
  const part = (name, grp) => { if (grp) { AV.parts[name] = grp; AV.base[name] = { q: grp.quaternion.clone(), p: grp.position.clone() }; } };
  g.hubs.forEach((h, i) => part(i ? 'propeller' + (i + 1) : 'propeller', group('prop' + (i + 1), byPrefix('prop' + (i + 1) + '_'), V(h))));
  for (const k of ['L', 'R', 'N']) part('wheel_' + k, group('wheel_' + k, byPrefix('wheel_' + k + '_'), V(g.wheels[k])));

  // trem retrátil: cada perna (roda + amortecedor/portas) sobe junto
  const rig = {};
  for (const k of ['L', 'R', 'N']) {
    const grp = new THREE.Group(); grp.name = 'gear_' + k; AV.root.add(grp); grp.updateMatrixWorld(true);
    // As portas do trem ficam presas à fuselagem. Agrupá-las com a perna
    // fazia as portas orbitarem junto com o amortecedor durante a retração.
    byPrefix('gear_' + k + '_').filter((m) => !/door/i.test(m.name)).forEach((m) => grp.attach(m));
    const wheel = AV.parts['wheel_' + k];
    if (wheel) grp.attach(wheel);
    // A compressão atua em coordenadas locais da perna, nunca nas coordenadas da fuselagem.
    rig[k] = { g: grp, anchor: V(g.wheels[k]), wheelBase: wheel ? wheel.position.clone() : null, h: Math.max(1, -g.wheels[k][1] / 1.1) };
  }
  AV.gearRig = rig;

  // superfícies móveis e porta: o eixo local (x, y ou z) do grupo é alinhado com a articulação
  AV.surfaces = [];
  const AXIS = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  for (const [name, h] of Object.entries(g.hinges || {})) {
    const list = byPrefix(name + '_');
    if (!list.length) continue;
    const grp = new THREE.Group(); grp.name = name; grp.position.copy(V(h.p));
    grp.quaternion.setFromUnitVectors(V(AXIS[h.local]), V(h.axis).normalize());
    AV.root.add(grp); grp.updateMatrixWorld(true);
    list.forEach((m) => grp.attach(m));
    part(name, grp); AV.surfaces.push(grp);
  }

  // O ATR72 possui peças próprias de manche, manetes, pedais e alavancas no GLB.
  if (window.DFS_ATR72_ANIM) DFS_ATR72_ANIM.bind(id, model, AV);

  // roda do nariz: a perna (sem as portas) vira junto com o comando de guinada
  if (g.noseSteer && AV.parts.wheel_N) {
    const box = new THREE.Box3(), c = V(g.wheels.N);
    const strut = byPrefix('gear_N_').filter((m) => { box.setFromObject(m); return Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) < 0.13; });
    const grp = group('nosegear', [...strut, AV.parts.wheel_N], c, rig.N.g);
    // A perna dianteira estende até a roda tocar o piso junto com as principais.
    if (grp) grp.position.y -= noseGearExtension;
    part('nosegear', grp);
    // Guarda o pivô local do conjunto dianteiro para aplicar a compressão
    // calculada pela física sem deslocar a roda em coordenadas da fuselagem.
    rig.N.nosegearBase = grp.position.clone();
    // A roda foi reparentada para o pivô esterçável; sua orientação-base agora
    // precisa estar no espaço LOCAL desse pivô, não no espaço da fuselagem.
    // Sem isso, a rotação de rolamento reaplica um quaternion do pai antigo e
    // faz a roda do nariz escapar visualmente do eixo durante o táxi.
    AV.base.wheel_N.q.copy(AV.parts.wheel_N.quaternion);
  }

  const tx = g.tip[0] * 0.97;
  const gearNPoint = PV(g.wheels.N);
  gearNPoint.y -= noseGearExtension;
  AV.pts = {
    gearL: PV(g.wheels.L), gearR: PV(g.wheels.R), gearN: gearNPoint, eye: PV(g.eye),
    bellyF: PV(g.bellyF), bellyR: PV(g.bellyR), tail: PV(g.tail), fin: PV(g.fin), nose: PV(g.nose),
    wingL: new THREE.Vector3(-tx, g.tip[1], g.tip[2] + cgOffsetZ), wingR: new THREE.Vector3(tx, g.tip[1], g.tip[2] + cgOffsetZ),
    hub: g.hubs.length ? PV(g.hubs[0]) : PV(g.nose), hubs: g.hubs.map(PV),
  };
  AV.radius = { L: g.wheels.L[3], R: g.wheels.R[3], N: g.wheels.N[3], BF: 0.02, BR: 0.02 };
  AV.propR = g.propR || 0.1;
  // sem interior modelado: na câmera de cabine o corpo é ocultado para não tapar a visão
  AV.body = model; AV.noCockpit = !g.cockpit; AV.chaseK = Math.max(1, data.span / 12);
  buildAircraftLights(new THREE.Vector3(0, -0.4, g.nose[2] * 0.5));
  if (!g.hubs.length) { AV.root.remove(AV.disc); AV.disc = null; }
  else if (g.hubs.length > 1) { AV.disc2 = AV.disc.clone(); AV.disc2.material = AV.disc.material.clone(); AV.disc2.position.copy(V(g.hubs[1])).add(new THREE.Vector3(0, 0, -0.1)); AV.root.add(AV.disc2); }
  // pintura: só a textura externa de cada modelo (o painel e os bancos usam outras)
  const skin = meshes.filter((o) => [].concat(o.material).some((m) => {
    if (/^DefaultWhite(_texture\.png)?$/.test(m.name)) return true;
    const img = m.map && m.map.image;
    return /^ac3dmat1$/.test(m.name) && !!img && img.width / img.height <= 2.5;   // ATR 72
  }));
  const gear = new Set(); for (const k of ['L', 'R', 'N']) rig[k].g.traverse((o) => gear.add(o));
  const door = AV.parts.door, dc = data.door, q0 = door && door.quaternion.clone();   // pinta com a porta FECHADA, senão ela ganha a cor da barriga
  if (door && dc) door.rotateZ(dc.closed);
  LIV.prepare(skin.filter((o) => !gear.has(o)), id);
  if (door) { door.quaternion.copy(q0); AV.root.updateMatrixWorld(true); }
}

/* Animação do trem: sobe e entra (principais para dentro, nariz para trás) e some quando recolhido. pos: 1 = baixo, 0 = cima. */
const _gq = new THREE.Quaternion(), _gX = new THREE.Vector3(1, 0, 0), _gZ = new THREE.Vector3(0, 0, 1), _gA = new THREE.Vector3();
function updateGearRig(pos) {
  const rig = AV.gearRig; if (!rig) return;
  const k = pos * pos * (3 - 2 * pos), r = 1 - k;   // r = 0 estendido, 1 recolhido
  for (const id of ['L', 'R', 'N']) {
    const e = rig[id]; if (!e) continue;
    e.g.visible = pos > 0.04;
    if (r < 1e-4) { e.g.position.set(0, 0, 0); e.g.quaternion.identity(); continue; }
    const a = e.anchor, h = e.h || 1; let dx = 0, dy, dz = 0;
    if (id === 'N') { _gq.setFromAxisAngle(_gX, -1.48 * r); dy = 0.80 * h * r; dz = 0.35 * h * r; }
    else { const inward = -Math.sign(a.x) || 1; _gq.setFromAxisAngle(_gZ, inward * 1.3 * r); dx = inward * 0.4 * r; dy = 0.9 * h * r; }
    e.g.quaternion.copy(_gq);
    _gA.copy(a).applyQuaternion(_gq);
    e.g.position.set(a.x - _gA.x + dx, a.y - _gA.y + dy, a.z - _gA.z + dz);
  }
}
