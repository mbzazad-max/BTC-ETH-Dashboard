/* "D Trend Line" tab (owner, 3 Dec 2026): the Stocks dashboard's trend-line tab (repo ASX build/ui/trend.js) for every asset
   on this dashboard, on 4H, daily and weekly. Draws public/trend/<id>.json (build/trend.js -> build/trendlines.js): live
   3-touch trend lines, buy / sell zones from them, bull and bear flags, and the backtest record of each line event against
   chance. A row of asset buttons picks any of the 14 assets; it starts on the coin picked in the top switch.
   The page calls window.__trend() when the tab is shown (tools/page.js edit 12). Read-only; rebuilt with the dashboard. */
(function () {
  'use strict';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = (s) => { if (!s) return '—'; const d = new Date(s.length > 10 ? s + ':00Z' : s + 'T00:00:00Z'); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + (s.length > 10 ? ' ' + s.slice(11, 16) + ' UTC' : ''); };
  // short form for the live-line table: "16 Nov 12:00" (4H) / "6 Feb 2026"
  const ds = (s) => { if (!s) return '—'; const d = new Date(s.length > 10 ? s + ':00Z' : s + 'T00:00:00Z'); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + (s.length > 10 ? ' ' + s.slice(11, 16) : ' ' + d.getUTCFullYear()); };
  const HASH0 = location.hash || '';   // the page rewrites the hash when a tab opens, so a #trend-<asset> link is read at load
  let U = '$';
  // prices: coins in $ (6 significant digits under $1, cents under $1,000), USDT.D in %, TOTAL2ES as $…B / $…T, S&P 500 in points
  const num = (v) => { const a = Math.abs(v); return a >= 1000 ? Math.round(v).toLocaleString('en-US') : a >= 1 ? v.toFixed(2) : (+v.toPrecision(4)).toString(); };
  const f = (v) => { if (v == null) return '—'; v = +v;
    if (U === '%') return v.toFixed(2) + '%';
    if (U === 'cap') return v >= 1e12 ? '$' + (v / 1e12).toFixed(3) + 'T' : '$' + (v / 1e9).toFixed(1) + 'B';
    if (U === 'pts') return Math.round(v).toLocaleString('en-US');
    return '$' + num(v); };
  const ax = (v) => (U === '%' ? v.toFixed(2) + '%' : U === 'cap' ? (v >= 1e12 ? (v / 1e12).toFixed(2) + 'T' : (v / 1e9).toFixed(1) + 'B') : U === 'pts' ? Math.round(v).toLocaleString('en-US') : '$' + num(v));
  const sp = (v) => (v == null ? '—' : `<span class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${v > 0 ? '+' : ''}${(+v).toFixed(1)}%</span>`);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const card = (title) => { const c = el('div', 'br-card'); c.append(el('h2', null, title)); return c; };
  function table(head, rows) {
    const t = el('table'); t.append(el('thead', null, '<tr>' + head.map((h) => `<th>${h}</th>`).join('') + '</tr>'));
    const b = el('tbody'); rows.forEach((r) => b.append(el('tr', null, r.map((c) => `<td>${c}</td>`).join('')))); t.append(b);
    const w = el('div'); w.style.overflowX = 'auto'; w.append(t); return w;
  }
  const TFS = [['h4', '4H'], ['daily', 'Daily'], ['weekly', 'Weekly']];
  const tfs = (T) => TFS.filter(([k]) => T[k]);
  const unitBar = (tf) => (tf === 'h4' ? '4H bar' : tf === 'daily' ? 'day' : 'week');

  // verdict on one record: better / about / worse than chance, both halves must agree for "better"/"worse" (same as Stocks)
  function verdict(R) {
    const a = R.all; if (!a || a.n < 20) return { k: 'few', txt: 'Too few cases' };
    const same = () => R.early.n >= 8 && R.late.n >= 8 && Math.sign(R.early.edge) === Math.sign(R.late.edge);
    const robust = (sg) => !R.signs || R.signs.every((x) => x === sg);   // keeps its direction with other settings
    if (a.edge >= 5 && same()) return robust(1) ? { k: 'good', txt: 'Better than chance' } : { k: 'flat', txt: 'About chance (not robust)' };
    if (a.edge <= -5 && same()) return robust(-1) ? { k: 'bad', txt: 'Worse than chance' } : { k: 'flat', txt: 'About chance (not robust)' };
    return { k: 'flat', txt: 'About chance' };
  }
  // "Use it as" wording; for USDT.D (inverse) the line events read the other way for crypto
  const EV = (inv, NM = 'USDT.D') => [
    ['support_hold', 'Price touches a support line', 'it bounced {m} before closing below the line', inv
      ? { good: `${NM} support held: crypto usually dipped (trim zone for coins).`, flat: 'About chance.', bad: `${NM} support touches were no signal.`, few: '' }
      : { good: 'A real buy zone.', flat: 'No better than any bar: not a buy signal on its own.', bad: 'Bounces were rarer than on an ordinary bar: do not buy just because it touches.', few: '' }],
    ['resistance_hold', 'Price touches a resistance line', 'it fell {m} before closing above the line', inv
      ? { good: `${NM} resistance held: crypto usually bounced (buy area for coins).`, flat: 'About chance.', bad: 'Not a turning point.', few: '' }
      : { good: 'A real sell / trim zone.', flat: 'About chance: a soft sell zone at best.', bad: 'Not a sell zone.', few: '' }],
    ['support_break', 'Close below a support line', 'it fell another {m} before closing back above', inv
      ? { good: `A ${NM} support break tended to run: crypto risk-on.`, flat: 'About chance.', bad: 'Breaks below support often reversed.', few: '' }
      : { good: 'A real warning: a broken support line tends to keep falling.', flat: 'About chance.', bad: 'Breaks below support often reversed.', few: '' }],
    ['resistance_break', 'Close above a resistance line', 'it rose another {m} before closing back below', inv
      ? { good: `A ${NM} breakout tended to run: crypto risk-off.`, flat: 'About chance.', bad: `${NM} breakouts mostly failed.`, few: '' }
      : { good: 'Breakouts followed through: worth acting on.', flat: 'About chance.', bad: 'Breakouts mostly failed: do not chase them.', few: '' }],
    ['bull_flag', 'Bull flag breakout', 'it reached the flag target (pole height) before the flag low', { good: 'Worth acting on.', flat: 'About chance.', bad: 'Failed more than chance.', few: 'Too rare to judge here.' }],
    ['bear_flag', 'Bear flag breakdown', 'it reached the flag target before the flag high', { good: 'Worth acting on.', flat: 'About chance.', bad: 'Failed more than chance.', few: 'Too rare to judge here.' }],
  ];
  const col = (k) => (k === 'good' ? 'var(--up)' : k === 'bad' ? 'var(--down,#c0392b)' : 'var(--muted)');
  const mv = (T, tf) => +(T[tf].params.move * 100).toFixed(1) + '%';

  function recordCard(name, T) {
    const c = card(`D Trend Line <span style="font-weight:400;color:var(--muted);font-size:13px">(what has worked on ${name})</span>`);
    c.append(el('p', 'note', `Every trend line here is drawn by fixed rules at the time (no hindsight) and every event is compared with <b>chance</b>: how often an ordinary bar with the same target and stop would have worked. Daily data ${dd(T.first)} to ${dd(T.last_day)} (halves split ${dd(T.half)})${T.h4 ? `; 4H from ${dd(T.h4.first)} (halves split ${dd(T.h4.half)})` : ''}. Each half is checked separately.`));
    const rows = [], cols = tfs(T);
    for (const [key, label, what, use] of EV(T.inverse, T.name)) {
      const cell = (tf) => { const R = T[tf].record[key], v = verdict(R), a = R.all;
        return `${a.n ? `${a.rate}% <span class="note">vs ${a.base}%</span>` : '—'}<br><span style="color:${col(v.k)};font-weight:500">${v.txt}</span><br><span class="note">${a.n} cases · halves ${R.early.edge != null ? (R.early.edge > 0 ? '+' : '') + R.early.edge : '—'}/${R.late.edge != null ? (R.late.edge > 0 ? '+' : '') + R.late.edge : '—'}</span>`; };
      const ks = cols.map(([tf]) => verdict(T[tf].record[key]).k);
      const k = ks.includes('good') ? 'good' : ks.every((x) => x === 'few') ? 'few' : ks.includes('bad') ? 'bad' : 'flat';
      const sizes = cols.map(([tf, lab]) => `${mv(T, tf)} ${lab}`).join(' / ');
      rows.push([`<b>${label}</b><br><span class="note">worked = ${what.replace('{m}', sizes)}</span>`, ...cols.map(([tf]) => cell(tf)), use[k] || '']);
    }
    c.append(table(['Event', ...cols.map(([, lab], i) => (i ? lab : lab + ': worked vs chance')), 'Use it as'], rows));
    const sum = summary(name, T);
    if (sum) c.append(el('p', null, sum));
    return c;
  }
  function summary(name, T) {
    const V = (k) => tfs(T).map(([tf, lab]) => [lab, verdict(T[tf].record[k]).k]);
    const where = (k, v) => V(k).filter((x) => x[1] === v).map((x) => x[0]);
    const out = [];
    const sbG = where('support_break', 'good'), rbB = where('resistance_break', 'bad'), rbG = where('resistance_break', 'good'), shG = where('support_hold', 'good'), shB = where('support_hold', 'bad'), rhG = where('resistance_hold', 'good');
    if (T.inverse) {
      out.push(`<b>${T.name} reads the other way for crypto:</b> ${T.name} up = money parked in stablecoins (crypto down).`);
      if (sbG.length) out.push(`A close below a ${T.name} support line ran further (${sbG.join(', ')}): a risk-on sign for coins.`);
      if (rbG.length) out.push(`A close above a ${T.name} resistance line ran further (${rbG.join(', ')}): a risk-off sign for coins.`);
      if (!sbG.length && !rbG.length) out.push(`No ${T.name} line event beat chance in a robust way: use its lines as context, not as a signal.`);
      return out.join(' ');
    }
    if (sbG.length) out.push(`<b>Most useful:</b> a close below a support line was a real warning on ${name} (${sbG.join(', ')}).`);
    if (rbG.length) out.push(`Breakouts above resistance lines followed through (${rbG.join(', ')}).`);
    if (rbB.length) out.push(`Breakouts above resistance lines mostly failed (${rbB.join(', ')}): don't chase them.`);
    if (shG.length) out.push(`Support-line touches beat chance (${shG.join(', ')}): a real buy zone there.`);
    else out.push(`Support lines alone were <b>not</b> a reliable buy zone${shB.length ? ` (worse than chance on ${shB.join(', ')})` : ''}: use a support line as the place to look, and buy on ${T.group === 'Metals' ? "the Metal dashboard's signals" : "the Trade plan's spot checklist and the cycle tab's bottom watch"}, not on the touch.`);
    if (rhG.length) out.push(`Resistance lines held better than chance (${rhG.join(', ')}): a fair place to trim.`);
    return out.join(' ');
  }

  function chart(name, A) {
    // drawn at the screen's real width (1 unit = 1 px), so text stays 11px on any screen (owner, 3 Dec 2026: font was too big on desktop)
    const cw = (document.getElementById('trend-root') || {}).clientWidth || 800;
    const W = Math.max(320, cw - 34), H = Math.round(Math.max(240, Math.min(400, W * 0.32))), L = 8, R = 82, Tp = 10, B = 22;
    const C = A.chart, n = C.length + A.ext;
    let lo = Math.min(...C.map((r) => r[3])), hi = Math.max(...C.map((r) => r[2]));
    for (const ln of A.live) for (const p of ln.pts) { lo = Math.min(lo, Math.max(p[1], lo * 0.85)); hi = Math.max(hi, Math.min(p[1], hi * 1.15)); }
    const pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    const x = (i) => L + (i / (n - 1)) * (W - L - R), y = (v) => Tp + (1 - (v - lo) / (hi - lo)) * (H - Tp - B);
    const id = 'clip' + Math.random().toString(36).slice(2, 7);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${name} ${A.tf} closes with live trend lines" style="display:block;font:12px var(--mono,monospace)"><defs><clipPath id="${id}"><rect x="${L}" y="${Tp}" width="${W - L - R}" height="${H - Tp - B}"/></clipPath></defs>`;
    // value tags (owner, 3 Dec 2026): the current close next to the dot, and each line's value where the line ends (right edge)
    const lc0 = C[C.length - 1], tags = [{ v: lc0[1], y: y(lc0[1]), c: 'var(--ink,#111)', fg: 'var(--bg,#fff)', main: true }];
    for (const ln of A.live) { const q = ln.pts[1]; if (q[1] >= lo && q[1] <= hi) tags.push({ v: ln.now, y: y(q[1]), c: ln.kind === 'support' ? 'var(--up,#1a7f37)' : 'var(--down,#c0392b)', fg: '#fff' }); }
    tags.sort((a, b) => a.y - b.y);
    for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < 14) tags[i].y = tags[i - 1].y + 14;   // keep them apart
    const maxY = H - 9; if (tags.length && tags[tags.length - 1].y > maxY) { tags[tags.length - 1].y = maxY; for (let i = tags.length - 2; i >= 0; i--) tags[i].y = Math.min(tags[i].y, tags[i + 1].y - 14); }
    const minY = 9; if (tags.length && tags[0].y < minY) { tags[0].y = minY; for (let i = 1; i < tags.length; i++) tags[i].y = Math.max(tags[i].y, tags[i - 1].y + 14); }
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, gy = y(v), near = tags.some((t) => Math.abs(t.y - gy) < 13);
      s += `<line x1="${L}" x2="${W - R}" y1="${gy}" y2="${gy}" stroke="currentColor" stroke-opacity=".08"/>` + (near ? '' : `<text x="${W - R + 6}" y="${gy + 4}" fill="currentColor" fill-opacity=".45">${ax(v)}</text>`); }
    const marks = []; let lastM = '';
    C.forEach((r, i) => {
      if (A.tf === 'h4') { const dm = +r[0].slice(8, 10), k = r[0].slice(0, 10); if (k !== lastM && i > 0 && (W < 600 ? dm === 1 || dm === 16 : dm === 1 || dm === 11 || dm === 21)) marks.push([i, dm + ' ' + MON[+r[0].slice(5, 7) - 1]]); lastM = k; return; }
      const m = r[0].slice(0, A.tf === 'daily' ? 7 : 4); if (m !== lastM && i > 0 && (A.tf === 'daily' ? +r[0].slice(5, 7) % 3 === 1 : true)) marks.push([i, A.tf === 'daily' ? MON[+r[0].slice(5, 7) - 1] + ' ' + r[0].slice(2, 4) : r[0].slice(0, 4)]); lastM = m; });
    marks.forEach(([i, t]) => { s += `<text x="${x(i)}" y="${H - 6}" fill="currentColor" fill-opacity=".55" text-anchor="middle">${t}</text>`; });
    s += `<g clip-path="url(#${id})">`;
    for (const ln of A.live) {
      const c = ln.kind === 'support' ? 'var(--up,#1a7f37)' : 'var(--down,#c0392b)';
      const [p, q] = ln.pts, tol = A.params.tol;
      s += `<polygon points="${x(p[0])},${y(p[1] * (1 + tol))} ${x(q[0])},${y(q[1] * (1 + tol))} ${x(q[0])},${y(q[1] * (1 - tol))} ${x(p[0])},${y(p[1] * (1 - tol))}" fill="${c}" fill-opacity=".10"/>`;
      s += `<line x1="${x(p[0])}" y1="${y(p[1])}" x2="${x(q[0])}" y2="${y(q[1])}" stroke="${c}" stroke-width="1.6"/>`;
    }
    s += `<polyline fill="none" stroke="currentColor" stroke-width="1.3" points="${C.map((r, i) => `${x(i).toFixed(1)},${y(r[1]).toFixed(1)}`).join(' ')}"/>`;
    const lc = C[C.length - 1]; s += `<circle cx="${x(C.length - 1)}" cy="${y(lc[1])}" r="3" fill="currentColor"/>`;
    s += '</g>';
    // a dotted lead from the dot to its tag, then the tags in the gutter
    s += `<line x1="${x(C.length - 1) + 4}" x2="${W - R + 2}" y1="${y(lc[1])}" y2="${tags.find((t) => t.main).y}" stroke="currentColor" stroke-opacity=".45" stroke-dasharray="2 3"/>`;
    for (const t of tags) s += `<rect x="${W - R + 2}" y="${t.y - 7.5}" width="${R - 4}" height="15" rx="3" fill="${t.c}"/><text x="${W - R + 5}" y="${t.y + 4}" fill="${t.fg}" style="font-size:11px;font-weight:${t.main ? 700 : 500}">${ax(t.v)}</text>`;
    s += '</svg>';
    return s;
  }

  function tfCard(name, T, tf, lab) {
    const A = T[tf], span = tf === 'h4' ? 'last 60 days' : tf === 'daily' ? 'last year' : 'last five years';
    const c = card(`${lab} trend lines <span style="font-weight:400;color:var(--muted);font-size:13px">(${span})</span>`);
    const last = A.chart[A.chart.length - 1];
    c.append(el('p', 'note', `Close ${f(last[1])} ${tf === 'weekly' ? 'in the week of' : 'on'} ${dd(last[0])} (last closed ${unitBar(tf)}). Green = support line, red = resistance line, each with its ±${+(A.params.tol * 100).toFixed(2)}% zone; only unbroken lines with 3+ touches within ${Math.round(A.params.near)}% of the price are drawn.`));
    const box = el('div'); box.style.color = 'var(--ink)'; box.innerHTML = chart(name, A); c.append(box);
    // FOMC flag (crypto's stand-in for the stocks' earnings / ex-date note): the latest line break came on an FOMC day or the day after
    const lb = A.latest_break, recent = lb && lb.bars_ago <= (tf === 'h4' ? 60 : tf === 'daily' ? 10 : 2);
    if (recent && A.fomc_break) c.append(el('p', 'note', `⚠ The latest break (a close ${lb.kind === 'support' ? 'below a support' : 'above a resistance'} line on ${dd(lb.day)}) came on or right after the FOMC decision of ${dd(A.fomc_break)}: event-day moves can break a line on their own, so wait for one more close to confirm it.`));
    if (!A.live.length) {
      const N = A.none || {}, far = (N.far || []).map((x) => `a ${x.kind} line ${sp(x.pct)} away`).join(' and ');
      c.append(el('p', null, `<b>No trend line near the price right now</b> (within ${Math.round(N.near || 0)}%).` +
        (N.recent_breaks ? ` ${N.recent_breaks} line${N.recent_breaks > 1 ? 's' : ''} broke in the last ${N.recent_window}: the recent move went straight through the old structure.` : '') +
        ` A new line needs three touches, so it takes a while of sideways or trending price to form.` + (far ? ` The nearest unbroken lines are far away (${far}), too far to act on.` : '') +
        ` Until one forms, use the horizontal levels in the Trade plan and the cycle tab's levels to watch.`));
      return c;
    }
    const V = (k) => verdict(A.record[k]), rec = A.record;
    const sup = A.live.filter((l) => l.kind === 'support')[0], res = A.live.filter((l) => l.kind === 'resistance')[0];
    const inv = T.inverse, z = [];
    const sName = inv ? `<b>${T.name} support</b> (a crypto trim zone if it holds)` : '<b>Buy zone</b> (nearest support)';
    const rName = inv ? `<b>${T.name} resistance</b> (a crypto buy area if it holds)` : '<b>Sell / trim zone</b> (nearest resistance)';
    if (sup) z.push([sName, `<b>${f(sup.zone[0])} – ${f(sup.zone[1])}</b>`, sp(sup.pct), `Touches held ${rec.support_hold.all.rate}% vs ${rec.support_hold.all.base}% chance: ${V('support_hold').txt.toLowerCase()}. A <b>close below ${f(sup.zone[0])}</b> breaks it: ${V('support_break').k === 'good' ? 'historically a real ' + (inv ? 'risk-on sign for crypto' : 'warning') : V('support_break').txt.toLowerCase()}.`]);
    if (res) z.push([rName, `<b>${f(res.zone[0])} – ${f(res.zone[1])}</b>`, sp(res.pct), `Touches turned price down ${rec.resistance_hold.all.rate}% vs ${rec.resistance_hold.all.base}% chance: ${V('resistance_hold').txt.toLowerCase()}. A <b>close above ${f(res.zone[1])}</b> breaks it: ${V('resistance_break').k === 'bad' ? 'historically these breakouts mostly failed' : V('resistance_break').k === 'good' ? 'historically these breakouts ' + (inv ? 'ran on (risk-off for crypto)' : 'followed through') : V('resistance_break').txt.toLowerCase()}.`]);
    if (!sup) z.push([sName, '—', '—', `No live support line within ${Math.round(A.params.near)}% below the price right now.`]);
    if (!res) z.push([rName, '—', '—', `No live resistance line within ${Math.round(A.params.near)}% above the price right now.`]);
    c.append(table(['Zone', 'Price', 'From now', 'What the record says'], z));
    c.append(el('p', null, '<b>All live lines</b> (nearest first)'));
    c.append(table(['Line', 'Now', 'From now', 'Touches', 'Slope / month', 'Drawn from'], A.live.map((l) => [l.kind === 'support' ? '<span style="color:var(--up)">Support</span>' : '<span style="color:var(--down,#c0392b)">Resistance</span>', f(l.now), sp(l.pct), l.touches, sp(l.slope_month), `${ds(l.from)} · ${ds(l.p2)} · ${ds(l.p3)}`])));
    return c;
  }

  function flagCard(name, T) {
    const c = card('Bull and bear flags');
    const rows = [];
    for (const [tf, lab] of tfs(T)) for (const fl of T[tf].forming) rows.push([`${fl.side === 'bull' ? 'Bull' : 'Bear'} flag forming · ${lab}`, `Pole ${sp(fl.side === 'bull' ? fl.pole_pct : -fl.pole_pct)} to ${f(fl.pole_top)}; flag since ${dd(fl.flag_from)} (${fl.bars} bars)`, `${fl.side === 'bull' ? 'Close above' : 'Close below'} <b>${f(fl.trigger)}</b> → target ${f(fl.target)}, stop ${f(fl.stop)}`]);
    c.append(el('p', null, rows.length ? '<b>Forming now</b>' : `<b>No flag forming</b> on ${name}'s ${tfs(T).map(([, l]) => l.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' or $1').replace('4h', '4H')} chart right now.`));
    if (rows.length) c.append(table(['Pattern', 'Shape', 'Trigger'], rows));
    const rec = [];
    for (const [tf, lab] of tfs(T)) for (const fl of T[tf].recent_flags.slice(0, 3)) rec.push([`${fl.side === 'bull' ? 'Bull' : 'Bear'} · ${lab}`, dd(fl.day), f(fl.close), `${f(fl.target)} / ${f(fl.stop)}`, fl.result]);
    if (rec.length) { const d = el('details'); d.append(el('summary', 'note', 'Recent flags and how they ended')); d.append(table(['Flag', 'Breakout', 'Close', 'Target / stop', 'Result'], rec)); c.append(d); }
    const p = (tf) => +(T[tf].params.pole * 100).toFixed(1);
    c.append(el('p', 'note', `Flag rules: a pole of ${T.h4 ? p('h4') + '%+ in up to 10 bars (4H), ' : ''}${p('daily')}%+ in up to 10 days (daily) or ${p('weekly')}%+ in up to 8 weeks (weekly), then 4–15 bars (weekly 3–10) drifting sideways or against the pole, retracing at most half of it; breakout = first close beyond the flag. Target = pole height from the breakout; stop = the far side of the flag. Where flags are rare, their record is thin and the tab says so.`));
    return c;
  }

  function methodCard(T) {
    const c = card('How the lines are drawn');
    const p = T.daily.params, w = T.weekly.params, h = T.h4 ? T.h4.params : null, pc = (v) => +(v * 100).toFixed(2) + '%';
    c.append(el('p', 'note', `Same rules as the Stocks dashboard's D Trend Line tab${T.h4 ? ', plus a 4H chart' : ' (daily and weekly only for this asset)'}. Pivot lows / highs = the lowest low / highest high of ${h ? h.k + ' bars (4H), ' : ''}${p.k} days or ${w.k} weeks on each side, known only that many bars later. A line joins two pivots and counts once a <b>third pivot</b> lands on it (within ${h ? pc(h.tol) + ' on 4H, ' : ''}${pc(p.tol)} daily, ${pc(w.tol)} weekly) with no close through it in between. It stays live until a close beyond it by more than that margin, or it is ${h ? Math.round(h.live / (T.bpd || 6)) + ' days (4H), ' : ''}${p.live} days or ${w.live} weeks old. <b>Touch</b> = the low (high) comes within the margin and the close stays on its side; it <b>worked</b> if price then moved ${h ? pc(h.move) + ' (4H, within ' + Math.round(h.horizon / (T.bpd || 6)) + ' days), ' : ''}${pc(p.move)} (daily, within ${p.horizon} days) or ${pc(w.move)} (weekly, within ${w.horizon} weeks) away before closing through the line. <b>Break</b> worked if price moved the same again before closing back across. <b>Chance</b> = the same target and stop from every bar of the history. A verdict only stands if it keeps its direction when the record is re-run with other settings (${T.robust}); otherwise it shows as “about chance (not robust)”. Sizes are scaled to ${T.name}'s weekly volatility (${T.wvol}% vs CBA's ${T.cba_wvol}%, so ×${T.scale} CBA's; 4H uses CBA's daily sizes ×0.4 before scaling).${T.inverse ? ` ${T.name} is the mirror of crypto: its support holding = crypto dipping, its breakout = crypto risk-off.` : ''} Data: ${T.src}. FOMC: a break on an FOMC decision day or the day after is flagged.${T.events_next && (T.events_next.fomc || T.events_next.cpi) ? ` Next: ${[T.events_next.fomc ? 'FOMC ' + dd(T.events_next.fomc.date) : '', T.events_next.cpi ? 'CPI ' + dd(T.events_next.cpi.date) : ''].filter(Boolean).join(', ')}.` : ''} Closed bars only; past record, not a forecast; not financial advice.`));
    return c;
  }

  const CACHE = {};
  const get = (id) => CACHE[id] || (CACHE[id] = fetch('trend/' + id + '.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  let IDX = null, lastCoin = null;
  window.__trend = function () {
    const R = document.getElementById('trend-root'); if (!R) return;
    (IDX || (IDX = fetch('trend/index.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null))).then((I) => {
      if (!I || !I.order) { R.replaceChildren(el('p', 'note', 'Trend data not available yet.')); return; }
      const ids = I.order.map((a) => a.id);
      let bar = R.querySelector('[data-trend-bar]'), body = R.querySelector('[data-trend-body]');
      if (!bar) {
        bar = el('div'); bar.dataset.trendBar = '1'; bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center';
        const groups = {}; I.order.forEach((a) => { (groups[a.group] = groups[a.group] || []).push(a); });
        Object.entries(groups).forEach(([g, list]) => {
          const wrap = el('div', 'br-tabs'); wrap.setAttribute('role', 'tablist'); wrap.setAttribute('aria-label', g); wrap.style.cssText = 'flex-wrap:wrap;align-self:flex-start';
          list.forEach((a) => { const b = el('button', null, a.name); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.trend = a.id; b.onclick = () => pick(a.id); wrap.append(b); });
          bar.append(wrap);
        });
        body = el('div'); body.dataset.trendBody = '1'; body.style.cssText = 'display:flex;flex-direction:column;gap:var(--cds-gap-md)';
        R.replaceChildren(bar, body);
      }
      // start on the coin picked in the top switch; a #trend-<asset> link or the last pick (while the coin is unchanged) wins
      const coin = window.__snap ? String(window.__snap.asset()).toLowerCase() : 'btc';
      let cur = R.dataset.cur || null;
      const h = HASH0.match(/^#trend-([\w.&]+)$/i), hid = h ? h[1].toLowerCase().replace(/[^a-z0-9]/g, '') : null;
      if (hid && ids.includes(hid) && !R.dataset.hashUsed) { cur = hid; R.dataset.hashUsed = '1'; }
      else if (coin !== lastCoin && ids.includes(coin) && lastCoin !== null) cur = coin;
      if (!cur) cur = ids.includes(coin) ? coin : ids[0];
      lastCoin = coin;
      pick(cur);
      function pick(id) {
        R.dataset.cur = id;
        bar.querySelectorAll('[data-trend]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.trend === id)));
        get(id).then((T) => {
          if (R.dataset.cur !== id) return;
          if (!T) { body.replaceChildren(el('p', 'note', 'Trend data for this asset is not available yet.')); return; }
          U = T.unit || '$';
          body.replaceChildren(recordCard(T.name, T), ...tfs(T).map(([tf, lab]) => tfCard(T.name, T, tf, lab)), flagCard(T.name, T), methodCard(T));
        });
      }
    });
  };
})();
