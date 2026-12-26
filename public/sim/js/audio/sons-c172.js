/* Sons gravados do C172 (assets/audio/c172-*.ogg). Sem os arquivos, o som sintetizado continua.
   Origem provável: c172p do FlightGear (GPL-2.0) — confirmar e manter os créditos. */
(function () {
  const names = ['engine-idle', 'engine', 'engine-crank', 'engine-start', 'engine-cut', 'keys', 'flaps-motor', 'flaps-click', 'stall2', 'tires-rolling-asphalt', 'tires-screech-asphalt', 'gyro', 'click'];
  const buf = {}, loops = {};
  let loading = false, last = null;
  const c172 = () => !!(window.DFS_ENGINE_CTL && DFS_ENGINE_CTL.available());
  function load(ctx) {
    if (loading) return; loading = true;
    names.forEach((n) => fetch('assets/audio/c172-' + n + '.ogg').then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => { buf[n] = b; }).catch(() => {}));
  }
  function play(n, vol, secs) {
    if (!buf[n] || !Sound.ctx) return;
    const s = Sound.ctx.createBufferSource(), g = Sound.ctx.createGain();
    s.buffer = buf[n]; g.gain.value = vol; s.connect(g); g.connect(Sound.master); s.start(0, 0, secs);
  }
  function loop(n, vol, rate) {
    let l = loops[n];
    if (!l) {
      if (!buf[n] || vol <= 0) return;
      const s = Sound.ctx.createBufferSource(), g = Sound.ctx.createGain();
      s.buffer = buf[n]; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(Sound.master); s.start();
      l = loops[n] = { s, g };
    }
    l.g.gain.setTargetAtTime(vol, Sound.ctx.currentTime, 0.08);
    if (rate) l.s.playbackRate.setTargetAtTime(rate, Sound.ctx.currentTime, 0.1);
  }
  const mute = (node) => { if (node) { const t = Sound.ctx.currentTime; node.gain.cancelScheduledValues(t); node.gain.setTargetAtTime(0, t, 0.03); } };

  const update = Sound.update;
  Sound.update = function (active, inside) {
    update.call(this, active, inside);
    if (!this.ctx) return;
    load(this.ctx);
    const on = c172(), live = on && active && !P.crashed, k = inside ? 0.8 : 1, rpm = P.rpm;
    const eng = live && P.engine === 'on', high = Math.min(1, Math.max(0, (rpm - 900) / 1300));
    if (on && buf['engine-idle'] && buf.engine) { mute(this.eg); mute(this._idleGain); }
    loop('engine-idle', eng ? 0.6 * (1 - high) * k : 0, 0.9 + Math.max(0, rpm - 700) / 2500);
    loop('engine', eng ? (0.15 + 0.65 * high) * k : 0, 0.7 + rpm / 6000);
    loop('engine-crank', live && P.engine === 'starting' ? 0.7 : 0);
    const roll = live && P.onGround ? Math.min(0.5, P.vel.length() * 0.025) : 0;
    loop('tires-rolling-asphalt', roll); if (buf['tires-rolling-asphalt'] && on) mute(this.rg);
    loop('stall2', live && !P.onGround && P.stallSig > 0.15 ? 0.6 : 0); if (buf.stall2 && on) mute(this.sg);
    const now = { eng: P.engine, sel: P.flapSel, deg: P.flapDeg, gnd: P.onGround, bat: !!(window.DFS_SYS && DFS_SYS.state && DFS_SYS.state.bat) };
    loop('flaps-motor', live && last && Math.abs(now.deg - last.deg) > 0.001 ? 0.45 : 0);
    if (live && last) {
      if (now.eng !== last.eng) {
        if (now.eng === 'starting') play('keys', 0.8);
        if (now.eng === 'on' && last.eng === 'starting') play('engine-start', 0.8);
        if (now.eng === 'off' && last.eng === 'on') play('engine-cut', 0.7);
      }
      if (now.sel !== last.sel) play('flaps-click', 0.7);
      if (now.gnd && !last.gnd && P.vel.length() > 15) play('tires-screech-asphalt', 0.6, 1.2);
      if (now.bat && !last.bat) play('gyro', 0.4);
    }
    last = now;
  };
  const starter = Sound.starter;
  Sound.starter = function () { if (!(c172() && buf['engine-crank'])) starter.apply(this, arguments); };
  document.addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('button') && c172()) play('click', 0.35); }, true);
})();
