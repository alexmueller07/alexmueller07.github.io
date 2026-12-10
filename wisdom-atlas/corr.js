/* Correlations page: compare two measures, or see every comparison in one table. */
(async function () {
  const A = Atlas, { $, esc, fmt, fr, D, VAR, GROUP, sv } = A;
  try { await A.load(); } catch (e) { return A.fail(e); }
  const CAT = A.CAT;
  const S = { view: location.hash === '#grid' ? 'grid' : 'pair', x: 'reduce_health_disparities', y: 'le_gap_bw', sel: '55025',
    method: 'pearson', weight: true, fe: false, controls: [...CAT.controls], plot: 'raw', mmode: 'simple', mcols: 'outside' };
  const rColor = d3.scaleLinear().domain([-1, -0.5, 0, 0.5, 1]).range(['#8f1f1f', '#e58a85', '#f1f1ee', '#86b6ef', '#154a8c']).clamp(true);
  const lum = c => { const { r, g, b } = d3.rgb(c), f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const textOn = bg => { const L = lum(bg); return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? '#000' : '#fff'; };
  const tip = $('#tip');
  function showTip(e, html) { tip.innerHTML = html; tip.style.display = 'block'; const r = tip.getBoundingClientRect(); let x = e.clientX + 14, y = e.clientY + 14; if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 12; if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 12; tip.style.left = Math.max(4, x) + 'px'; tip.style.top = Math.max(4, y) + 'px'; }
  const hideTip = () => { tip.style.display = 'none'; };
  addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });

  function spec(xk, yk) {
    const g = D[A.geo];
    return { method: S.method, w: S.weight ? g.pop : null, groups: (S.fe && A.geo === 'county') ? g.st : null, controls: S.controls.filter(k => k !== xk && k !== yk).map(k => sv(k)) };
  }
  const adjustedOn = () => S.controls.length > 0 || (S.fe && A.geo === 'county') || S.method === 'spearman' || S.weight;
  const shortName = k => VAR.get(k).short || VAR.get(k).label.toLowerCase();

  // ------------------------------------------------------------ compare two measures
  function renderPair() {
    const g = D[A.geo], mx = VAR.get(S.x), my = VAR.get(S.y), X = sv(S.x), Y = sv(S.y);
    const ctl = S.controls.filter(k => k !== S.x && k !== S.y), fe = S.fe && A.geo === 'county';
    const steps = [{ label: 'Simple correlation', o: {} }]; let o = {};
    if (S.weight) { o = { ...o, w: g.pop }; steps.push({ label: 'Weighted by population', o }); }
    if (S.method === 'spearman') { o = { ...o, method: 'spearman' }; steps.push({ label: 'Using ranks', o }); }
    if (fe) { o = { ...o, groups: g.st }; steps.push({ label: 'Within states', o }); }
    if (ctl.length) { o = { ...o, controls: ctl.map(k => sv(k)) }; steps.push({ label: 'Holding constant ' + ctl.map(shortName).join(', '), o }); }
    steps.forEach(s => { s.res = Stats.corr(X, Y, s.o); });
    const fin = steps[steps.length - 1], R = fin.res;
    const ci = isFinite(R.r) ? Stats.bootCI(X, Y, fin.o, A.geo === 'county' ? g.st : g.ids) : null;

    $('#sc-h').textContent = `${mx.label} compared with ${my.label}`;
    $('#r-big').textContent = fr(R.r);
    $('#r-ci').textContent = isFinite(R.r) ? `${ci ? `Likely range ${fr(ci[0])} to ${fr(ci[1])}. ` : ''}Based on ${d3.format(',')(R.n)} ${A.placeWord(R.n)} that have both measures.` : `Too few ${A.placeWord()} have both measures under these settings.`;
    const str = a => a < 0.1 ? 'no meaningful' : a < 0.3 ? 'a weak' : a < 0.5 ? 'a moderate' : a < 0.7 ? 'a strong' : 'a very strong';
    const r0 = steps[0].res.r;
    let words = isFinite(r0) ? `On the surface there is ${str(Math.abs(r0))} ${Math.abs(r0) < 0.1 ? '' : (r0 > 0 ? 'positive ' : 'negative ')}link (${fr(r0)}).` : '';
    if (steps.length > 1 && isFinite(R.r) && isFinite(r0)) {
      const flip = Math.sign(R.r) !== Math.sign(r0) && Math.abs(R.r) >= 0.1 && Math.abs(r0) >= 0.1;
      words += flip ? ` With the settings on the left, the direction flips to ${fr(R.r)}.` : Math.abs(R.r) < Math.abs(r0) - 0.05 ? ` With the settings on the left, it shrinks to ${fr(R.r)}.` : Math.abs(R.r) > Math.abs(r0) + 0.05 ? ` With the settings on the left, it grows to ${fr(R.r)}.` : ` It holds at ${fr(R.r)} with the settings on the left.`;
    }
    const dropped = S.controls.filter(k => k === S.x || k === S.y);
    if (dropped.length) words += ` ${VAR.get(dropped[0]).label} is one of the two measures, so it is not held constant.`;
    $('#r-words').textContent = words;
    $('#ladder').innerHTML = steps.map((s, j) => {
      const r = s.res.r, last = j === steps.length - 1;
      const bar = isFinite(r) ? `<i style="left:${r >= 0 ? 50 : 50 + r * 50}%;width:${Math.abs(r) * 50}%;background:${r >= 0 ? '#1f5fa8' : '#b3261e'}"></i>` : '';
      const wh = last && ci ? `<u style="left:${50 + ci[0] * 50}%;width:${(ci[1] - ci[0]) * 50}%"></u>` : '';
      return `<span class="${last ? 'fin' : ''}">${esc(s.label)}</span><span class="lt" aria-hidden="true">${bar}${wh}</span><span class="v ${last ? 'fin' : ''}">${fr(r)}</span>`;
    }).join('');

    const svg = d3.select('#scatter'); svg.selectAll('*').remove();
    const box = svg.node().getBoundingClientRect(), W = Math.max(320, box.width), H = Math.max(300, box.height), M = { l: 68, r: 18, t: 16, b: 54 };
    svg.attr('viewBox', `0 0 ${W} ${H}`).attr('aria-label', `Scatterplot of ${mx.label} against ${my.label}. ${words}`);
    const adj = S.plot === 'adj' && steps.length > 1 && isFinite(R.r), P = isFinite(R.r) ? R : steps[0].res;
    if (!P.keep) { svg.append('text').attr('x', W / 2).attr('y', H / 2).attr('text-anchor', 'middle').attr('fill', '#1b1b1b').text('Not enough places have both measures.'); $('#outliers').innerHTML = ''; return renderSel(); }
    const px = adj ? P.rx : P.x0, py = adj ? P.ry : P.y0, n = P.keep.length;
    const pad = e => { const d = (e[1] - e[0]) * 0.04 || 1; return [e[0] - d, e[1] + d]; };
    const xs = d3.scaleLinear().domain(pad(d3.extent(px))).range([M.l, W - M.r]), ys = d3.scaleLinear().domain(pad(d3.extent(py))).range([H - M.b, M.t]);
    const tf = m => v => adj ? d3.format('.2~f')(v) : m.log ? d3.format('~s')(Math.pow(10, v)) : (m.unit === '$' && m.dec === 0 ? '$' + d3.format('~s')(v) : d3.format('~g')(+v.toFixed(4)));
    svg.append('g').attr('class', 'grid').selectAll('line').data(ys.ticks(6)).join('line').attr('x1', M.l).attr('x2', W - M.r).attr('y1', ys).attr('y2', ys);
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - M.b})`).call(d3.axisBottom(xs).ticks(W < 520 ? 4 : 7).tickFormat(tf(mx)).tickSizeOuter(0));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${M.l},0)`).call(d3.axisLeft(ys).ticks(6).tickFormat(tf(my)).tickSizeOuter(0));
    const ax = m => { const t = m.label + (adj ? ', adjusted' : (m.unit && m.unit !== '/100' ? ` (${m.unit})` : '')); const max = Math.floor((W - 100) / 8); return t.length > max ? t.slice(0, max - 1) + '…' : t; };
    svg.append('text').attr('class', 'axl').attr('x', (M.l + W - M.r) / 2).attr('y', H - 10).attr('text-anchor', 'middle').text(ax(mx));
    svg.append('text').attr('class', 'axl').attr('transform', `translate(16,${(M.t + H - M.b) / 2}) rotate(-90)`).attr('text-anchor', 'middle').text(ax(my));
    svg.append('clipPath').attr('id', 'clip').append('rect').attr('x', M.l).attr('y', M.t).attr('width', W - M.l - M.r).attr('height', H - M.t - M.b);
    const maxPop = d3.max(g.pop), rad = i => A.geo === 'state' ? 5 + 14 * Math.sqrt(g.pop[i] / maxPop) : Math.max(2, 17 * Math.sqrt(g.pop[i] / maxPop));
    const order = d3.range(n).sort((a, b) => g.pop[P.keep[b]] - g.pop[P.keep[a]]);
    const dots = svg.append('g').attr('clip-path', 'url(#clip)').selectAll('circle').data(order).join('circle')
      .attr('cx', j => xs(px[j])).attr('cy', j => ys(py[j])).attr('r', j => rad(P.keep[j])).attr('class', j => g.ids[P.keep[j]] === S.sel ? 'sel' : null)
      .on('pointermove', (e, j) => { const i = P.keep[j]; showTip(e, `<b>${esc(A.placeName(i))}</b>${esc(mx.label)}: ${fmt(g.v[S.x][i], mx)}<br>${esc(my.label)}: ${fmt(g.v[S.y][i], my)}`); })
      .on('pointerleave', hideTip).on('click', (e, j) => { S.sel = g.ids[P.keep[j]]; render(); A.announce(`${A.placeName(P.keep[j], true)} selected.`); });
    dots.filter('.sel').raise();
    const line = Stats.fitLine(px, py, P.w), [d0, d1] = xs.domain();
    svg.append('line').attr('class', 'fit').attr('clip-path', 'url(#clip)').attr('x1', xs(d0)).attr('x2', xs(d1)).attr('y1', ys(line.a + line.b * d0)).attr('y2', ys(line.a + line.b * d1));
    const medPop = d3.median(P.keep, i => g.pop[i]) || 0, res = [];
    for (let j = 0; j < n; j++) if (g.pop[P.keep[j]] >= medPop) res.push([P.keep[j], py[j] - (line.a + line.b * px[j])]);
    res.sort((a, b) => b[1] - a[1]);
    const ob = ([i]) => `<li><button type="button" class="linkbtn" data-id="${g.ids[i]}">${esc(A.placeName(i))}</button></li>`;
    $('#outliers').innerHTML = `<div><h4 style="margin:0">Higher than expected</h4><ul style="list-style:none;padding:0">${res.slice(0, 4).map(ob).join('')}</ul></div><div><h4 style="margin:0">Lower than expected</h4><ul style="list-style:none;padding:0">${res.slice(-4).reverse().map(ob).join('')}</ul></div>`;
    renderSel();
  }
  function renderSel() {
    const g = D[A.geo], i = g.idx.get(S.sel), mx = VAR.get(S.x), my = VAR.get(S.y);
    $('#sel-card').innerHTML = i == null ? `<h3>No place highlighted</h3><p>Click a dot, or choose a name under “Places off the pattern”.</p>` :
      `<h3>Highlighted: ${esc(A.placeName(i, true))}</h3><p>${esc(mx.label)}: <b>${fmt(g.v[S.x][i], mx)}</b><br>${esc(my.label)}: <b>${fmt(g.v[S.y][i], my)}</b></p>`;
  }

  // ------------------------------------------------------------ every comparison
  const mCache = new Map();
  function matrixData() {
    const rows = CAT.vars.filter(v => v.kind === 'wisdom'), cols = CAT.vars.filter(v => S.mcols === 'wisdom' ? v.kind === 'wisdom' : v.kind !== 'wisdom');
    const key = JSON.stringify([A.geo, S.mcols, S.method, S.weight, S.fe, S.controls, CAT.vars.length]);
    if (!mCache.has(key)) {
      const cells = [];
      for (const r of rows) for (const c of cols) {
        if (r.key === c.key) { cells.push({ r, c, simple: NaN, adj: NaN, n: 0, self: true }); continue; }
        const a = Stats.corr(sv(r.key), sv(c.key), {}), b = Stats.corr(sv(r.key), sv(c.key), spec(r.key, c.key));
        cells.push({ r, c, simple: a.r, adj: b.r, n: b.n });
      }
      mCache.set(key, cells);
    }
    return { rows, cols, cells: mCache.get(key) };
  }
  function renderGrid() {
    const { rows, cols, cells } = matrixData(), mode = S.mmode, nc = cols.length;
    const groups = []; cols.forEach(c => { const g = groups[groups.length - 1]; if (g && g.id === c.group) g.n++; else groups.push({ id: c.group, n: 1 }); });
    const gs = new Set(); let at = 0; groups.forEach(g => { gs.add(at); at += g.n; });
    const cr = r => (r < 0 ? '−' : '') + (Math.abs(r) >= 0.995 ? '1.0' : Math.abs(r).toFixed(2).slice(1));
    let h = `<table class="mx"><caption class="sr-only">${mode === 'adj' ? 'Adjusted' : 'Simple'} correlation between each survey question (rows) and each ${S.mcols === 'wisdom' ? 'survey question' : 'outside measure'} (columns)</caption><thead><tr><td></td>${groups.map(g => `<th class="g" scope="colgroup" colspan="${g.n}">${esc(GROUP.get(g.id).label)}</th>`).join('')}</tr><tr><td></td>${cols.map((c, j) => `<th scope="col" class="c${gs.has(j) ? ' gs' : ''}"><span>${esc(c.label)}</span></th>`).join('')}</tr></thead><tbody>`;
    rows.forEach((r, ri) => {
      h += `<tr><th scope="row">${esc(r.label)}</th>`;
      cols.forEach((c, j) => {
        const d = cells[ri * nc + j], v = d[mode], cls = gs.has(j) ? ' gs' : '';
        if (d.self) h += `<td class="na${cls}"></td>`;
        else if (!isFinite(v) || d.n < 30) h += `<td class="na${cls}" data-i="${ri * nc + j}"><span aria-hidden="true">·</span><span class="sr-only">too few places</span></td>`;
        else { const bg = rColor(v); h += `<td class="${cls.trim()}" data-i="${ri * nc + j}" style="background:${bg};color:${textOn(bg)}">${cr(v)}</td>`; }
      });
      h += '</tr>';
    });
    $('#matrix-wrap').innerHTML = h + '</tbody></table>';
    const use = cells.filter(d => !d.self && d.n >= 30 && isFinite(d.simple) && isFinite(d.adj) && !S.controls.includes(d.c.key) && !S.controls.includes(d.r.key));
    const m0 = d3.median(use, d => Math.abs(d.simple)), m1 = d3.median(use, d => Math.abs(d.adj)), s0 = use.filter(d => Math.abs(d.simple) >= 0.3).length, s1 = use.filter(d => Math.abs(d.adj) >= 0.3).length;
    $('#finding').innerHTML = S.mcols === 'wisdom'
      ? `The 25 survey questions rise and fall together across ${A.placeWord()}: a typical pair correlates at <b>${m0.toFixed(2)}</b>. They behave like one underlying attitude, not 25 separate signals.`
      : `Across ${d3.format(',')(use.length)} pairs of a survey question and an outside measure, the typical link is <b>${m0.toFixed(2)}</b>, and ${s0} pairs reach 0.30. ${adjustedOn() ? `With the settings on the left${S.controls.length ? ' (holding constant ' + S.controls.map(shortName).join(', ') + ')' : ''}, the typical link is <b>${m1.toFixed(2)}</b> and ${s1} pairs reach 0.30.` : ''}`;
  }

  // ------------------------------------------------------------ shared
  function render() {
    A.segSync($('#geo'), A.geo); A.segSync($('#view'), S.view); A.segSync($('#method'), S.method); A.segSync($('#plotmode'), S.plot); A.segSync($('#mmode'), S.mmode); A.segSync($('#mcols'), S.mcols);
    $('#opt-weight').checked = S.weight; $('#opt-fe').checked = S.fe; $('#opt-fe').disabled = A.geo === 'state';
    document.querySelectorAll('#controls input').forEach(i => { i.checked = S.controls.includes(i.value); });
    $('#xvar').value = S.x; $('#yvar').value = S.y;
    $('#pair').hidden = S.view !== 'pair'; $('#grid').hidden = S.view !== 'grid'; $('#pick').hidden = S.view !== 'pair';
    hideTip();
    if (S.view === 'pair') renderPair(); else renderGrid();
  }
  function seg(id, key, after) { $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S[key] = b.dataset.v; if (after) after(); render(); }); }
  function addUserData(text, fname) {
    const rows = d3.csvParse(text); if (!rows.length) throw new Error('That file has no rows.');
    const idc = rows.columns.find(c => ['fips', 'geoid', 'county_fips', 'countyfips', 'fips_code'].includes(c.toLowerCase().trim()));
    if (!idc) throw new Error('No county FIPS column found. Name it fips, geoid or county_fips.');
    const g = D.county, added = [];
    if (!GROUP.has('user')) { const gr = { id: 'user', kind: 'outside', label: 'Your data' }; CAT.groups.push(gr); GROUP.set('user', gr); }
    for (const c of rows.columns) {
      if (c === idc) continue;
      const a = new Float64Array(g.n).fill(NaN); let hit = 0;
      for (const r of rows) { const i = g.idx.get(String(r[idc]).trim().padStart(5, '0')), v = r[c] === '' ? NaN : +r[c]; if (i != null && isFinite(v)) { a[i] = v; hit++; } }
      if (hit < 30) continue;
      const key = 'user_' + c.replace(/\W+/g, '_') + '_' + CAT.vars.length, meta = { key, label: c, group: 'user', unit: '', dec: 2, src: 'user', desc: `From ${fname}.`, kind: 'outside', n: hit };
      g.v[key] = a; g.cache.clear();
      const s = D.state, sa = new Float64Array(s.n).fill(NaN), num = new Float64Array(s.n), den = new Float64Array(s.n);
      for (let i = 0; i < g.n; i++) if (isFinite(a[i]) && g.pop[i] > 0) { const j = s.byAbbr.get(g.st[i]); num[j] += a[i] * g.pop[i]; den[j] += g.pop[i]; }
      for (let j = 0; j < s.n; j++) if (den[j] > 0) sa[j] = num[j] / den[j];
      s.v[key] = sa; s.cache.clear(); CAT.vars.push(meta); VAR.set(key, meta); added.push(c);
    }
    if (!added.length) throw new Error('No numeric column matched at least 30 counties.');
    A.fillSelect($('#xvar'), S.x); A.fillSelect($('#yvar'), S.y); S.y = CAT.vars[CAT.vars.length - 1].key; S.view = 'pair'; render();
    return `Added ${added.length} measure${added.length > 1 ? 's' : ''}: ${added.join(', ')}. Find ${added.length > 1 ? 'them' : 'it'} under “Your data” in the lists above.`;
  }

  A.fillSelect($('#xvar'), S.x); A.fillSelect($('#yvar'), S.y);
  $('#controls').innerHTML = CAT.controls.map(k => `<label class="chk"><input type="checkbox" id="ctl-${k}" value="${k}"><span>${esc(VAR.get(k).label)}</span></label>`).join('');
  $('#geo').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.v === A.geo) return; const from = D[A.geo], i = from.idx.get(S.sel);
    if (b.dataset.v === 'state') S.sel = i != null ? S.sel.slice(0, 2) : null; else { const st = i != null ? from.st[i] : null; let best = null; if (st) for (let j = 0; j < D.county.n; j++) if (D.county.st[j] === st && (best == null || D.county.pop[j] > D.county.pop[best])) best = j; S.sel = best != null ? D.county.ids[best] : null; }
    A.geo = b.dataset.v; render(); });
  seg('#view', 'view', () => { history.replaceState(null, '', S.view === 'grid' ? '#grid' : '#pair'); }); seg('#method', 'method'); seg('#plotmode', 'plot'); seg('#mmode', 'mmode'); seg('#mcols', 'mcols');
  $('#xvar').addEventListener('change', e => { S.x = e.target.value; render(); });
  $('#yvar').addEventListener('change', e => { S.y = e.target.value; render(); });
  $('#swap').addEventListener('click', () => { [S.x, S.y] = [S.y, S.x]; render(); });
  $('#opt-weight').addEventListener('change', e => { S.weight = e.target.checked; render(); });
  $('#opt-fe').addEventListener('change', e => { S.fe = e.target.checked; render(); });
  $('#controls').addEventListener('change', e => { const v = e.target.value; S.controls = CAT.controls.filter(k => k === v ? e.target.checked : S.controls.includes(k)); render(); });
  $('#outliers').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) { S.sel = b.dataset.id; render(); A.announce(`${b.textContent} highlighted.`); } });
  $('#copy-pair').addEventListener('click', e => { const g = D[A.geo]; A.copyText(['fips,name,state,population,' + A.csvCell(VAR.get(S.x).label) + ',' + A.csvCell(VAR.get(S.y).label), ...d3.range(g.n).map(i => [g.ids[i], g.name[i], g.st[i], isFinite(g.pop[i]) ? g.pop[i] : '', isFinite(g.v[S.x][i]) ? g.v[S.x][i] : '', isFinite(g.v[S.y][i]) ? g.v[S.y][i] : ''].map(A.csvCell).join(','))].join('\n'), e.target); });
  const mw = $('#matrix-wrap');
  mw.addEventListener('pointermove', e => { const td = e.target.closest('td[data-i]'); if (!td) return hideTip(); const d = matrixData().cells[+td.dataset.i]; showTip(e, `<b>${esc(d.r.label)}</b>with ${esc(d.c.label)}<br>Simple ${fr(d.simple)} · Adjusted ${fr(d.adj)}<br>${d3.format(',')(d.n)} ${A.placeWord(d.n)}${d.n < 30 ? ', too few to show' : ''}`); });
  mw.addEventListener('pointerleave', hideTip);
  mw.addEventListener('click', e => { const td = e.target.closest('td[data-i]'); if (!td) return; const d = matrixData().cells[+td.dataset.i]; S.x = d.r.key; S.y = d.c.key; S.view = 'pair'; history.replaceState(null, '', '#pair'); render(); $('#sc-h').scrollIntoView({ block: 'start' }); A.announce(`Now comparing ${d.r.label} with ${d.c.label}.`); });
  $('#userfile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; let msg; try { msg = addUserData(await f.text(), f.name); } catch (err) { msg = err.message; } $('#userfile-msg').textContent = msg; });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (S.view === 'pair') render(); }, 150); });
  $('#loading').remove(); $('#app').hidden = false; render();
})();
