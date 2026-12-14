'use strict';
/* CLIMA PONTA A PONTA: weather.js com fetch simulado; a requisição de altitude é separada e, se falhar, o clima de superfície segue. */
const { checker, vm, fs, ROOT } = require('./util.cjs'), T = checker('clima-e2e');
async function run(aloftBehavior) {
  let tickFn, got = null, urls = [];
  const nowS = Math.floor(Date.now() / 1000), t0 = Math.floor(nowS / 3600) * 3600;
  const hourly = { time: [t0 - 3600, t0, t0 + 3600], wind_speed_80m: [10, 10, 10], wind_direction_80m: [100, 100, 100], wind_speed_180m: [12, 12, 12], wind_direction_180m: [105, 105, 105] };
  for (const l of [1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250]) { hourly[`wind_speed_${l}hPa`] = [20, 20, 20]; hourly[`wind_direction_${l}hPa`] = [130, 130, 130]; hourly[`geopotential_height_${l}hPa`] = [l * 0 + 1000 + (1000 - l) * 10, 1000 + (1000 - l) * 10, 1000 + (1000 - l) * 10]; }
  const ctx = { console, Math, Number, Object, Date, Promise, AbortController, setTimeout, clearTimeout, location: { search: '' },
    setInterval: (f) => { tickFn = f; return 0; },
    fetch: async (url) => { urls.push(url);
      if (url.includes('current=')) return { ok: true, json: async () => ({ elevation: 550, current: { time: '2026-12-11T10:00', cloud_cover: 20, wind_speed_10m: 8, wind_direction_10m: 90, wind_gusts_10m: 14, temperature_2m: 25, dew_point_2m: 18, pressure_msl: 1012, weather_code: 1 } }) };
      if (aloftBehavior === 'fail') throw new Error('rede'); if (aloftBehavior === '400') return { ok: false, status: 400 };
      return { ok: true, json: async () => ({ hourly }) }; } };
  ctx.window = ctx; vm.createContext(ctx);
  ctx.DFS_P = { pos: { x: 0, z: 0 } }; ctx.DFST = { latlon: () => [-8.28, -36.01] }; ctx.DFS_WX_SET = (d) => { got = d; };
  vm.runInContext(fs.readFileSync(ROOT + 'assets/weather.js', 'utf8'), ctx);
  tickFn(); await new Promise((r) => setTimeout(r, 60));
  return { got, urls };
}
(async () => {
  let { got, urls } = await run('ok');
  T.ok(urls.length === 2, 'duas requisições: superfície e altitude (' + urls.length + ')');
  T.ok(got && got.aloft && got.aloft.nodes.length === 15 && got.windDir === 90 && got.windKt === 8 && got.elev === 550, 'dados de superfície + 15 nós de altitude (2 AGL + 13 níveis de pressão) + altitude do ponto');
  const u = urls.find((x) => x.includes('hourly='));
  T.ok(/wind_speed_850hPa/.test(u) && /geopotential_height_250hPa/.test(u) && /timeformat=unixtime/.test(u) && /wind_speed_unit=kn/.test(u) && /past_hours=1&forecast_hours=2/.test(u), 'URL da altitude pede os níveis, a altura geopotencial, nós e horário unix');
  for (const mode of ['fail', '400']) { ({ got } = await run(mode)); T.ok(got && got.aloft === null && got.temp === 25, `altitude com falha (${mode}): o clima de superfície continua normal e aloft = null`); }
  T.done();
})();
