/* USDT.D + USDC.D tab (owner, 7 Dec 2026): the USDT.D tab's analysis (weekly read, top/bottom watch with the early-warning
   signs and their past record, every swing, SMAs, crosses, cycle peaks) on stablecoin dominance = USDT.D + USDC.D.

   The engine (build/usdtd.js) is run UNCHANGED (Paper-Trade keeps a byte-identical copy of it): this script writes the summed
   series into a scratch copy of market-data under the USDT.D names, runs the engine on it with its own output and log files,
   then relabels the asset in the result.
     daily = TradingView CRYPTOCAP:USDT.D + CRYPTOCAP:USDC.D summed per day, the same sum as the D Trend Line tab
             (build/trend.js stableDays: USDC.D counts 0 before Dec 2018; a missing or near-zero USDC.D print uses its previous close)
     4H    = the two 4H series summed where both exist (from Jan 2026)
   usage: node build/stabled.js <market-data dir>   -> public/stabled.json, history/stabled_log.json
   Any failure keeps the last good public/stabled.json and exits 0 with a warning. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), MD = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || '../market-data');
const OUT = process.env.STABLED_OUT || path.join(ROOT, 'public', 'stabled.json'), LOG = process.env.STABLED_LOG || path.join(ROOT, 'history', 'stabled_log.json');
const DAY = 86400, NAME = 'USDT.D+USDC.D';

function load(id) {
  const [src, sym, tf] = id.split('/'), f = path.join(MD, 'data', src, `${sym}_${tf}.csv`);
  if (!fs.existsSync(f)) throw new Error('missing ' + id);
  const L = fs.readFileSync(f, 'utf8').trim().split('\n'); L.shift();
  return L.map((ln) => { const p = ln.split(','); return { t: +p[0], o: +p[1], h: +p[2], l: +p[3], c: +p[4] }; });
}
// same rules as build/trend.js (a UTC day counts once its 20:00 candle has closed; USDC.D gaps / near-zero prints use its last close)
function daysFrom4h(h4, after) {
  const g = new Map(); for (const r of h4) { const k = Math.floor(r.t / DAY) * DAY; if (k > after) (g.get(k) || g.set(k, []).get(k)).push(r); }
  return [...g].filter(([k, rs]) => rs[rs.length - 1].t === k + 72000).map(([k, rs]) => ({ t: k, o: rs[0].o, h: Math.max(...rs.map((r) => r.h)), l: Math.min(...rs.map((r) => r.l)), c: rs[rs.length - 1].c }));
}
function sumBars(A, B, fillBefore) {
  const m = new Map(B.map((r) => [r.t, r])), b0 = B.length ? B[0].t : Infinity, out = []; let prev = null;
  for (const a of A) {
    let b = m.get(a.t);
    if (b && b.c < 0.001) b = prev ? { o: prev.c, h: prev.c, l: prev.c, c: prev.c } : null;
    if (!b) { if (a.t < b0) { if (!fillBefore) continue; b = { o: 0, h: 0, l: 0, c: 0 }; } else if (prev) b = { o: prev.c, h: prev.c, l: prev.c, c: prev.c }; else continue; }
    else prev = b;
    out.push({ t: a.t, o: a.o + b.o, h: a.h + b.h, l: a.l + b.l, c: a.c + b.c });
  }
  return out;
}
const csvOut = (rows) => 'time,open,high,low,close\n' + rows.map((r) => [r.t, r.o, r.h, r.l, r.c].join(',')).join('\n') + '\n';

// the engine's USDT.D wording, said of the sum instead. Facts in it were checked on the summed series (7 Dec 2026):
// the 2022 bear never closed a week below the 50W (first in Jan 2023); Aug–Oct 2026 did, then went back above.
const relabel = (s) => s.replace(/Money is still moving into USDT\./g, 'Money is still moving into stablecoins.').replace(/USDT\.D(?!\+)/g, NAME)
  // launch-years caveat: the sum first closed a week below its 100W in Feb 2021 (USDT.D: Dec 2020), and its 2018 peak came on
  // 13 Jan 2019, a month after BTC bottomed, partly because USDC.D joins the sum from 21 Dec 2018
  .replace(/below its 100W from 2017 to Dec 2020/g, 'below its 100W from 2017 to Feb 2021').replace('peak on the day BTC bottomed', 'peak a month after BTC bottomed, partly as USDC.D joins the sum from 21 Dec 2018');

function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stabled-'));
  try {
    const t1 = load('tv/CRYPTOCAP_USDT.D/1D'), c1 = load('tv/CRYPTOCAP_USDC.D/1D');
    const T = t1.concat(daysFrom4h(load('tv/CRYPTOCAP_USDT.D/4H'), t1[t1.length - 1].t)), C = c1.concat(daysFrom4h(load('tv/CRYPTOCAP_USDC.D/4H'), c1[c1.length - 1].t));
    const lastC = C[C.length - 1].t, D = sumBars(T.filter((r) => r.t <= lastC), C, true);   // only days both have closed
    const C4 = load('tv/CRYPTOCAP_USDC.D/4H'), H = sumBars(load('tv/CRYPTOCAP_USDT.D/4H').filter((r) => r.t >= C4[0].t && r.t <= C4[C4.length - 1].t), C4, false);
    // scratch market-data: the sums under the USDT.D names, BTC as stored
    fs.mkdirSync(path.join(tmp, 'data', 'tv'), { recursive: true }); fs.mkdirSync(path.join(tmp, 'data', 'binance'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'data', 'tv', 'CRYPTOCAP_USDT.D_1D.csv'), csvOut(D));
    fs.writeFileSync(path.join(tmp, 'data', 'tv', 'CRYPTOCAP_USDT.D_4H.csv'), csvOut(H));
    fs.copyFileSync(path.join(MD, 'data', 'tv', 'COINBASE_BTCUSD_1D.csv'), path.join(tmp, 'data', 'tv', 'COINBASE_BTCUSD_1D.csv'));
    fs.copyFileSync(path.join(MD, 'data', 'binance', 'BTCUSDT_1D.csv'), path.join(tmp, 'data', 'binance', 'BTCUSDT_1D.csv'));
    // the engine's log keeps USDT.D wording inside; keep our own copy of it and relabel only the page file
    const rawOut = path.join(tmp, 'out.json');
    const log = execFileSync(process.execPath, [path.join(__dirname, 'usdtd.js'), tmp], { env: { ...process.env, USDTD_OUT: rawOut, USDTD_LOG: LOG }, encoding: 'utf8' });
    if (!fs.existsSync(rawOut)) throw new Error('engine wrote nothing: ' + log.trim());
    const o = JSON.parse(relabel(fs.readFileSync(rawOut, 'utf8')));
    o.asset = 'stabled'; o.name = NAME;
    o.source = `${NAME}: TradingView CRYPTOCAP:USDT.D + CRYPTOCAP:USDC.D summed per day (USDC.D from ${new Date(c1[0].t * 1000).toISOString().slice(0, 10)}, counted 0 before; the same sum as the D Trend Line tab), daily to ${new Date(t1[t1.length - 1].t * 1000).toISOString().slice(0, 10)}, then days from closed 4H candles; BTC: Coinbase BTCUSD then Binance BTCUSDT (closing prices).`;
    const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
    if (prev && JSON.stringify({ ...prev, generated: 0 }) === JSON.stringify({ ...o, generated: 0 })) console.log(path.basename(OUT) + ' unchanged (' + o.now.day + ')');
    else { fs.writeFileSync(OUT, JSON.stringify(o)); console.log(path.basename(OUT) + ' written: ' + o.now.day + ' ' + NAME + ' ' + o.now.usdtd + ' (' + o.series.daily.length + ' days)'); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
try { main(); } catch (e) { console.log('::warning::' + NAME + ' tab not rebuilt, last good kept: ' + (e.stack || e)); }
