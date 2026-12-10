/* Shared code for every page: statistics, data loading, formatting, small helpers. */
const Stats = (() => {
  function wcorr(x, y, w) {
    const n = x.length; let sw = 0, sx = 0, sy = 0;
    for (let i = 0; i < n; i++) { sw += w[i]; sx += w[i] * x[i]; sy += w[i] * y[i]; }
    const mx = sx / sw, my = sy / sw; let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < n; i++) { const dx = x[i] - mx, dy = y[i] - my; sxx += w[i] * dx * dx; syy += w[i] * dy * dy; sxy += w[i] * dx * dy; }
    return (sxx > 1e-12 && syy > 1e-12) ? sxy / Math.sqrt(sxx * syy) : NaN;
  }
  function ranks(x) {
    const n = x.length, o = Array.from({ length: n }, (_, i) => i).sort((a, b) => x[a] - x[b]);
    const r = new Float64Array(n); let i = 0;
    while (i < n) { let j = i; while (j + 1 < n && x[o[j + 1]] === x[o[i]]) j++; const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[o[k]] = avg; i = j + 1; }
    return r;
  }
  function demean(x, g, w) {
    const s = new Map(), n = x.length;
    for (let i = 0; i < n; i++) { let e = s.get(g[i]); if (!e) { e = [0, 0]; s.set(g[i], e); } e[0] += w[i] * x[i]; e[1] += w[i]; }
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) { const e = s.get(g[i]); out[i] = x[i] - e[0] / e[1]; }
    return out;
  }
  function standardize(x, w) {
    const n = x.length; let sw = 0, sx = 0;
    for (let i = 0; i < n; i++) { sw += w[i]; sx += w[i] * x[i]; }
    const m = sx / sw; let v = 0;
    for (let i = 0; i < n; i++) v += w[i] * (x[i] - m) * (x[i] - m);
    const sd = Math.sqrt(v / sw); if (!(sd > 1e-12)) return null;
    const out = new Float64Array(n); for (let i = 0; i < n; i++) out[i] = (x[i] - m) / sd; return out;
  }
  function solve(A, b) {
    const k = b.length, M = A.map((r, i) => [...r, b[i]]); let scale = 0;
    for (let i = 0; i < k; i++) scale = Math.max(scale, Math.abs(A[i][i]));
    for (let c = 0; c < k; c++) {
      let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-9 * scale) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < k; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; if (f) for (let j = c; j <= k; j++) M[r][j] -= f * M[c][j]; }
    }
    return M.map((r, i) => r[k] / r[i]);
  }
  // weighted least squares residuals of y on [1, cols]
  function residualizer(cols, w) {
    const n = w.length, Z = [new Float64Array(n).fill(1), ...cols], k = Z.length;
    const A = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let a = 0; a < k; a++) for (let b = a; b < k; b++) { let s = 0; for (let i = 0; i < n; i++) s += w[i] * Z[a][i] * Z[b][i]; A[a][b] = A[b][a] = s; }
    return y => {
      const bv = new Array(k);
      for (let a = 0; a < k; a++) { let s = 0; for (let i = 0; i < n; i++) s += w[i] * Z[a][i] * y[i]; bv[a] = s; }
      const beta = solve(A, bv); if (!beta) return null;
      const res = new Float64Array(n);
      for (let i = 0; i < n; i++) { let f = 0; for (let a = 0; a < k; a++) f += beta[a] * Z[a][i]; res[i] = y[i] - f; }
      return res;
    };
  }
  function keepRows(x, y, o) {
    const ctr = o.controls || [], n = x.length, keep = [];
    for (let i = 0; i < n; i++) {
      if (!isFinite(x[i]) || !isFinite(y[i])) continue;
      if (o.w && !(o.w[i] > 0)) continue;
      let ok = true; for (const c of ctr) if (!isFinite(c[i])) { ok = false; break; }
      if (ok) keep.push(i);
    }
    return keep;
  }
  function corrOn(keep, x, y, o) {
    const m = keep.length; if (m < 5) return { r: NaN, n: m };
    const pick = a => { const out = new Float64Array(m); for (let j = 0; j < m; j++) out[j] = a[keep[j]]; return out; };
    let px = pick(x), py = pick(y); const x0 = px, y0 = py;
    let w;
    if (o.w) { w = pick(o.w); let s = 0; for (let j = 0; j < m; j++) s += w[j]; s /= m; for (let j = 0; j < m; j++) w[j] /= s; }
    else w = new Float64Array(m).fill(1);
    let cs = (o.controls || []).map(pick);
    if (o.method === 'spearman') { px = ranks(px); py = ranks(py); cs = cs.map(ranks); }
    if (o.groups) { const g = keep.map(i => o.groups[i]); px = demean(px, g, w); py = demean(py, g, w); cs = cs.map(c => demean(c, g, w)); }
    if (cs.length) {
      const zs = cs.map(c => standardize(c, w)).filter(Boolean);
      if (zs.length) { const R = residualizer(zs, w); px = R(px); py = R(py); if (!px || !py) return { r: NaN, n: m }; }
    }
    return { r: wcorr(px, py, w), n: m, keep, x0, y0, rx: px, ry: py, w };
  }
  function corr(x, y, o = {}) { return corrOn(keepRows(x, y, o), x, y, o); }
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // percentile interval from resampling whole clusters (states)
  function bootCI(x, y, o, cluster, B = 300, seed = 11) {
    const keep = keepRows(x, y, o), by = new Map();
    for (const i of keep) { const g = cluster[i]; if (!by.has(g)) by.set(g, []); by.get(g).push(i); }
    const labs = [...by.keys()], rnd = mulberry(seed), rs = [];
    if (labs.length < 8) return null;
    for (let b = 0; b < B; b++) {
      const idx = [];
      for (let j = 0; j < labs.length; j++) { const a = by.get(labs[Math.floor(rnd() * labs.length)]); for (const i of a) idx.push(i); }
      const r = corrOn(idx, x, y, o).r; if (isFinite(r)) rs.push(r);
    }
    if (rs.length < B * 0.8) return null;
    rs.sort((a, b) => a - b);
    return [rs[Math.floor(0.025 * rs.length)], rs[Math.min(rs.length - 1, Math.floor(0.975 * rs.length))]];
  }
  function fitLine(x, y, w) {
    const n = x.length; let sw = 0, sx = 0, sy = 0;
    for (let i = 0; i < n; i++) { sw += w[i]; sx += w[i] * x[i]; sy += w[i] * y[i]; }
    const mx = sx / sw, my = sy / sw; let sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sxx += w[i] * (x[i] - mx) * (x[i] - mx); sxy += w[i] * (x[i] - mx) * (y[i] - my); }
    const b = sxx > 0 ? sxy / sxx : 0; return { a: my - b * mx, b };
  }
  return { corr, corrOn, keepRows, bootCI, fitLine, ranks, wcorr };
})();

