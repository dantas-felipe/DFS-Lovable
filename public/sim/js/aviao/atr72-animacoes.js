'use strict';
/* ========================================================================
   ATR72 — animações dos comandos do cockpit e da porta do bagageiro.
   Reutiliza exclusivamente peças existentes no GLB; não cria geometria.
   Os nós do modelo original são reposicionados preservando a matriz mundial.
   ======================================================================== */
(function () {
  const AXIS_X = new THREE.Vector3(1, 0, 0);
  const AXIS_Z = new THREE.Vector3(0, 0, 1);
  const TMP_Q = new THREE.Quaternion();
  const TMP_V = new THREE.Vector3();
  let bound = false;
  let activeAV = null;
  let cargoDoorPos = 0;
  let yokeRollParts = [];

  function save(name, object, AV) {
    if (!object) return;
    AV.parts[name] = object;
    AV.base[name] = { q: object.quaternion.clone(), p: object.position.clone() };
  }

  function lift(model, AV, name) {
    const object = model.getObjectByName(name);
    if (!object) return null;
    AV.root.updateMatrixWorld(true);
    AV.root.attach(object);
    AV.root.updateMatrixWorld(true);
    return object;
  }

  function makePivot(AV, name, mesh, point) {
    if (!mesh) return null;
    const pivot = new THREE.Group();
    pivot.name = 'atr72_' + name + '_pivot';
    pivot.position.copy(point);
    AV.root.add(pivot);
    AV.root.updateMatrixWorld(true);
    pivot.attach(mesh);
    AV.root.updateMatrixWorld(true);
    save(name, pivot, AV);
    return pivot;
  }

  function pivotAtBottom(AV, name, mesh) {
    if (!mesh) return null;
    const bounds = new THREE.Box3().setFromObject(mesh);
    const point = bounds.getCenter(new THREE.Vector3());
    point.y = bounds.min.y;
    return makePivot(AV, name, mesh, point);
  }

  function bind(id, model, AV) {
    if (id !== 'atr72') return;
    bound = false;
    activeAV = AV;
    cargoDoorPos = 0;
    yokeRollParts = [];

    // Manche: o grupo de rolagem e a haste de arfagem já existem no GLB.
    const pitchMesh = lift(model, AV, 'yokepitch_node');
    const rollL = lift(model, AV, 'yokeroll0');
    const rollR = lift(model, AV, 'yokeroll1');
    if (pitchMesh) {
      const bounds = new THREE.Box3().setFromObject(pitchMesh);
      const pivotPoint = bounds.getCenter(new THREE.Vector3());
      pivotPoint.y = bounds.min.y;
      const pitchPivot = new THREE.Group();
      pitchPivot.name = 'atr72_yoke_pitch_pivot';
      pitchPivot.position.copy(pivotPoint);
      AV.root.add(pitchPivot);
      AV.root.updateMatrixWorld(true);
      pitchPivot.attach(pitchMesh);
      if (rollL) pitchPivot.attach(rollL);
      if (rollR) pitchPivot.attach(rollR);
      AV.root.updateMatrixWorld(true);
      save('yokePitch', pitchPivot, AV);
      for (const object of [rollL, rollR]) {
        if (object) yokeRollParts.push({ object, base: { q: object.quaternion.clone(), p: object.position.clone() } });
      }
    }

    // Duas manetes de potência, pedais do posto do piloto e alavancas existentes.
    save('throttle_L', lift(model, AV, 'throttleL'), AV);
    save('throttle_R', lift(model, AV, 'throttleR'), AV);
    save('pedal_L', lift(model, AV, 'pedal0_node'), AV);
    save('pedal_R', lift(model, AV, 'pedal1_node'), AV);
    pivotAtBottom(AV, 'flapsLever', lift(model, AV, 'flapsLever'));
    pivotAtBottom(AV, 'gearLever', lift(model, AV, 'gearlever'));

    // A porta de carga é uma peça separada no GLB. A dobradiça fica na borda
    // superior externa; o eixo longitudinal acompanha a fuselagem.
    const cargoMesh = lift(model, AV, 'cargodr');
    if (cargoMesh) {
      const bounds = new THREE.Box3().setFromObject(cargoMesh);
      const hinge = new THREE.Vector3(bounds.min.x, bounds.max.y, (bounds.min.z + bounds.max.z) * 0.5);
      makePivot(AV, 'cargoDoor', cargoMesh, hinge);
    }

    AV.cargoDoorPos = 0;
    bound = true;
  }

  function rotate(AV, name, axis, angle) {
    const object = AV.parts[name], base = AV.base[name];
    if (!object || !base) return;
    object.quaternion.copy(base.q).multiply(TMP_Q.setFromAxisAngle(axis, angle));
  }

  function update(dt) {
    if (!bound || activeAV !== AV || window.DFS_CURRENT_AIRCRAFT !== 'atr72' || !AV.root) return;
    const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const input = P.inp || { pitch: 0, roll: 0, yaw: 0 };
    const pitch = Math.max(-1, Math.min(1, input.pitch || 0));
    const yaw = Math.max(-1, Math.min(1, input.yaw || 0));
    const roll = Math.max(-1, Math.min(1, input.roll || 0));

    // A haste inteira acompanha arfagem; os dois grupos superiores acompanham rolagem.
    rotate(AV, 'yokePitch', AXIS_X, pitch * 0.34);
    for (const part of yokeRollParts) {
      part.object.quaternion.copy(part.base.q).multiply(TMP_Q.setFromAxisAngle(AXIS_X, -roll * 0.6));
    }

    // Manetes deslizam juntas com a potência selecionada.
    for (const name of ['throttle_L', 'throttle_R']) {
      const object = AV.parts[name], base = AV.base[name];
      if (!object || !base) continue;
      object.position.copy(base.p).add(TMP_V.set(0, 0.010, 0.058).multiplyScalar(1 - P.thr));
    }

    // Pedais do piloto se deslocam em sentidos opostos ao comando do leme.
    for (const [name, sign] of [['pedal_L', -1], ['pedal_R', 1]]) {
      const object = AV.parts[name], base = AV.base[name];
      if (object && base) object.position.copy(base.p).add(TMP_V.set(0, 0, sign * yaw * 0.035));
    }

    // Alavancas físicas acompanham a posição real, não apenas a posição comandada.
    rotate(AV, 'flapsLever', AXIS_X, Math.max(0, Math.min(1, P.flapDeg / 30)) * 0.42);
    rotate(AV, 'gearLever', AXIS_X, (1 - Math.max(0, Math.min(1, P.gearPos === undefined ? 1 : P.gearPos))) * 0.42);

    const doorTarget = window.DFS_CARGO_DOOR && window.DFS_CARGO_DOOR.open() ? 1 : 0;
    cargoDoorPos += Math.max(-step / 1.35, Math.min(step / 1.35, doorTarget - cargoDoorPos));
    AV.cargoDoorPos = cargoDoorPos;
    const eased = cargoDoorPos * cargoDoorPos * (3 - 2 * cargoDoorPos);
    rotate(AV, 'cargoDoor', AXIS_Z, -1.12 * eased);
  }

  function reset() {
    cargoDoorPos = 0;
    if (typeof AV !== 'undefined') AV.cargoDoorPos = 0;
    if (typeof P !== 'undefined') P.cargoDoorSel = 0;
  }

  window.DFS_ATR72_ANIM = { bind, update, reset };
})();
