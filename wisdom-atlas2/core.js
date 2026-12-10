/* Shared code for every page: statistics, data loading, formatting, small helpers. */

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
      const og = document.createElement('optgroup'); og.label = g.label;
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