const Atlas = (() => {
  const BASE = window.ATLAS_BASE || '';
  const D = {}, VAR = new Map(), GROUP = new Map();
  const A = { D, VAR, GROUP, CAT: null, TOPO: null, geo: 'county' };
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function fmt(v, m, bare) {
    if (!isFinite(v)) return 'No data';
    const n = d3.format(`,.${m.dec}f`)(v);
    if (m.unit === '%') return n + '%';
    if (m.unit === '$') return '$' + n;
    if (m.unit === '×') return n + '×';
    if (m.unit === '' || m.unit === '/100' || bare) return n;
    return n + ' ' + m.unit;
  }
  const fr = r => isFinite(r) ? (r < 0 ? '−' : '+') + Math.abs(r).toFixed(2) : 'n/a';

  function buildGeo(rows, keys) {
    const n = rows.length, g = { n, ids: [], name: [], st: [], pop: new Float64Array(n), v: {}, idx: new Map(), cache: new Map() };
    keys.forEach(k => g.v[k] = new Float64Array(n));
    rows.forEach((r, i) => {
      g.ids.push(r.fips); g.name.push(r.name); g.st.push(r.st); g.idx.set(r.fips, i);
      g.pop[i] = r.pop === '' ? NaN : +r.pop;
      keys.forEach(k => { g.v[k][i] = (r[k] === '' || r[k] == null) ? NaN : +r[k]; });
    });
    return g;
  }
  // values used for statistics and color: log10 for measures flagged log
  function sv(k, geo = A.geo) {
    const g = D[geo], m = VAR.get(k);
    if (!m.log) return g.v[k];
    const ck = 'log:' + k; if (!g.cache.has(ck)) g.cache.set(ck, g.v[k].map(v => v > 0 ? Math.log10(v) : NaN));
    return g.cache.get(ck);
  }
  function sorted(k, geo = A.geo) {
    const g = D[geo], ck = 'sorted:' + k;
    if (!g.cache.has(ck)) g.cache.set(ck, Float64Array.from(g.v[k]).filter(isFinite).sort());
    return g.cache.get(ck);
  }
  function pctile(k, v, geo = A.geo) { const s = sorted(k, geo); return s.length ? 100 * d3.bisectLeft(s, v) / s.length : NaN; }
  function wmeanOf(k, geo = A.geo) { const g = D[geo], a = g.v[k]; let s = 0, w = 0; for (let i = 0; i < g.n; i++) if (isFinite(a[i]) && g.pop[i] > 0) { s += a[i] * g.pop[i]; w += g.pop[i]; } return s / w; }
  // the U.S. figure for a measure: the survey's own national estimate where there is one
  function usValue(k) { const m = VAR.get(k); return m.nat != null ? m.nat : wmeanOf(k, 'county'); }
  const placeWord = (n = 2, geo = A.geo) => geo === 'county' ? (n === 1 ? 'county' : 'counties') : (n === 1 ? 'state' : 'states');
  function stateName(abbr) { const j = D.state.byAbbr.get(abbr); return j == null ? abbr : D.state.name[j]; }
  function placeName(i, long, geo = A.geo) { const g = D[geo]; return geo === 'county' ? `${g.name[i]}, ${long ? stateName(g.st[i]) : g.st[i]}` : g.name[i]; }

  // polite announcements for screen readers
  function announce(msg) { const el = $('#live'); if (!el) return; el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 60); }
  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text); const t = btn.textContent; btn.textContent = 'Copied'; announce('Copied to the clipboard.'); setTimeout(() => btn.textContent = t, 1600); }
    catch (e) { const b = $('#copybox'); $('#copytext').value = text; b.style.display = 'flex'; $('#copytext').focus(); $('#copytext').select(); }
  }
  const csvCell = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);

  async function load(opts = {}) {
    const jobs = [d3.json(BASE + 'catalog.json'), d3.csv(BASE + 'counties.csv'), d3.csv(BASE + 'states.csv')];
    if (opts.geo) jobs.push(d3.json(BASE + 'geo.json'));
    const [cat, crow, srow, topo] = await Promise.all(jobs);
    A.CAT = cat; A.TOPO = topo || null;
    const SHORT = { trump24: '2024 vote', ba_plus: 'education', pct_nhwhite: 'race', density: 'density', med_income: 'income' };
    cat.groups.forEach(g => GROUP.set(g.id, g));
    cat.vars.forEach(v => { v.kind = GROUP.get(v.group).kind; if (SHORT[v.key]) v.short = SHORT[v.key]; VAR.set(v.key, v); });
    const keys = cat.vars.map(v => v.key);
    D.county = buildGeo(crow, keys); D.state = buildGeo(srow, keys);
    D.state.byAbbr = new Map(D.state.st.map((s, i) => [s, i]));
    const cb = $('#copyclose'); if (cb) cb.addEventListener('click', () => { $('#copybox').style.display = 'none'; });
    return A;
  }
  function fillSelect(sel, value, filter) {
    sel.innerHTML = '';
    for (const g of A.CAT.groups) {
      const vs = A.CAT.vars.filter(v => v.group === g.id && (!filter || filter(v))); if (!vs.length) continue;
      const og = document.createElement('optgroup'); og.label = (g.kind === 'wisdom' ? 'Survey: ' : 'Other data: ') + g.label;
      for (const v of vs) { const o = document.createElement('option'); o.value = v.key; o.textContent = v.label; og.appendChild(o); }
      sel.appendChild(og);
    }
    sel.value = value;
  }
  function segSync(box, value) { box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === value))); }
  function store(key, val) { try { if (val === undefined) return JSON.parse(localStorage.getItem(key) || 'null'); localStorage.setItem(key, JSON.stringify(val)); } catch (e) { return null; } }
  function fail(err) { const l = $('#loading'); if (l) l.textContent = 'The data did not load. Reload the page to try again.'; console.error(err); }

  return Object.assign(A, { $, esc, fmt, fr, sv, sorted, pctile, wmeanOf, usValue, placeWord, placeName, stateName, announce, copyText, csvCell, load, fillSelect, segSync, store, fail });
})();
