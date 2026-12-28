/* Sons gravados por aeronave (assets/audio/<avião>-*.ogg). Só tocam com o avião selecionado;
   o que o pacote não traz, ou não carrega, continua no som sintetizado.
   Pacotes fornecidos pelo dono do projeto: autor e licença a confirmar (ver assets/CREDITS.md). */
(function () {
  // loop: arquivos repetidos; trim: trecho usado no loop (s), sem os estalos de início e fim
  // jatos Embraer: mesmo pacote; V1/VR/V2 aproximadas
  const jet = (v1, vr, v2) => ({ prefix: 'emb', jet: true,
    names: ['starter', 'shutdown', 'jet', 'jet-inside', 'whine', 'flaps', 'gears', 'ap-off', 'caution', 'cabinalert', 'v1', 'vr', 'v2', '80kt'],
    loop: ['jet', 'jet-inside', 'whine', 'flaps'], trim: {}, spinAt: 8, spinDur: 8, v: { v1, vr, v2 } });
  const SETS = {
    phenom100: jet(95, 100, 110),
    erj145: jet(125, 130, 140),
    atr72: {
      prefix: 'atr',
      names: ['startup', 'startup-loop', 'shutdown', 'engine-inside', 'props', 'roll', 'wind', 'flaps', 'gears', 'touch', 'stall',
        'ap-off', 'caution', 'cabinalert', 'whooler', 'v1', 'vr', 'v2', '500', 'bank-angle'],
      loop: ['startup-loop', 'engine-inside', 'props', 'roll', 'wind', 'stall', 'flaps', 'whooler'],
      trim: { flaps: [0.4, 3.8] },
      spinAt: 8, spinDur: 8,                  // a gravação da partida dura ~16 s: os loops entram no fim dela
      v: { v1: 107, vr: 110, v2: 115 }        // kt: valores aproximados para peso médio
    },
    kingair: {
      prefix: 'kingair',
      names: ['starter', 'running', 'propeller', 'shutdown', 'gear', 'flaps', 'wind', 'rain', 'door-open', 'door-close'],
      loop: ['running', 'propeller', 'gear', 'flaps', 'wind', 'rain'],
      trim: { flaps: [0.2, 2.3], gear: [0.7, 4.2] },
      spinAt: 11, spinDur: 8                  // partida de ~21 s
    }
  };
  const all = {};                             // buffers e estado de carga por avião
  let cur = null, set = null, buf = {};
  const loops = {}, shots = {};
  let bus = null, last = null, startAt = 0, called = {}, trimT = 0, ft500 = false, bankArm = true;

  const wanted = () => SETS[window.DFS_CURRENT_AIRCRAFT] ? window.DFS_CURRENT_AIRCRAFT : null;

  // emenda o fim no começo (crossfade de potência constante) para o loop não estalar
  function seamless(ctx, b, from, to) {
    const sr = b.sampleRate, a = Math.floor(from * sr), z = Math.min(b.length, Math.floor(to * sr));
    const xf = Math.floor(Math.min(0.25, (z - a) / sr / 4) * sr), L = z - a - xf;
    const out = ctx.createBuffer(b.numberOfChannels, L, sr);
    for (let ch = 0; ch < b.numberOfChannels; ch++) {
      const s = b.getChannelData(ch), d = out.getChannelData(ch);
      for (let i = 0; i < L; i++) {
        if (i < xf) { const k = i / xf * Math.PI / 2; d[i] = s[a + i] * Math.sin(k) + s[a + L + i] * Math.cos(k); }
        else d[i] = s[a + i];
      }
    }
    return out;
  }
  function select(ctx, id) {
    cur = id; set = SETS[id];
    if (all[id]) { buf = all[id]; return; }
    const into = (buf = all[id] = {}), cfg = set;
    cfg.names.forEach((n) => fetch('assets/audio/' + cfg.prefix + '-' + n + '.ogg')
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then((a) => new Promise((ok, fail) => ctx.decodeAudioData(a, ok, fail)))
      .then((b) => {
        const t = cfg.trim[n] || [0, b.duration];
        into[n] = cfg.loop.includes(n) ? seamless(ctx, b, t[0], t[1]) : b;
      })
      .catch((e) => console.warn('[audio] ' + cfg.prefix + '-' + n + ' indisponível:', e)));
  }
  function play(n, vol) {
    if (!buf[n] || !bus) return;
    stop(n, 0.02);
    const s = Sound.ctx.createBufferSource(), g = Sound.ctx.createGain();
    s.buffer = buf[n]; g.gain.value = vol; s.connect(g); g.connect(bus); s.start();
    const h = (shots[n] = { s, g });
    s.onended = () => { if (shots[n] === h) delete shots[n]; };
  }
  function stop(n, fade) {
    const h = shots[n]; if (!h) return;
    const t = Sound.ctx.currentTime;
    h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + fade);
    try { h.s.stop(t + fade + 0.02); } catch (e) { /* já parou */ }
    delete shots[n];
  }
  function loop(n, vol, rate) {
    let l = loops[n];
    if (!l) {
      if (!buf[n] || vol <= 0) return;
      const s = Sound.ctx.createBufferSource(), g = Sound.ctx.createGain();
      s.buffer = buf[n]; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(bus); s.start();
      l = loops[n] = { s, g };
    }
    l.g.gain.setTargetAtTime(vol, Sound.ctx.currentTime, 0.12);
    if (rate) l.s.playbackRate.setTargetAtTime(rate, Sound.ctx.currentTime, 0.15);
  }
  function silence() {
    if (!bus) return;
    Object.keys(loops).forEach((n) => { try { loops[n].s.stop(); } catch (e) { /* já parou */ } delete loops[n]; });
    Object.keys(shots).forEach((n) => stop(n, 0.05));
    last = null; startAt = 0;
  }
  const mute = (node) => { if (node) { const t = Sound.ctx.currentTime; node.gain.cancelScheduledValues(t); node.gain.setTargetAtTime(0, t, 0.03); } };

  const update = Sound.update;
  Sound.update = function (active, inside) {
    update.call(this, active, inside);
    if (!this.ctx) return;
    const id = wanted();
    if (id !== cur && cur) { silence(); cur = set = null; }
    if (!id) return;
    if (!cur) select(this.ctx, id);
    if (!bus) { bus = this.ctx.createGain(); bus.connect(this.master); }
    const t = this.ctx.currentTime, live = active && !P.crashed, atr = id === 'atr72';
    bus.gain.setTargetAtTime(live ? 1 : 0, t, 0.05);   // pausa e acidente calam os sons gravados
    if (!live) return;

    const on = P.engine === 'on', starting = P.engine === 'starting';
    const e = P.engineData || {}, power = clamp(e.power || 0, 0, 1), np = P.rpm || 0;
    const kias = P.ias * KT, tas = P.tas, gs = P.vel.length();
    const gnd = P.onGround;
    const agl = (P.pos.y - surfaceAt(P.pos.x, P.pos.z) - (AC.gearH || 0)) * 3.28084;
    const apOn = typeof AP !== 'undefined' && !!AP.on;
    const door = !!(window.DFS_GS && DFS_GS.busy());
    const now = { ns: P.eng ? P.eng.filter((x) => x.st === 'starting').length : 0, nr: P.eng ? P.eng.filter((x) => x.st === 'on').length : 0, eng: P.engine, gear: P.gearSel, gearPos: P.gearPos, flap: P.flapDeg, gnd, ap: apOn, trim: P.trim, t, agl, vne: !!P.vne, door };
    const prev = last || now, dt = Math.max(t - prev.t, 1e-3);

    // --- motores e hélices ---
    const startName = atr ? 'startup' : 'starter';
    if (now.eng !== prev.eng) {
      if (starting) { stop('shutdown', 0.3); startAt = t; play(startName, 0.9); }
      if (now.eng === 'off') {
        stop(startName, 0.3); startAt = 0;
        if (prev.eng === 'on') play('shutdown', inside ? 0.7 : 1);
      }
    }
    else if (now.ns > (prev.ns || 0)) play(startName, 0.9);                       // segundo motor dando partida
    else if (now.nr < (prev.nr || 0)) play('shutdown', inside ? 0.7 : 1);         // um motor cortado, o outro segue
    const spin = on ? (startAt ? clamp((t - startAt - set.spinAt) / set.spinDur, 0, 1) : 1) : 0;
    if (atr) {
      const k = inside ? 0.35 : 1, rate = 0.75 + 0.25 * clamp(np / 1200, 0, 1.1) + 0.08 * power;
      loop('props', spin * (0.18 + 0.42 * power) * k, rate);
      loop('startup-loop', spin * 0.55 * (1 - 0.6 * power) * (inside ? 0.25 : 1), 0.95 + 0.15 * power);
      loop('engine-inside', inside ? spin * (0.55 + 0.5 * power) : 0, 0.92 + 0.12 * power);
      if (buf.props && buf['engine-inside']) { mute(this.eg); mute(this._idleGain); }
    } else if (set.jet) {
      const n1 = clamp(Math.max(power, P.thr || 0), 0, 1);
      loop('jet-inside', inside ? spin * (0.3 + 0.45 * n1) : 0, 0.75 + 0.35 * n1);
      loop('jet', inside ? 0 : spin * (0.15 + 0.7 * n1), 0.75 + 0.4 * n1);
      loop('whine', spin * (0.3 - 0.2 * n1) * (inside ? 0.35 : 1), 0.8 + 0.45 * n1);
      if (buf.jet && buf['jet-inside']) { mute(this.eg); mute(this._idleGain); }
    } else {
      // King Air: turbina (running) sempre; hélice só na câmera externa
      const rpm = clamp(np / 1700, 0, 1.1);
      loop('running', spin * (0.25 + 0.35 * power) * (inside ? 0.6 : 1), 0.7 + 0.25 * rpm + 0.2 * power);
      loop('propeller', inside ? 0 : spin * (0.15 + 0.4 * power), 0.7 + 0.4 * rpm);
      if (buf.running) { mute(this.eg); mute(this._idleGain); }
    }

    // --- aerodinâmica, tempo e solo ---
    loop('wind', Math.min(0.8, tas * tas * 0.00006) * (inside ? 0.5 : 1), 0.85 + Math.min(0.4, tas / 350));
    if (buf.wind) mute(this.wg);
    loop('rain', Math.min(0.7, wx.rain * 0.7) * (inside ? 1 : 0.5));
    if (buf.rain) mute(this.pg);
    loop('roll', gnd ? Math.min(0.7, gs * 0.02) : 0, 0.7 + Math.min(0.6, gs / 90));
    if (buf.roll) mute(this.rg);
    loop('stall', !gnd && P.stallSig > 0.15 ? 0.7 : 0);
    if (buf.stall) mute(this.sg);
    if (gnd && !prev.gnd && gs > 15) play('touch', 0.9);

    // --- sistemas ---
    if (now.gear !== prev.gear) play('gears', inside ? 0.7 : 0.9);              // ATR: gravação inteira
    loop('gear', Math.abs(now.gearPos - prev.gearPos) > 0.0001 ? (inside ? 0.6 : 0.8) : 0);   // King Air: enquanto o trem anda
    loop('flaps', Math.abs(now.flap - prev.flap) > 0.001 ? 0.9 : 0);
    if (now.door !== prev.door) play(now.door ? 'door-open' : 'door-close', 0.8);
    if (prev.ap && !now.ap) play('ap-off', 0.55);
    if ((now.vne && !prev.vne) || (!gnd && prev.eng === 'on' && now.eng === 'off')) play('caution', 0.8);
    // "whooler": compensador de profundor em movimento por mais de 1 s
    trimT = !gnd && Math.abs(now.trim - prev.trim) / dt > 0.02 ? trimT + dt : 0;
    loop('whooler', trimT > 1 && inside ? 0.6 : 0);

    // --- chamadas (só onde há gravação) ---
    if (set.v) {
      const { v1, vr, v2 } = set.v;
      if (gnd && kias < 60) called = {};
      if (gnd && on && P.thr > 0.7) {
        if (kias >= v1 && !called.v1) { called.v1 = true; play('v1', 1); }
        if (kias >= vr && !called.vr) { called.vr = true; play('vr', 1); }
      }
      if (gnd && on && P.thr > 0.7 && kias >= 80 && !called.k80) { called.k80 = true; play('80kt', 1); }
      if (!gnd && called.vr && kias >= v2 && !called.v2 && now.agl > 10) { called.v2 = true; play('v2', 1); }
    }
    if (now.agl > 700) ft500 = true;
    if (ft500 && !gnd && prev.agl > 500 && now.agl <= 500) { ft500 = false; play('500', 1); }
    const bank = Math.abs(bankAngle()) / DEG;
    if (bank < 30) bankArm = true;
    if (!gnd && bank > 40 && bankArm) { bankArm = false; play('bank-angle', 1); }
    last = now;
  };
  const starter = Sound.starter;
  Sound.starter = function () {
    const id = wanted(), b = id && all[id];
    if (!(b && (b.startup || b.starter))) starter.apply(this, arguments);
  };
  window.addEventListener('dfs-sys', (ev) => {
    const d = ev.detail || {};
    if (wanted() && Sound.ctx && (d.key === 'belt' || d.key === 'smoke')) play('cabinalert', 0.8);
  });
})();
