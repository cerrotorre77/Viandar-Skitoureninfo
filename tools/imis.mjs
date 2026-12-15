// Holt IMIS Messwerte und die mit SNOWPACK modellierten Tageswerte vom SLF
// und schreibt eine kompakte Datei für die Karte.
// Aufruf: node tools/imis.mjs <Ziel imis.json>
import fs from 'node:fs';

const API = 'https://measurement-api.slf.ch/public/api/imis';
const out = process.argv[2] || 'imis.json';

export function buildImis(stations, daily, meas, now = new Date()) {
  const byS = new Map();
  for (const m of meas) { if (!byS.has(m.station_code)) byS.set(m.station_code, []); byS.get(m.station_code).push(m); }
  const dByS = new Map();
  for (const d of daily) { if (!dByS.has(d.station_code)) dByS.set(d.station_code, []); dByS.get(d.station_code).push(d); }
  const r1 = v => v == null || Number.isNaN(v) ? null : Math.round(v * 10) / 10;
  const st = [];
  for (const s of stations) {
    const M = (byS.get(s.code) || []).sort((a, b) => a.measure_date.localeCompare(b.measure_date));
    const D = (dByS.get(s.code) || []).sort((a, b) => b.measure_date.localeCompare(a.measure_date));
    const last = M.length ? M[M.length - 1] : null;
    const valid = k => M.map(m => m[k]).filter(v => v != null && !Number.isNaN(v));
    const hsL = valid('HS');
    const ta = valid('TA_30MIN_MEAN'), vw = valid('VW_30MIN_MAX');
    const o = {
      c: s.code, l: s.label, lo: +(+s.lon).toFixed(5), la: +(+s.lat).toFixed(5), e: s.elevation, ty: s.type,
      t: last ? last.measure_date : null,
      hs: hsL.length ? Math.round(hsL[hsL.length - 1]) : null,
      dhs: hsL.length > 1 ? Math.round(hsL[hsL.length - 1] - hsL[0]) : null,
      hn: D[0] && D[0].HN_1D != null ? Math.round(D[0].HN_1D) : null,
      hnd: D[0] ? D[0].measure_date.slice(0, 10) : null,
      hn2: D[1] && D[1].HN_1D != null ? Math.round(D[1].HN_1D) : null,
      ta: last ? r1(last.TA_30MIN_MEAN) : null,
      tamax: ta.length ? r1(Math.max(...ta)) : null,
      tss: last ? r1(last.TSS_30MIN_MEAN) : null,
      vmax: vw.length ? Math.round(Math.max(...vw) * 3.6) : null,
      dw: last ? Math.round(last.DW_30MIN_MEAN ?? NaN) || null : null
    };
    st.push(o);
  }
  return { erstellt: now.toISOString(), quelle: 'WSL-Institut für Schnee- und Lawinenforschung SLF, www.slf.ch', st };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const get = async p => { const r = await fetch(API + p, { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
  const [stations, daily, meas] = await Promise.all([get('/stations'), get('/daily-snow'), get('/measurements')]);
  const data = buildImis(stations, daily, meas);
  if (data.st.length < 50) { console.error('Zu wenige Stationen'); process.exit(2); }
  fs.writeFileSync(out, JSON.stringify(data));
  console.log(`${data.st.length} Stationen, ${data.st.filter(s => s.hn != null).length} mit SNOWPACK Neuschnee`);
}
