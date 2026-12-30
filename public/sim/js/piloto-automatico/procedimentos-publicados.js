'use strict';
/* =========================================================================
   PROCEDIMENTOS IFR PUBLICADOS — DECEA / AISWEB
   SNRU · RNP RWY 13 e RNP RWY 31
   Coordenadas dos pontos conforme tabelas de codificação ARINC das cartas.
   Este módulo só fornece dados e conversão geográfica; não comanda a aeronave.
   ========================================================================= */
(function () {
  const RAD = Math.PI / 180;
  const EARTH_M = 6371008.8;

  const DATA = {
    SNRU: {
      source: 'DECEA AISWEB · Cartas RNP RWY 13 e RNP RWY 31 · tabelas de codificação ARINC',
      runways: {
        '13': {
          runway: '13',
          threshold: { lat: -8.2802527778, lon: -36.0214444444 },
          thresholdU: -900,
          finalCourseMag: 126.48,
          finalCourseTrue: 104.84,
          ltpAltitudeFt: 1941,
          finalLegNm: 5,
          stepdown: { id: 'RU011', fictitious: true, distanceToThresholdNm: 7.5, altitudeAtOrAboveFt: 3967 },
          glideAngleDeg: 3,
          iaf: [
            { id: 'RU004', lat: -8.2159666667, lon: -36.2651888889, altitudeFt: 5000, trackToIFTrue: 104.84, distanceToIFNm: 5 },
            { id: 'RU007', lat: -8.1402638889, lon: -36.1581500000, altitudeFt: 5000, trackToIFTrue: 194.82, distanceToIFNm: 6 },
            { id: 'RU006', lat: -8.3345222222, lon: -36.2097555556, altitudeFt: 5000, trackToIFTrue: 14.83, distanceToIFNm: 6 },
          ],
          if: { id: 'RU003', lat: -8.2373944444, lon: -36.1839444444, altitudeFt: 4400 },
          faf: { id: 'RU002', lat: -8.2588250000, lon: -36.1026972222, altitudeFt: 3540 },
          mapt: { id: 'RW13', lat: -8.2802527778, lon: -36.0214444444 },
          minima: { lnavVnavDaFt: 2891, lnavMdaFt: 2900 },
          missed: {
            climbToFt: 5000,
            maintainCourseMag: 126,
            untilAltitudeFt: 3500,
            then: 'RIGHT_DIRECT',
            fix: 'RU006',
            holdAt: 'RU006',
            hold: { turn: 'RIGHT', inboundCourseMag: 36.51, legMinutes: 1, minAltitudeFt: 5000 },
          },
        },
        '31': {
          runway: '31',
          threshold: { lat: -8.2841361111, lon: -36.0066694444 },
          thresholdU: 788, // cabeceira deslocada 112 m para dentro na RWY 31
          finalCourseMag: 305.51,
          finalCourseTrue: 283.92,
          ltpAltitudeFt: 1890,
          finalLegNm: 5,
          glideAngleDeg: 3,
          iaf: [
            { id: 'RU013', lat: -8.3446777778, lon: -35.7608138889, altitudeFt: 4000, trackToIFTrue: 283.92, distanceToIFNm: 5 },
            { id: 'RU012', lat: -8.4224250000, lon: -35.8651083333, altitudeFt: 4000, trackToIFTrue: 13.00, distanceToIFNm: 6 },
            { id: 'RU001', lat: -8.2266305556, lon: -35.8197222222, altitudeFt: 4300, trackToIFTrue: 193.00, distanceToIFNm: 6 },
          ],
          if: { id: 'RU008', lat: -8.3245277778, lon: -35.8424083333, altitudeFt: 4000 },
          faf: { id: 'RU009', lat: -8.3043611111, lon: -35.9239972222, altitudeFt: 3500 },
          mapt: { id: 'RW31', lat: -8.2841361111, lon: -36.0066694444 },
          minima: { lnavVnavDaFt: 2840, lnavMdaFt: 2840 },
          missed: {
            climbToFt: 4300,
            maintainCourseMag: 306,
            untilAltitudeFt: 3500,
            then: 'RIGHT_DIRECT',
            fix: 'RU001',
            holdAt: 'RU001',
            hold: { turn: 'LEFT', inboundCourseMag: 214.54, legMinutes: 1, minAltitudeFt: 4300 },
          },
        },
      },
    },
  };

  function toWorld(ap, procedure, point) {
    if (!ap || !procedure || !point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return null;
    const ref = procedure.threshold;
    const meanLat = (ref.lat + point.lat) * 0.5 * RAD;
    const east = (point.lon - ref.lon) * RAD * EARTH_M * Math.cos(meanLat);
    const north = (point.lat - ref.lat) * RAD * EARTH_M;
    const thresholdX = ap.x + ap.fx * procedure.thresholdU;
    const thresholdZ = ap.z + ap.fz * procedure.thresholdU;
    return { x: thresholdX + east, z: thresholdZ - north };
  }

  function resolve(ap, runway) {
    if (!ap || ap.code !== 'SNRU') return null;
    const procedure = DATA.SNRU.runways[String(runway)];
    if (!procedure) return null;
    const point = (p) => {
      const pos = toWorld(ap, procedure, p);
      return pos ? { ...p, ...pos } : null;
    };
    return {
      airport: 'SNRU',
      runway: procedure.runway,
      source: DATA.SNRU.source,
      finalCourseMag: procedure.finalCourseMag,
      finalCourseTrue: procedure.finalCourseTrue,
      ltpAltitudeFt: procedure.ltpAltitudeFt,
      finalLegNm: procedure.finalLegNm,
      stepdown: procedure.stepdown ? { ...procedure.stepdown } : null,
      glideAngleDeg: procedure.glideAngleDeg,
      iaf: procedure.iaf.map(point),
      if: point(procedure.if),
      faf: point(procedure.faf),
      mapt: point(procedure.mapt),
      minima: { ...procedure.minima },
      missed: { ...procedure.missed },
    };
  }

  window.DFS_PUBLISHED_APPROACHES = Object.freeze({
    get: resolve,
    has: (code, runway) => !!(DATA[code] && DATA[code].runways[String(runway)]),
    list: (code) => DATA[code] ? Object.keys(DATA[code].runways) : [],
  });
})();
