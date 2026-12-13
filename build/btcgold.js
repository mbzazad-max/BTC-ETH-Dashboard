/* BTC / gold ratio card on the BTC cycle tab (owner, 13 Dec 2026): "when the BTC/gold ratio bottoms, BTC has bottomed".
   How many ounces of gold one BTC buys, every closed UTC day: BTC = Coinbase BTCUSD daily then Binance BTCUSDT (the same chain
   as the BTC cycle tab); gold = market-data tv/TVC_GOLD/1D (TradingView TVC:GOLD), its last close carried over weekends and
   holidays (at most 4 days, so a gold file that stops updating does not freeze the ratio). Weeks close on Sunday, like BTC.
   - Floor watch: the lowest daily close since this cycle's ratio peak, how many weekly closes have held above it since, and the
     date the third one is due. Status: New low / Holding the low (n of 3) / Bottom likely in (3+ weekly closes held) /
     Bottom confirmed (also a daily close back above the 200D SMA). A daily close below the floor resets it.
   - 2018 and 2022 vs now: depth from the ratio peak, days to the low, weekly RSI(14) at the low, the BTC low and how many days
     before or after it the ratio bottomed, and when each sign fired in those bears (including false alarms on lows later broken).
   - Charts: weekly ratio for the last 3 years with the floor and the 50D/200D SMAs; each bear as % of its ratio peak by weeks.
   usage: node build/btcgold.js <market-data dir>  -> public/btcgold.json (unchanged result = nothing written; any failure keeps
   the last good file). Patterns from two past bears, not a forecast; not financial advice. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const MD = path.resolve(process.argv[2] || '../market-data');
const OUT = path.join(ROOT, 'public', 'btcgold.json');
const DAY = 86400, HOLD = 3, TOL = 0.02;   // a close within 2% under the floor is a retest; more than 2% under it is a break
// ratio peaks of each BTC cycle (closes; checked against the data on 13 Dec 2026) and the BTC bear lows that followed
const BEARS = [
  { label: '2018', peak: '2017-12-18', btc_low: '2018-12-15' },
  { label: '2022', peak: '2021-10-20', btc_low: '2022-11-21' }
];
const NOW_FROM = '2022-11-21';   // the current cycle's ratio peak = highest close after the 2022 BTC low

const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const T = (d) => Date.parse(d + 'T00:00:00Z') / 1000;
const r4 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 1e4) / 1e4);
const r1 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 10) / 10);
const pc = (a, b) => (a == null || b == null ? null : Math.round((a / b - 1) * 1000) / 10);
const dBetween = (a, b) => Math.round((T(b) - T(a)) / DAY);

function load(id) {
  const [src, sym, tf] = id.split('/'), f = path.join(MD, 'data', src, `${sym}_${tf}.csv`);
  if (!fs.existsSync(f)) throw new Error('missing ' + id);
  const L = fs.readFileSync(f, 'utf8').trim().split('\n'); L.shift();
  return L.map((ln) => { const p = ln.split(','); return { t: Math.floor(+p[0] / DAY) * DAY, c: +p[4] }; }).filter((r) => isFinite(r.c) && r.c > 0);
}
function sma(xs, n) { let s = 0; return xs.map((v, i) => { s += v; if (i >= n) s -= xs[i - n]; return i >= n - 1 ? s / n : null; }); }
function rsi(xs, n = 14) {   // Wilder
  const out = xs.map(() => null); let up = 0, dn = 0;
  for (let i = 1; i < xs.length; i++) {
    const d = xs[i] - xs[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0);
    if (i <= n) { up += u / n; dn += w / n; if (i === n) out[i] = dn ? 100 - 100 / (1 + up / dn) : 100; continue; }
    up = (up * (n - 1) + u) / n; dn = (dn * (n - 1) + w) / n; out[i] = dn ? 100 - 100 / (1 + up / dn) : 100;
  }
  return out;
}
const weekEnd = (t) => { const d = new Date(t * 1000).getUTCDay(); return t + ((7 - d) % 7) * DAY; };   // that week's Sunday

function build() {
  const a = load('tv/COINBASE_BTCUSD/1D'), b = load('binance/BTCUSDT/1D');
  const btc = a.concat(b.filter((r) => r.t > a[a.length - 1].t));
  const gold = load('tv/TVC_GOLD/1D'), gm = new Map(gold.map((r) => [r.t, r.c]));
  // daily ratio: every BTC day with a gold close on that day or up to 4 days before
  const D = [];
  let gi = 0, gl = null;
  for (const r of btc) {
    while (gi < gold.length && gold[gi].t <= r.t) { gl = gold[gi]; gi++; }
    if (!gl || r.t - gl.t > 4 * DAY) continue;
    D.push({ t: r.t, day: day(r.t), btc: r.c, gold: gl.c, gold_day: day(gl.t), v: r.c / gl.c });
  }
  if (D.length < 1000) throw new Error('too few ratio days: ' + D.length);
  const V = D.map((x) => x.v), S50 = sma(V, 50), S200 = sma(V, 200), RD = rsi(V);
  D.forEach((x, i) => { x.s50 = S50[i]; x.s200 = S200[i]; x.rsi = RD[i]; });
  const last = D[D.length - 1];
  // closed weeks (Sunday close); the current week is forming unless the last day is its Sunday
  const Wall = []; D.forEach((x) => { const we = weekEnd(x.t); const w = Wall[Wall.length - 1]; if (w && w.we === we) { w.v = x.v; w.i = D.indexOf(x); } else Wall.push({ we, v: x.v, i: D.indexOf(x) }); });
  const W = Wall[Wall.length - 1].we > last.t ? Wall.slice(0, -1) : Wall;
  const RW = rsi(W.map((w) => w.v)); W.forEach((w, k) => { w.rsi = RW[k]; w.day = day(w.we); });
  const idx = (d) => D.findIndex((x) => x.t >= T(d));
  const wAt = (t) => { let k = -1; for (let j = 0; j < W.length && W[j].we <= t + 6 * DAY; j++) if (W[j].we >= t) { k = j; break; } return k; };

  // floor watch from any start index: walk forward, keep the running low; count Sunday closes after the low's week with no lower daily close
  function watch(i0, i1) {
    const ev = []; let lo = null, held = 0, conf = null, hit3 = null, retest = null;
    for (let i = i0; i <= i1; i++) {
      const x = D[i];
      if (!lo || x.v < lo.v * (1 - TOL)) {
        if (lo && hit3) ev.push({ low: lo.day, ratio: r4(lo.v), btc: lo.btc, held3: hit3.day, btc_held3: hit3.btc, broken: x.day, confirmed: conf ? conf.day : null });
        lo = x; held = 0; hit3 = null; conf = null; retest = null; continue;
      }
      if (x.v < lo.v && (!retest || x.v < retest.v)) retest = x;
      const isSun = new Date(x.t * 1000).getUTCDay() === 0;
      if (isSun && weekEnd(lo.t) < x.t) { held++; if (held === HOLD && !hit3) hit3 = x; }
      if (hit3 && !conf && x.s200 != null && x.v > x.s200) conf = x;
    }
    return { lo, held, hit3, conf, ev, retest };
  }

  // the past bears
  const pasts = BEARS.map((B) => {
    const ip = idx(B.peak), seg = D.slice(ip, ip + 1200), lowX = seg.reduce((m, x) => (x.v < m.v ? x : m)), il = D.indexOf(lowX);
    const peak = D[ip], bl = D[idx(B.btc_low)];
    // signs after the final low, and every false alarm before it (a 3-week hold on a low that was later broken)
    const end = Math.min(D.length - 1, il + 400), w = watch(ip, end);
    const wk = W[wAt(lowX.t)];
    const curve = []; for (let j = wAt(peak.t); j >= 0 && j < W.length && W[j].we <= peak.t + 160 * 7 * DAY; j++) curve.push([Math.round((W[j].we - weekEnd(peak.t)) / (7 * DAY)), r1(W[j].v / peak.v * 100)]);
    const minWR = W.filter((x) => x.we >= peak.t && x.we <= lowX.t + 60 * DAY && x.rsi != null).reduce((m, x) => (!m || x.rsi < m.rsi ? x : m), null);
    return {
      label: B.label, peak: { day: peak.day, ratio: r4(peak.v), btc: peak.btc }, low: { day: lowX.day, ratio: r4(lowX.v), btc: lowX.btc },
      drawdown: pc(lowX.v, peak.v), days_peak_to_low: dBetween(peak.day, lowX.day), weeks_peak_to_low: Math.round(dBetween(peak.day, lowX.day) / 7),
      wrsi_at_low: r1(wk && wk.rsi), wrsi_min: minWR ? { day: minWR.day, v: r1(minWR.rsi) } : null,
      btc_low: { day: bl.day, btc: bl.btc, ratio: r4(bl.v) }, ratio_low_vs_btc_low_days: dBetween(bl.day, lowX.day), btc_at_ratio_low_vs_btc_low: pc(lowX.btc, bl.btc),
      floor: { day: w.lo.day, ratio: r4(w.lo.v), btc: w.lo.btc, retest: w.retest ? { day: w.retest.day, ratio: r4(w.retest.v), btc: w.retest.btc } : null },
      held3: w.hit3 ? { day: w.hit3.day, btc: w.hit3.btc, btc_vs_low: pc(w.hit3.btc, bl.btc) } : null,
      confirmed: w.conf ? { day: w.conf.day, btc: w.conf.btc, btc_vs_low: pc(w.conf.btc, bl.btc), ratio: r4(w.conf.v) } : null,
      false_alarms: w.ev.filter((e) => T(e.broken) <= T(w.lo.day)),
      curve
    };
  });

  // now
  const seg = D.slice(idx(NOW_FROM)), peak = seg.reduce((m, x) => (x.v > m.v ? x : m)), ip = D.indexOf(peak);
  const w = watch(ip, D.length - 1), lo = w.lo;
  const lastW = W[W.length - 1], prevW = W[W.length - 2];
  const status = !w.hit3 ? (w.held === 0 ? 'New low' : 'Holding the low') : w.conf ? 'Bottom confirmed' : 'Bottom likely in';
  const loWeekEnd = weekEnd(lo.t);
  const due = []; for (let k = 1; k <= HOLD; k++) due.push(day(loWeekEnd + k * 7 * DAY));
  const curve = []; for (let j = wAt(peak.t); j >= 0 && j < W.length; j++) curve.push([Math.round((W[j].we - weekEnd(peak.t)) / (7 * DAY)), r1(W[j].v / peak.v * 100)]);
  const from3y = last.t - 3 * 365 * DAY;
  const chart = W.filter((x) => x.we >= from3y).map((x) => { const dx = D[x.i]; return [x.day, r4(x.v), r4(dx.s50), r4(dx.s200)]; });
  const P22 = pasts[pasts.length - 1];
  const now = {
    day: last.day, ratio: r4(last.v), btc: last.btc, gold: last.gold, gold_day: last.gold_day,
    sma50: r4(last.s50), sma200: r4(last.s200), drsi: r1(last.rsi),
    week: lastW.day, wclose: r4(lastW.v), wrsi: r1(lastW.rsi), wrsi_prev: r1(prevW.rsi),
    peak: { day: peak.day, ratio: r4(peak.v), btc: peak.btc }, low: { day: lo.day, ratio: r4(lo.v), btc: lo.btc },
    retest: w.retest ? { day: w.retest.day, ratio: r4(w.retest.v) } : null, break_below: r4(lo.v * (1 - TOL)), break_btc_at_gold_now: Math.round(lo.v * (1 - TOL) * last.gold),
    drawdown_low: pc(lo.v, peak.v), drawdown_now: pc(last.v, peak.v), days_since_peak: dBetween(peak.day, last.day), weeks_since_peak: Math.round(dBetween(peak.day, last.day) / 7),
    days_peak_to_low: dBetween(peak.day, lo.day),
    status, held: w.held, hold_needed: HOLD, due, held3: w.hit3 ? { day: w.hit3.day, btc: w.hit3.btc } : null, confirmed: w.conf ? { day: w.conf.day, btc: w.conf.btc } : null,
    false_alarms: w.ev,
    above_low: pc(last.v, lo.v),
    // where a 2022-sized fall (from the ratio peak) would put the ratio and, at today's gold, BTC
    like2022: { ratio: r4(peak.v * (1 + P22.drawdown / 100)), btc_at_gold_now: Math.round(peak.v * (1 + P22.drawdown / 100) * last.gold) },
    floor_btc_at_gold_now: Math.round(lo.v * last.gold)
  };
  return {
    source: 'BTC: Coinbase BTCUSD daily, then Binance BTCUSDT (closing prices, UTC days). Gold: TradingView TVC:GOLD daily (market-data tv/TVC_GOLD/1D), the last close carried over weekends and holidays. Ratio = ounces of gold per BTC; weeks close on Sunday.',
    hold_rule: HOLD, now, pasts, chart, curves: pasts.map((p) => ({ label: p.label, pts: p.curve })).concat([{ label: 'Now', pts: curve }])
  };
}

try {
  const j = build();
  const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  if (old && JSON.stringify({ ...old, generated: 0 }) === JSON.stringify({ ...j, generated: 0 })) { console.log('btcgold.json unchanged'); process.exit(0); }
  j.generated = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  fs.writeFileSync(OUT, JSON.stringify(j));
  const n = j.now;
  console.log(`btcgold.json: ${n.day} ratio ${n.ratio} (${n.drawdown_now}% from the ${n.peak.day} peak), floor ${n.low.ratio} on ${n.low.day}, ${n.status} (${n.held}/${HOLD}); ` + j.pasts.map((p) => `${p.label}: low ${p.low.day} ${p.drawdown}%, ${p.ratio_low_vs_btc_low_days}d after BTC low, held3 ${p.held3 && p.held3.day}, confirmed ${p.confirmed && p.confirmed.day}, false ${p.false_alarms.length}`).join('; '));
} catch (e) {
  console.log('::warning::BTC / gold card not rebuilt (' + e.message + '); the last good file is kept');
}
