/* Sons gravados do ATR 72-500 (assets/audio/atr-*.ogg). Só tocam com o ATR selecionado;
   se os arquivos não carregarem, o som sintetizado continua.
   Pacote fornecido pelo dono do projeto: autor e licença a confirmar (ver assets/CREDITS.md). */
(function () {
  const NAMES = ['startup', 'startup-loop', 'shutdown', 'engine-inside', 'props', 'roll', 'wind', 'flaps', 'gears', 'touch', 'stall',
    'ap-off', 'caution', 'cabinalert', 'whooler', 'v1', 'vr', 'v2', '500', 'bank-angle'];
  const LOOPED = ['startup-loop', 'engine-inside', 'props', 'roll', 'wind', 'stall', 'flaps', 'whooler'];
  const V1 = 107, VR = 110, V2 = 115;   // kt: valores aproximados para peso médio
  const buf = {}, loops = {}, shots = {};
  let loading = false, bus = null, last = null, startAt = 0, called = {}, trimT = 0, ft500 = false, bankArm = true;

  const isAtr = () => window.DFS_CURRENT_AIRCRAFT === 'atr72';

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
  function load(ctx) {
    if (loading) return; loading = true;
    NAMES.forEach((n) => fetch('assets/audio/atr-' + n + '.ogg')
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then((a) => new Promise((ok, fail) => ctx.decodeAudioData(a, ok, fail)))
      .then((b) => {
        // flaps: só o trecho do motor elétrico, sem o estalo de início e fim
        if (LOOPED.includes(n)) b = n === 'flaps' ? seamless(ctx, b, 0.4, 3.8) : seamless(ctx, b, 0, b.duration);
        buf[n] = b;
      })
      .catch((e) => console.warn('[audio] atr-' + n + ' indisponível:', e)));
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
    if (!isAtr()) { if (last) silence(); return; }
    load(this.ctx);
    if (!bus) { bus = this.ctx.createGain(); bus.connect(this.master); }
    const t = this.ctx.currentTime, live = active && !P.crashed;
    bus.gain.setTargetAtTime(live ? 1 : 0, t, 0.05);   // pausa e acidente calam os sons do ATR
    if (!live) return;

    const on = P.engine === 'on', starting = P.engine === 'starting';
    const e = P.engineData || {}, power = clamp(e.power || 0, 0, 1), np = P.rpm || 0;
    const kias = P.ias * KT, tas = P.tas, gs = P.vel.length();
    const gnd = P.onGround;
    const agl = (P.pos.y - surfaceAt(P.pos.x, P.pos.z) - (AC.gearH || 0)) * 3.28084;
    const apOn = typeof AP !== 'undefined' && !!AP.on;
    const now = { eng: P.engine, gear: P.gearSel, flap: P.flapDeg, gnd, ap: apOn, trim: P.trim, t, agl, vne: !!P.vne };
    const prev = last || now, dt = Math.max(t - prev.t, 1e-3);

    // --- motores e hélices ---
    if (now.eng !== prev.eng) {
      if (starting) { stop('shutdown', 0.3); startAt = t; play('startup', 0.9); }
      if (now.eng === 'off') {
        stop('startup', 0.3); startAt = 0;
        if (prev.eng === 'on') play('shutdown', inside ? 0.7 : 1);
      }
    }
    // a gravação da partida dura ~16 s: os loops entram aos poucos no fim dela
    const spin = on ? (startAt ? clamp((t - startAt - 8) / 8, 0, 1) : 1) : 0;
    const k = inside ? 0.35 : 1, rate = 0.75 + 0.25 * clamp(np / 1200, 0, 1.1) + 0.08 * power;
    loop('props', spin * (0.18 + 0.42 * power) * k, rate);
    loop('startup-loop', spin * 0.55 * (1 - 0.6 * power) * (inside ? 0.25 : 1), 0.95 + 0.15 * power);
    loop('engine-inside', inside ? spin * (0.55 + 0.5 * power) : 0, 0.92 + 0.12 * power);
    if (buf.props && buf['engine-inside']) { mute(this.eg); mute(this._idleGain); }

    // --- aerodinâmica e solo ---
    loop('wind', Math.min(0.8, tas * tas * 0.00006) * (inside ? 0.5 : 1), 0.85 + Math.min(0.4, tas / 350));
    if (buf.wind) mute(this.wg);
    loop('roll', gnd ? Math.min(0.7, gs * 0.02) : 0, 0.7 + Math.min(0.6, gs / 90));
    if (buf.roll) mute(this.rg);
    loop('stall', !gnd && P.stallSig > 0.15 ? 0.7 : 0);
    if (buf.stall) mute(this.sg);
    if (gnd && !prev.gnd && gs > 15) play('touch', 0.9);

    // --- sistemas ---
    if (now.gear !== prev.gear) play('gears', inside ? 0.7 : 0.9);
    loop('flaps', Math.abs(now.flap - prev.flap) > 0.001 ? 0.9 : 0);
    if (prev.ap && !now.ap) play('ap-off', 0.55);
    if ((now.vne && !prev.vne) || (!gnd && prev.eng === 'on' && now.eng === 'off')) play('caution', 0.8);
    // "whooler": compensador de profundor em movimento por mais de 1 s
    trimT = !gnd && Math.abs(now.trim - prev.trim) / dt > 0.02 ? trimT + dt : 0;
    loop('whooler', trimT > 1 && inside ? 0.6 : 0);

    // --- chamadas ---
    if (gnd && kias < 60) called = {};
    if (gnd && on && P.thr > 0.7) {
      if (kias >= V1 && !called.v1) { called.v1 = true; play('v1', 1); }
      if (kias >= VR && !called.vr) { called.vr = true; play('vr', 1); }
    }
    if (!gnd && called.vr && kias >= V2 && !called.v2 && now.agl > 10) { called.v2 = true; play('v2', 1); }
    if (now.agl > 700) ft500 = true;
    if (ft500 && !gnd && prev.agl > 500 && now.agl <= 500) { ft500 = false; play('500', 1); }
    const bank = Math.abs(bankAngle()) / DEG;
    if (bank < 30) bankArm = true;
    if (!gnd && bank > 40 && bankArm) { bankArm = false; play('bank-angle', 1); }
    last = now;
  };
  const starter = Sound.starter;
  Sound.starter = function () { if (!(isAtr() && buf.startup)) starter.apply(this, arguments); };
  window.addEventListener('dfs-sys', (ev) => {
    const d = ev.detail || {};
    if (isAtr() && Sound.ctx && (d.key === 'belt' || d.key === 'smoke')) play('cabinalert', 0.8);
  });
})();
