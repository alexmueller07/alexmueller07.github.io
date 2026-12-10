/* Map page: one question at a time, a standard color scale, and an optional custom one. */
(async function () {
  const A = Atlas, { $, esc, fmt, D, VAR } = A;
  try { await A.load({ geo: true }); } catch (e) { return A.fail(e); }
  const CAT = A.CAT, TOPO = A.TOPO;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, DUR = calm ? 0 : 450;

  // ------------------------------------------------------------ state
  const DEF = { pal: 'std', range: 'standard', min: '', max: '', center: 'mid', steps: 0, rev: false };
  const S = { mapVar: 'discrim_minority', stateFilter: '', sel: '55025', c: { ...DEF } };
  const saved = A.store('wisdom-map-custom'); if (saved && typeof saved === 'object') for (const k in DEF) if (k in saved) S.c[k] = saved[k];
  const isCustom = () => S.c.pal !== 'std' || S.c.range !== 'standard' || S.c.center !== 'mid' || +S.c.steps !== 0 || !!S.c.rev;
  const PAL = {
    rdbu: { two: true, names: ['blue', 'red'], c: ['#053061', '#2166ac', '#4393c3', '#92c5de', '#d1e5f0', '#f7f7f7', '#fddbc7', '#f4a582', '#d6604d', '#b2182b', '#67001f'] },
    puor: { two: true, names: ['purple', 'orange'], c: ['#2d004b', '#542788', '#8073ac', '#b2abd2', '#d8daeb', '#f7f7f7', '#fee0b6', '#fdb863', '#e08214', '#b35806', '#7f3b08'] },
    blues: { two: false, names: ['light blue', 'dark blue'], c: ['#f7fbff', '#deebf7', '#c6dbef', '#9ecae1', '#6baed6', '#4292c6', '#2171b5', '#08519c', '#08306b'] },
    viridis: { two: false, names: ['yellow', 'dark purple'], c: ['#fde725', '#b5de2b', '#6ece58', '#35b779', '#1f9e89', '#26828e', '#31688e', '#3e4989', '#482878', '#440154'] },
  };
  const inF = i => A.geo === 'state' || !S.stateFilter || D.county.st[i] === S.stateFilter;

  // ------------------------------------------------------------ the color scale ("thermometer")
  function scale() {
    const k = S.mapVar, m = VAR.get(k), g = D[A.geo], a = A.sv(k), ck = 'ssv:' + k;
    if (!g.cache.has(ck)) g.cache.set(ck, Float64Array.from(a).filter(isFinite).sort());
    const srt = g.cache.get(ck), isPct = m.unit === '%', dmin = srt[0], dmax = srt[srt.length - 1];
    const toS = v => m.log ? Math.log10(v) : v, back = v => m.log ? Math.pow(10, v) : v;
    let lo, hi, usedCustom = false;
    const cmin = S.c.min === '' ? NaN : +S.c.min, cmax = S.c.max === '' ? NaN : +S.c.max;
    if (S.c.range === 'custom' && isFinite(cmin) && isFinite(cmax) && cmax > cmin && (!m.log || cmin > 0)) { lo = toS(cmin); hi = toS(cmax); usedCustom = true; }
    else if (S.c.range === 'standard' && isPct) { lo = 0; hi = 100; }
    else { lo = d3.quantileSorted(srt, 0.02); hi = d3.quantileSorted(srt, 0.98); if (!(hi > lo)) { lo = dmin; hi = dmax + 1e-6; } }
    const palKey = S.c.pal === 'std' ? (isPct ? 'rdbu' : 'blues') : S.c.pal, P = PAL[palKey] || PAL.rdbu, interp = d3.interpolateRgbBasis(P.c);
    let mid = null;
    if (P.two) { mid = (lo + hi) / 2; if (S.c.center === 'us') { const u = toS(A.usValue(k)); if (u > lo && u < hi) mid = u; } }
    const n = +S.c.steps || 0;
    const tOf = v => {
      let t = P.two ? (v <= mid ? 0.5 * (v - lo) / (mid - lo) : 0.5 + 0.5 * (v - mid) / (hi - mid)) : (v - lo) / (hi - lo);
      t = Math.max(0, Math.min(1, t)); if (n) t = (Math.min(n - 1, Math.floor(t * n)) + 0.5) / n;
      return S.c.rev ? 1 - t : t;
    };
    return { color: v => interp(tOf(v)), lo, hi, mid, P, n, m, isPct, toS, back, below: dmin < lo - 1e-9, above: dmax > hi + 1e-9, usedCustom };
  }
  function tickFmt(v, m) {
    const n = d3.format(`,.${m.dec}~f`)(v);
    return m.unit === '%' ? n + '%' : m.unit === '$' ? '$' + n : m.unit === '×' ? n + '×' : n;
  }
  function renderLegend(sc) {
    const W = Math.max(270, Math.min(600, Math.round($('#legend').clientWidth || 560))), x0 = 16, x1 = W - 16, bw = x1 - x0, m = sc.m, k = S.mapVar, g = D[A.geo], few = W < 420;
    const X = v => x0 + bw * Math.max(0, Math.min(1, (v - sc.lo) / (sc.hi - sc.lo)));
    const N = 160; let bars = '';
    for (let j = 0; j < N; j++) bars += `<rect x="${(x0 + bw * j / N).toFixed(2)}" y="26" width="${(bw / N + 0.6).toFixed(2)}" height="22" fill="${sc.color(sc.lo + (sc.hi - sc.lo) * (j + 0.5) / N)}"/>`;
    const tv = d3.range(5).map(j => sc.lo + (sc.hi - sc.lo) * j / 4);
    const ticks = tv.map((t, j) => {
      if (few && j % 2) return '';
      const lab = (j === 0 && sc.below ? '≤ ' : j === 4 && sc.above ? '≥ ' : '') + tickFmt(sc.back(t), m);
      return `<line x1="${X(t)}" x2="${X(t)}" y1="48" y2="54" stroke="#1b1b1b"/><text x="${X(t)}" y="70" text-anchor="${j === 0 ? 'start' : j === 4 ? 'end' : 'middle'}" font-size="14" fill="#1b1b1b">${lab}</text>`;
    }).join('');
    const us = A.usValue(k), ux = X(sc.toS(us));
    const usMark = isFinite(us) ? `<line x1="${ux}" x2="${ux}" y1="18" y2="50" stroke="#000" stroke-width="2.5"/><text x="${ux}" y="13" text-anchor="${ux < 90 ? 'start' : ux > W - 90 ? 'end' : 'middle'}" font-size="14" font-weight="700" fill="#1b1b1b">U.S. ${fmt(us, m)}</text>` : '';
    const i = g.idx.get(S.sel), pv = i == null ? NaN : g.v[k][i];
    const pMark = isFinite(pv) ? `<circle cx="${X(sc.toS(pv))}" cy="37" r="8" fill="#fff" stroke="#000" stroke-width="3"/>` : '';
    const names = S.c.rev ? [...sc.P.names].reverse() : sc.P.names;
    const label = `Color scale from ${tickFmt(sc.back(sc.lo), m)} in ${names[0]} to ${tickFmt(sc.back(sc.hi), m)} in ${names[1]}. The U.S. value is ${fmt(us, m)}.`;
    $('#legend').innerHTML = `<svg width="${W}" height="76" viewBox="0 0 ${W} 76" role="img" aria-label="${esc(label)}">${bars}<rect x="${x0}" y="26" width="${bw}" height="22" fill="none" stroke="#1b1b1b"/>${ticks}${usMark}${pMark}</svg>`;
    const custom = isCustom(), unit = ['%', '$', '×', '', '/100'].includes(m.unit) ? '' : ` Values are in ${m.unit}.`;
    const what = sc.isPct ? 'fewer adults agree' : 'lower values';
    $('#legend-note').innerHTML = `<span class="chip${custom ? ' custom' : ''}">${custom ? 'Your custom colors' : 'Standard colors'}</span> ${names[0][0].toUpperCase() + names[0].slice(1)} means ${what}; ${names[1]} means ${sc.isPct ? 'more agree' : 'higher values'}.${unit}${isFinite(pv) ? ` The white circle marks ${esc(A.placeName(i))}.` : ''} Striped areas have no data.`;
  }

  // ------------------------------------------------------------ the map
  let MAP;
  function initMap() {
    const svg = d3.select('#map'), W = 975, H = 610;
    svg.append('defs').html('<pattern id="nodata" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#e6e6e3"/><line x1="0" y1="0" x2="0" y2="7" stroke="#8c8c8c" stroke-width="2.4"/></pattern>');
    const fc = topojson.feature(TOPO, TOPO.objects.counties);
    const path = d3.geoPath(d3.geoIdentity().reflectY(true).fitExtent([[10, 10], [W - 10, H - 10]], fc));
    const byState = d3.group(TOPO.objects.counties.geometries, g => g.id.slice(0, 2));
    const sFeat = [...byState].map(([sf, geoms]) => ({ type: 'Feature', id: sf, geometry: topojson.merge(TOPO, geoms) }));
    const root = svg.append('g'), gC = root.append('g'), gS = root.append('g');
    const cP = gC.selectAll('path').data(fc.features).join('path').attr('class', 'c').attr('d', path);
    const sP = gS.selectAll('path').data(sFeat).join('path').attr('class', 's').attr('d', path);
    root.append('path').attr('class', 'mesh').attr('d', path(topojson.mesh(TOPO, TOPO.objects.counties, (a, b) => a !== b && a.id.slice(0, 2) !== b.id.slice(0, 2))));
    const selh = root.append('path').attr('class', 'selh'), selo = root.append('path').attr('class', 'selo');
    const zoom = d3.zoom().scaleExtent([1, 16])
      .filter(e => e.type === 'wheel' ? (e.ctrlKey || e.metaKey) : e.type === 'touchstart' ? e.touches.length > 1 : !e.button)
      .on('zoom', e => root.attr('transform', e.transform));
    svg.call(zoom).on('dblclick.zoom', null);
    const feat = new Map(fc.features.map(f => [f.id, f])), sfeat = new Map(sFeat.map(f => [f.id, f]));
    const idle = 'Point at the map to read a place. Click a place to select it.';
    root.on('pointermove', e => {
      const d = d3.select(e.target).datum(), g = D[A.geo], i = d && d.id ? g.idx.get(d.id) : null;
      $('#readout').textContent = i == null ? idle : `${A.placeName(i, true)}: ${fmt(g.v[S.mapVar][i], VAR.get(S.mapVar))}`;
    }).on('pointerleave', () => { $('#readout').textContent = idle; })
      .on('click', e => { const d = d3.select(e.target).datum(); if (d && d.id) select(d.id); });
    const zoomBy = k => svg.transition().duration(DUR).call(zoom.scaleBy, k);
    const reset = () => svg.transition().duration(DUR).call(zoom.transform, d3.zoomIdentity);
    $('#zin').addEventListener('click', () => zoomBy(1.6));
    $('#zout').addEventListener('click', () => zoomBy(1 / 1.6));
    $('#zreset').addEventListener('click', () => { S.stateFilter = ''; $('#statefilter').value = ''; reset(); render(); });
    svg.on('keydown', e => {
      const k = d3.zoomTransform(svg.node()).k, step = 70 / k, mv = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      if (mv) { e.preventDefault(); svg.call(zoom.translateBy, mv[0], mv[1]); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.6); }
      else if (e.key === '-') { e.preventDefault(); zoomBy(1 / 1.6); }
      else if (e.key === '0') { e.preventDefault(); reset(); }
    });
    function zoomTo(sf) {
      if (!sf || !sfeat.get(sf)) return reset();
      const [[x0, y0], [x1, y1]] = path.bounds(sfeat.get(sf));
      const k = Math.min(16, 0.86 / Math.max((x1 - x0) / W, (y1 - y0) / H));
      svg.transition().duration(DUR).call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
    }
    MAP = { cP, sP, gC, gS, selh, selo, path, feat, sfeat, zoomTo };
  }

  // ------------------------------------------------------------ rendering
  function render() {
    const g = D[A.geo], k = S.mapVar, m = VAR.get(k), a = A.sv(k), sc = scale();
    A.segSync($('#geo'), A.geo); $('#mapvar').value = k; $('#statefilter').value = S.stateFilter;
    const fill = d => { const i = g.idx.get(d.id), v = i == null ? NaN : a[i]; return isFinite(v) ? sc.color(v) : 'url(#nodata)'; };
    MAP.gC.style('display', A.geo === 'county' ? null : 'none'); MAP.gS.style('display', A.geo === 'state' ? null : 'none');
    (A.geo === 'county' ? MAP.cP : MAP.sP).attr('fill', fill);
    const f = A.geo === 'county' ? MAP.feat.get(S.sel) : MAP.sfeat.get(S.sel), d = f ? MAP.path(f) : null;
    MAP.selh.attr('d', d); MAP.selo.attr('d', d);
    const src = CAT.sources[m.src] || { name: 'Your file', vintage: '' }, us = A.usValue(k);
    $('#map-h').textContent = m.q || m.label;
    $('#map-sub').textContent = `${m.desc || ''} ${m.nat != null ? `Across the United States: ${fmt(us, m)}.` : `U.S. average: ${fmt(us, m)}.`} Source: ${src.name}${src.vintage ? ', ' + src.vintage : ''}.`;
    $('#map-desc').textContent = `A map of ${A.geo === 'county' ? 'U.S. counties' : 'U.S. states'} shaded by this measure. The same numbers are in the table under “See this map as a table”. With the map focused, the arrow keys move it, plus and minus zoom, and zero resets.`;
    renderLegend(sc); renderPlace(sc); syncCustom(sc);
    if ($('#allq').open) renderAllQ(); if ($('#other').open) renderOther(); if ($('#ranks').open) renderRanks(); if ($('#tablev').open) renderTable();
  }
  function renderPlace(sc) {
    const g = D[A.geo], i = g.idx.get(S.sel), box = $('#place'), k = S.mapVar, m = sc.m;
    document.querySelectorAll('.pn').forEach(e => { e.textContent = i == null ? 'the selected place' : A.placeName(i); });
    if (i == null) { box.innerHTML = `<h2 id="place-h">No place selected</h2><p>Click a ${A.placeWord(1)} on the map, or type its name in “Find a place”.</p>`; return; }
    const v = g.v[k][i], us = A.usValue(k), sti = A.geo === 'county' ? D.state.byAbbr.get(g.st[i]) : null, stv = sti != null ? D.state.v[k][sti] : NaN;
    const L = sc.isPct ? 0 : sc.lo, Hh = sc.isPct ? 100 : sc.hi, w = x => isFinite(x) ? Math.max(1.5, Math.min(100, 100 * (sc.toS(x) - L) / (Hh - L))) : 0;
    const rows = [[g.name[i], v, true]]; if (sti != null) rows.push([D.state.name[sti], stv, false]); rows.push(['United States', us, false]);
    box.innerHTML = `<div><h2 id="place-h">${esc(A.placeName(i, true))}</h2><p class="hint">${isFinite(g.pop[i]) ? d3.format(',')(g.pop[i]) + ' residents' : ''}</p></div>
      <div><p class="bignum">${fmt(v, m)}</p><p>${esc(m.label)}. ${esc(m.desc || '')}</p></div>
      <table class="cmp"><caption class="sr-only">${esc(m.label)}: ${esc(g.name[i])} compared with ${sti != null ? 'its state and ' : ''}the United States</caption><tbody>
      ${rows.map(([n, x, me]) => `<tr${me ? ' class="me"' : ''}><th scope="row">${esc(n)}</th><td><span class="track"><i style="width:${w(x)}%"></i></span></td><td class="num">${fmt(x, m)}</td></tr>`).join('')}</tbody></table>
      ${isFinite(v) ? `<p>That is higher than in ${Math.round(A.pctile(k, v))}% of ${A.placeWord()}.</p>` : `<p>There is no estimate for this ${A.placeWord(1)}.</p>`}`;
  }
  const showBtn = v => `<button type="button" class="linkbtn" data-show="${v.key}" aria-label="Show on map: ${esc(v.label)}">Show on map</button>`;
  function renderAllQ() {
    const g = D[A.geo], i = g.idx.get(S.sel), county = A.geo === 'county';
    if (i == null) { $('#allq-body').innerHTML = '<p>Select a place first.</p>'; return; }
    const sti = county ? D.state.byAbbr.get(g.st[i]) : null; let h = '';
    for (const gr of CAT.groups.filter(x => x.kind === 'wisdom')) {
      h += `<tr><th colspan="${county ? 5 : 4}" scope="colgroup" style="background:#ececea">${esc(gr.label)}</th></tr>`;
      for (const w of CAT.vars.filter(x => x.group === gr.id))
        h += `<tr${w.key === S.mapVar ? ' class="cur"' : ''}><th scope="row" style="font-weight:400">${esc(w.q)}</th><td class="num"><b>${fmt(g.v[w.key][i], w)}</b></td>${county ? `<td class="num">${fmt(D.state.v[w.key][sti], w)}</td>` : ''}<td class="num">${fmt(w.nat, w)}</td><td>${showBtn(w)}</td></tr>`;
    }
    $('#allq-body').innerHTML = `<div class="scroll" style="max-height:none" tabindex="0" role="region" aria-label="All survey questions for ${esc(A.placeName(i))}"><table class="data"><caption class="sr-only">Estimated share of adults who agree, for each survey question</caption>
      <thead><tr><th scope="col">Question</th><th scope="col" class="num">${esc(g.name[i])}</th>${county ? `<th scope="col" class="num">${esc(D.state.name[sti])}</th>` : ''}<th scope="col" class="num">U.S.</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead><tbody>${h}</tbody></table></div>
      <div><button type="button" class="btn" id="copy-profile">Copy these numbers</button></div>`;
  }
  function renderOther() {
    const g = D[A.geo], i = g.idx.get(S.sel);
    if (i == null) { $('#other-body').innerHTML = '<p>Select a place first.</p>'; return; }
    let h = '';
    for (const gr of CAT.groups.filter(x => x.kind !== 'wisdom')) {
      const vs = CAT.vars.filter(x => x.group === gr.id); if (!vs.length) continue;
      h += `<tr><th colspan="4" scope="colgroup" style="background:#ececea">${esc(gr.label)}</th></tr>`;
      for (const w of vs) { const val = g.v[w.key][i]; h += `<tr${w.key === S.mapVar ? ' class="cur"' : ''}><th scope="row" style="font-weight:400">${esc(w.label)}</th><td class="num"><b>${fmt(val, w)}</b></td><td>${isFinite(val) ? `Higher than ${Math.round(A.pctile(w.key, val))}% of ${A.placeWord()}` : ''}</td><td>${showBtn(w)}</td></tr>`; }
    }
    $('#other-body').innerHTML = `<p class="hint">These come from the Census, County Health Rankings and other public sources. See <a href="${window.ATLAS_BASE || ''}about/">About the data</a>.</p><div class="scroll" style="max-height:none" tabindex="0" role="region" aria-label="Other data for ${esc(A.placeName(i))}"><table class="data"><caption class="sr-only">Other measures for this place</caption><thead><tr><th scope="col">Measure</th><th scope="col" class="num">Value</th><th scope="col">Compared with other ${A.placeWord()}</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead><tbody>${h}</tbody></table></div>`;
  }
  function ranked() { const g = D[A.geo], a = g.v[S.mapVar]; return d3.range(g.n).filter(i => isFinite(a[i]) && inF(i)).sort((p, q) => a[q] - a[p]); }
  function renderRanks() {
    const g = D[A.geo], m = VAR.get(S.mapVar), ix = ranked(), where = A.geo === 'county' && S.stateFilter ? ` in ${A.stateName(S.stateFilter)}` : '';
    const li = i => `<li><button type="button" class="linkbtn" data-id="${g.ids[i]}">${esc(A.placeName(i))}</button> <span class="v">${fmt(g.v[S.mapVar][i], m)}</span></li>`;
    $('#ranks-body').innerHTML = `<p class="hint">${esc(m.label)}${where}. Choose a name to select it on the map.</p><div class="cols2"><div><h3>Highest</h3><ol class="rank">${ix.slice(0, 10).map(li).join('')}</ol></div><div><h3>Lowest</h3><ol class="rank">${ix.slice(-10).reverse().map(li).join('')}</ol></div></div>`;
  }
  function renderTable() {
    const g = D[A.geo], m = VAR.get(S.mapVar), county = A.geo === 'county';
    const ix = d3.range(g.n).filter(inF).sort((p, q) => d3.ascending(g.st[p] + g.name[p], g.st[q] + g.name[q]));
    const cap = `${m.label}, ${county ? (S.stateFilter ? 'counties in ' + A.stateName(S.stateFilter) : 'all ' + d3.format(',')(ix.length) + ' counties') : 'all states'}`;
    $('#table-body').innerHTML = `<p class="hint">${county && !S.stateFilter ? 'This lists every county. Pick a state under “Zoom to a state” for a shorter list.' : 'Every place on the map, in order by name.'}</p>
      <div class="scroll" tabindex="0" role="region" aria-label="${esc(cap)}"><table class="data"><caption class="sr-only">${esc(cap)}</caption><thead><tr><th scope="col">${county ? 'County' : 'State'}</th>${county ? '<th scope="col">State</th>' : ''}<th scope="col" class="num">${esc(m.unit === '%' ? 'Share who agree' : 'Value')}</th></tr></thead>
      <tbody>${ix.map(i => `<tr><th scope="row" style="font-weight:400">${esc(g.name[i])}</th>${county ? `<td>${g.st[i]}</td>` : ''}<td class="num">${fmt(g.v[S.mapVar][i], m)}</td></tr>`).join('')}</tbody></table></div>
      <div><button type="button" class="btn" id="copy-table">Copy this table</button></div>`;
  }

  // ------------------------------------------------------------ customize panel
  function syncCustom(sc) {
    const c = S.c, pct = sc.isPct;
    $('#c-pal').value = c.pal; $('#c-range').value = c.range; $('#c-center').value = c.center; $('#c-steps').value = String(+c.steps || 0); $('#c-rev').checked = !!c.rev;
    $('#c-pal').options[0].textContent = pct ? 'Blue to red (standard)' : 'Light to dark blue (standard)';
    $('#c-range').options[0].textContent = pct ? 'The full scale, 0% to 100% (standard)' : 'The values on this map (standard)';
    $('#c-range').options[1].disabled = !pct;
    const hide = (v, h) => { const o = $('#c-pal').querySelector(`option[value="${v}"]`); o.hidden = h; o.disabled = h; };
    hide('rdbu', pct); hide('blues', !pct);
    $('#c-minmax').hidden = c.range !== 'custom';
    if (c.range === 'custom') {
      if (c.min === '' || c.max === '' || !sc.usedCustom) { c.min = +sc.back(sc.lo).toFixed(sc.m.dec); c.max = +sc.back(sc.hi).toFixed(sc.m.dec); }
      if (document.activeElement !== $('#c-min')) $('#c-min').value = c.min; if (document.activeElement !== $('#c-max')) $('#c-max').value = c.max;
    }
    $('#c-center').disabled = !sc.P.two;
    $('#c-status').textContent = isCustom() ? 'You are viewing your custom map. Your choices are saved in this browser.' : 'You are viewing the standard map.';
    $('#c-reset').disabled = !isCustom();
  }
  function setCustom(patch) { Object.assign(S.c, patch); A.store('wisdom-map-custom', S.c); render(); }

  // ------------------------------------------------------------ actions
  function select(id, opts = {}) {
    S.sel = id; const g = D[A.geo], i = g.idx.get(id);
    if (opts.zoom && A.geo === 'county' && i != null) { S.stateFilter = g.st[i]; MAP.zoomTo(id.slice(0, 2)); }
    render();
    if (i != null) A.announce(`${A.placeName(i, true)} selected. ${VAR.get(S.mapVar).label}: ${fmt(g.v[S.mapVar][i], VAR.get(S.mapVar))}.`);
  }
  function setGeo(geo) {
    if (geo === A.geo) return;
    const from = D[A.geo], i = from.idx.get(S.sel);
    if (geo === 'state') S.sel = i != null ? S.sel.slice(0, 2) : null;
    else { const st = i != null ? from.st[i] : null; let best = null; if (st) for (let j = 0; j < D.county.n; j++) if (D.county.st[j] === st && (best == null || D.county.pop[j] > D.county.pop[best])) best = j; S.sel = best != null ? D.county.ids[best] : null; }
    A.geo = geo; render(); A.announce(`Showing ${geo === 'county' ? 'counties' : 'states'}.`);
  }
  function wire() {
    $('#controls').addEventListener('submit', e => e.preventDefault());
    $('#geo').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setGeo(b.dataset.v); });
    $('#mapvar').addEventListener('change', e => { S.mapVar = e.target.value; if (S.c.range === 'custom') { S.c.min = ''; S.c.max = ''; } render(); });
    $('#statefilter').addEventListener('change', e => { S.stateFilter = e.target.value; const j = D.state.byAbbr.get(S.stateFilter); MAP.zoomTo(j != null ? D.state.ids[j] : null); render(); });
    const res = $('#results'), inp = $('#search');
    function search() {
      const q = inp.value.trim().toLowerCase(), g = D[A.geo], a = [], b = [];
      if (q.length >= 2) for (let i = 0; i < g.n; i++) { const nm = A.placeName(i, true).toLowerCase(); if (nm.startsWith(q)) a.push(i); else if (nm.includes(q)) b.push(i); }
      const byPop = (i, j) => (g.pop[j] || 0) - (g.pop[i] || 0), out = [...a.sort(byPop).slice(0, 8)]; out.push(...b.sort(byPop).slice(0, 8 - out.length));
      res.hidden = !out.length; res.innerHTML = out.map(i => `<button type="button" data-id="${g.ids[i]}">${esc(A.placeName(i, true))}</button>`).join('');
      if (q.length >= 2) A.announce(out.length ? `${out.length} matching ${out.length === 1 ? 'place' : 'places'}. Press Tab to reach them.` : 'No matching places.');
    }
    inp.addEventListener('input', search);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = res.querySelector('button'); if (b) { e.preventDefault(); b.click(); } } else if (e.key === 'Escape') { res.hidden = true; } });
    res.addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (!b) return; res.hidden = true; inp.value = b.textContent; select(b.dataset.id, { zoom: true }); });
    document.addEventListener('click', e => {
      const sh = e.target.closest('button[data-show]'); if (sh) { S.mapVar = sh.dataset.show; render(); $('#map-h').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); A.announce(`The map now shows: ${VAR.get(S.mapVar).label}.`); return; }
      const pk = e.target.closest('#ranks-body button[data-id]'); if (pk) { select(pk.dataset.id); return; }
      if (e.target.id === 'copy-profile') { const g = D[A.geo], i = g.idx.get(S.sel); A.copyText(['measure,value,unit,source', ...CAT.vars.map(v => [v.label, isFinite(g.v[v.key][i]) ? g.v[v.key][i] : '', v.unit, (CAT.sources[v.src] || { name: 'Your file' }).name].map(A.csvCell).join(','))].join('\n'), e.target); }
      if (e.target.id === 'copy-table') { const g = D[A.geo]; A.copyText(['fips,name,state,' + A.csvCell(VAR.get(S.mapVar).label), ...d3.range(g.n).filter(inF).map(i => [g.ids[i], g.name[i], g.st[i], isFinite(g.v[S.mapVar][i]) ? g.v[S.mapVar][i] : ''].map(A.csvCell).join(','))].join('\n'), e.target); }
      if (!e.target.closest('.field')) res.hidden = true;
    });
    [['#allq', renderAllQ], ['#other', renderOther], ['#ranks', renderRanks], ['#tablev', renderTable]].forEach(([id, fn]) => $(id).addEventListener('toggle', () => { if ($(id).open) fn(); }));
    $('#c-pal').addEventListener('change', e => setCustom({ pal: e.target.value }));
    $('#c-range').addEventListener('change', e => setCustom({ range: e.target.value, min: '', max: '' }));
    $('#c-center').addEventListener('change', e => setCustom({ center: e.target.value }));
    $('#c-steps').addEventListener('change', e => setCustom({ steps: +e.target.value }));
    $('#c-rev').addEventListener('change', e => setCustom({ rev: e.target.checked }));
    $('#c-min').addEventListener('change', e => setCustom({ min: e.target.value }));
    $('#c-max').addEventListener('change', e => setCustom({ max: e.target.value }));
    $('#c-reset').addEventListener('click', () => { S.c = { ...DEF }; A.store('wisdom-map-custom', S.c); render(); A.announce('Back to the standard map.'); $('#customize').querySelector('summary').focus(); });
  }

  // ------------------------------------------------------------ boot
  A.fillSelect($('#mapvar'), S.mapVar);
  $('#statefilter').innerHTML = '<option value="">All states</option>' + d3.range(D.state.n).sort((a, b) => d3.ascending(D.state.name[a], D.state.name[b])).map(i => `<option value="${D.state.st[i]}">${esc(D.state.name[i])}</option>`).join('');
  $('#loading').remove(); $('#app').hidden = false;
  initMap(); wire(); render();
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => renderLegend(scale()), 150); });
})();
