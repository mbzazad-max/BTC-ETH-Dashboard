/* "D Trend Line" tab (owner, 3 Dec 2026): 3-touch trend lines, buy / sell zones and bull / bear flags on 4H, 1D and 1W for
   every asset on the dashboard (BTC, ETH, SOL, BNB, the 7 alts, USDT.D, USDT.D+USDC.D, TOTAL, TOTAL2ES, STABLE.C, gold, silver (daily and weekly only), S&P 500), with each event's record
   against chance and the robustness check. Engine: build/trendlines.js (the Stocks dashboard's engine, same rules, plus 4H).
   Rules: claude/stocks/D Trend Line - Asset Template.md (project doc), Parts B and C.

   Data (market-data, closed candles only; the same series the dashboard's other tabs use):
     BTC   1D Coinbase BTCUSD (from Dec 2014) then Binance BTCUSDT; 4H Binance BTCUSDT (from Aug 2017, the longest 4H history)
     ETH   1D Kraken ETHUSD 2015-17 (history/eth_1d.csv) then Binance ETHUSDT; 4H Binance ETHUSDT
     SOL, BNB and the 7 alts: Binance <COIN>USDT 1D and 4H (XRP 1D before May 2018: stored Bitstamp XRPUSD)
     USDT.D, TOTAL2ES: stored daily history then days from closed 4H candles (same rule as build/usdtd.js); 4H TradingView
     S&P 500: TradingView SP:SPX 1D and 4H (session bars, about 2 a day)
     Weekly = Monday weeks of the closed days; the current week is left out until it has closed.
   Scale (template Part B 2): weekly volatility over the last 5 years (stdev of closed weekly % changes) / CBA's 3.06%,
   kept between 0.25 and 5 (the stocks used 0.75-2.5; crypto runs 2-4x more volatile than the most volatile stock, and STABLE.C
   moves under 1% a week, so the floor was lowered for it: only STABLE.C sits under 0.75).
   FOMC flag (crypto has no earnings / ex-dates): a latest break on an FOMC statement day or the day after is flagged;
   the next FOMC and CPI releases come from the dashboard's own US calendar (snapshot econ_cal).
   Output: public/trend/<id>.json per asset + public/trend/index.json. An asset whose candles did not change keeps its
   file (no rework); any failure keeps the asset's last good file and only warns, so the dashboard still deploys.
   usage: node build/trend.js <market-data dir> [--force] [--only=btc,eth] */
'use strict';
const fs = require('fs'), path = require('path');
const { trendRobust } = require('./trendlines.js');
const ROOT = path.resolve(__dirname, '..'), OUTD = path.join(ROOT, 'public', 'trend');
const MD = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || '../market-data');
const FORCE = process.argv.includes('--force');
const ONLY = ((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7) || '').split(',').filter(Boolean);
const DAY = 86400, CBA_WVOL = 3.06, ENGINE_V = 2;
const ALTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'alts.json'), 'utf8'));

// FOMC statement days (federalreserve.gov calendars; 2026 as confirmed in the project notes: hike 16 Sep, hold 28 Oct, 9 Dec next)
const FOMC = ['2023-02-01', '2023-03-22', '2023-05-03', '2023-06-14', '2023-07-26', '2023-09-20', '2023-11-01', '2023-12-13',
  '2024-01-31', '2024-03-20', '2024-05-01', '2024-06-12', '2024-07-31', '2024-09-18', '2024-11-07', '2024-12-18',
  '2025-01-29', '2025-03-19', '2025-05-07', '2025-06-18', '2025-07-30', '2025-09-17', '2025-10-29', '2025-12-10',
  '2026-01-28', '2026-03-18', '2026-04-29', '2026-06-17', '2026-07-29', '2026-09-16', '2026-10-28', '2026-12-09'];

const csv = (f) => { const L = fs.readFileSync(f, 'utf8').trim().split('\n'); L.shift(); return L.map((ln) => { const p = ln.split(','); return { t: +p[0], o: +p[1], h: +p[2], l: +p[3], c: +p[4] }; }).filter((r) => isFinite(r.c) && r.c > 0); };
function load(id) { const [src, sym, tf] = id.split('/'), f = path.join(MD, 'data', src, `${sym}_${tf}.csv`); if (!fs.existsSync(f)) throw new Error('missing ' + id); return csv(f); }
const after = (A, B) => A.concat(B.filter((r) => r.t > A[A.length - 1].t));
function groupBy(rows, keyOf) { const out = []; let cur = null; for (const r of rows) { const k = keyOf(r.t); if (!cur || cur.k !== k) { cur = { k, rs: [] }; out.push(cur); } cur.rs.push(r); } return out; }
const agg = (t, rs) => ({ t, o: rs[0].o, h: Math.max(...rs.map((r) => r.h)), l: Math.min(...rs.map((r) => r.l)), c: rs[rs.length - 1].c });
const weekStart = (t) => { const d = Math.floor(t / DAY) * DAY; return d - ((new Date(d * 1000).getUTCDay() + 6) % 7) * DAY; };
// days from closed 4H candles: a UTC day counts once its 20:00 candle has closed (build.js rule)
const daysFrom4h = (h4, after) => groupBy(h4, (t) => Math.floor(t / DAY) * DAY).filter((g) => g.rs[g.rs.length - 1].t === g.k + 72000 && g.k > after).map((g) => agg(g.k, g.rs));

// every asset on the dashboard: id, name, kind (coin = price; inverse = USDT.D, up is bad for crypto; index = points)
const ASSETS = [
  { id: 'btc', name: 'BTC', group: 'Coins', D: () => after(load('tv/COINBASE_BTCUSD/1D'), load('binance/BTCUSDT/1D')), H: () => load('binance/BTCUSDT/4H'), src: 'Coinbase BTCUSD daily from Dec 2014, then Binance BTCUSDT; 4H Binance BTCUSDT' },
  { id: 'eth', name: 'ETH', group: 'Coins', D: () => after(csv(path.join(ROOT, 'history', 'eth_1d.csv')), load('binance/ETHUSDT/1D')), H: () => load('binance/ETHUSDT/4H'), src: 'Kraken ETHUSD daily 2015-17, then Binance ETHUSDT; 4H Binance ETHUSDT' },
  { id: 'sol', name: 'SOL', group: 'Coins', D: () => load('binance/SOLUSDT/1D'), H: () => load('binance/SOLUSDT/4H'), src: 'Binance SOLUSDT' },
  { id: 'bnb', name: 'BNB', group: 'Coins', D: () => load('binance/BNBUSDT/1D'), H: () => load('binance/BNBUSDT/4H'), src: 'Binance BNBUSDT' },
  ...ALTS.order.map((c) => { const A = ALTS.coins[c], sym = A.series.split('/')[1];
    return { id: c.toLowerCase(), name: c, group: 'Alts', D: () => (A.before ? after(load(A.before).filter((r) => r.t < load(A.series)[0].t), load(A.series)) : load(A.series)), H: () => load('binance/' + sym + '/4H'),
      src: A.before ? `Bitstamp ${c}USD daily before Binance, then Binance ${sym}; 4H Binance ${sym}` : `Binance ${sym}` }; }),
  { id: 'usdtd', name: 'USDT.D', group: 'Market', unit: '%', inverse: true, D: () => { const d1 = load('tv/CRYPTOCAP_USDT.D/1D'); return d1.concat(daysFrom4h(load('tv/CRYPTOCAP_USDT.D/4H'), d1[d1.length - 1].t)); }, H: () => load('tv/CRYPTOCAP_USDT.D/4H'), src: 'TradingView CRYPTOCAP:USDT.D (4H from Jan 2024)' },
  // USDT.D + USDC.D (owner, 3 Dec 2026): stablecoin dominance, the sum the dashboard's own gauge shows; read in reverse like USDT.D
  { id: 'stabled', name: 'USDT.D+USDC.D', group: 'Market', unit: '%', inverse: true, D: () => stableDays(), H: () => stable4h(), src: 'TradingView CRYPTOCAP:USDT.D + CRYPTOCAP:USDC.D summed per bar (USDC.D daily from Dec 2018, 0 before USDC existed; 4H from Jan 2026, when the USDC.D 4H history starts). Highs and lows are the sums of the two highs / lows' },
  // TOTAL (owner, 3 Dec 2026): whole crypto market cap. Daily history from Mar 2014 fetched once from TradingView into
  // history/total_1d.csv (to 2 Dec 2026; matches the market-data 4H days within 0.05%), then days from closed 4H candles
  { id: 'total', name: 'TOTAL', group: 'Market', unit: 'cap', D: () => { const d1 = csv(path.join(ROOT, 'history', 'total_1d.csv')); return d1.concat(daysFrom4h(load('tv/CRYPTOCAP_TOTAL/4H'), d1[d1.length - 1].t)); }, H: () => load('tv/CRYPTOCAP_TOTAL/4H'), src: 'TradingView CRYPTOCAP:TOTAL (daily from Mar 2014; 4H from Jul 2024)' },
  { id: 'total2es', name: 'TOTAL2ES', group: 'Market', unit: 'cap', D: () => { const d1 = csv(path.join(ROOT, 'history', 'total2es_1d.csv')); return d1.concat(daysFrom4h(load('tv/CRYPTOCAP_TOTAL2ES/4H'), d1[d1.length - 1].t)); }, H: () => load('tv/CRYPTOCAP_TOTAL2ES/4H'), src: 'TradingView CRYPTOCAP:TOTAL2ES (4H from Jul 2024)' },
  // STABLE.C (owner, 3 Dec 2026): total stablecoin market cap. TradingView has it only from 19 May 2025 (daily and 4H alike), so
  // days come from market-data's closed 4H candles and the weekly / older-half records are short. Not a mirror: a rising
  // stablecoin cap is new money waiting to buy crypto.
  { id: 'stablec', name: 'STABLE.C', group: 'Market', unit: 'cap', D: () => daysFrom4h(load('tv/CRYPTOCAP_STABLE.C/4H'), 0), H: () => load('tv/CRYPTOCAP_STABLE.C/4H'), src: 'TradingView CRYPTOCAP:STABLE.C (history starts 19 May 2025; days built from closed 4H candles)' },
  // Gold and silver (owner, 3 Dec 2026): daily and weekly only (no 4H), from market-data TradingView TVC:GOLD / TVC:SILVER 1D
  // (from Jan 2008). Session market: weeks close on Friday, like the S&P 500.
  { id: 'gold', name: 'Gold', group: 'Metals', session: true, no4h: true, D: () => load('tv/TVC_GOLD/1D'), src: 'TradingView TVC:GOLD daily from Jan 2008 (daily and weekly only)' },
  { id: 'silver', name: 'Silver', group: 'Metals', session: true, no4h: true, D: () => load('tv/TVC_SILVER/1D'), src: 'TradingView TVC:SILVER daily from Jan 2008 (daily and weekly only)' },
  { id: 'spx', name: 'S&P 500', group: 'Market', unit: 'pts', session: true, D: () => load('tv/SP_SPX/1D'), H: () => load('tv/SP_SPX/4H'), src: 'TradingView SP:SPX (4H = session bars)' },
];

// stablecoin dominance: USDT.D + USDC.D per day / per 4H bar. Before USDC.D's first day (Dec 2018) USDC counts 0 (launched Oct 2018,
// tiny); a missing USDC day or a near-zero TradingView print (four in early 2019, e.g. 0.00002) uses USDC's previous close.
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
function stableDays() {
  const t1 = load('tv/CRYPTOCAP_USDT.D/1D'), c1 = load('tv/CRYPTOCAP_USDC.D/1D');
  const T = t1.concat(daysFrom4h(load('tv/CRYPTOCAP_USDT.D/4H'), t1[t1.length - 1].t)), C = c1.concat(daysFrom4h(load('tv/CRYPTOCAP_USDC.D/4H'), c1[c1.length - 1].t));
  const lastC = C[C.length - 1].t; return sumBars(T.filter((r) => r.t <= lastC), C, true);   // only days both have closed
}
function stable4h() { const C = load('tv/CRYPTOCAP_USDC.D/4H'); return sumBars(load('tv/CRYPTOCAP_USDT.D/4H').filter((r) => r.t >= C[0].t && r.t <= C[C.length - 1].t), C, false); }

function weeks(D, session) {
  const W = groupBy(D, weekStart).map((g) => agg(g.k, g.rs)), last = D[D.length - 1].t;
  return W[W.length - 1].t + (session ? 4 : 6) * DAY > last ? W.slice(0, -1) : W;   // drop the week that has not closed
}
function scaleOf(W) {
  const X = W.slice(-261), ch = []; for (let i = 1; i < X.length; i++) ch.push((X[i].c / X[i - 1].c - 1) * 100);
  const m = ch.reduce((a, b) => a + b, 0) / ch.length, sd = Math.sqrt(ch.reduce((a, b) => a + (b - m) ** 2, 0) / (ch.length - 1));
  return { wvol: Math.round(sd * 100) / 100, scale: Math.round(Math.min(5, Math.max(0.25, sd / CBA_WVOL)) * 100) / 100 };
}
function barsPerDay(H) {
  const X = H.slice(-1500), days = new Set(X.map((r) => Math.floor(r.t / DAY)));
  return Math.round((X.length / days.size) * 10) / 10;
}
function econNext() {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'snapshot.json'), 'utf8')), doc = s.docs['snap/econ_cal-0'];
    const ci = (k) => doc.columns.indexOf(k), now = new Date().toISOString().slice(0, 16);
    const rows = doc.rows.filter((r) => r[ci('date')] >= now);
    const pick = (re) => { const r = rows.find((x) => re.test(x[ci('title')])); return r ? { date: r[ci('date')], title: r[ci('title')] } : null; };
    return { fomc: pick(/^Interest Rate$|Fed Interest Rate|FOMC/i), cpi: pick(/^Inflation Rate YoY$|^Inflation Rate MoM$|CPI/i) };
  } catch (e) { return null; }
}
const fomcFlag = (b) => { if (!b) return null; const d = b.day.slice(0, 10), prev = new Date((Date.parse(d + 'T00:00:00Z') - DAY * 1000)).toISOString().slice(0, 10); return FOMC.includes(d) ? d : FOMC.includes(prev) ? prev : null; };

fs.mkdirSync(OUTD, { recursive: true });
const index = fs.existsSync(path.join(OUTD, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(OUTD, 'index.json'), 'utf8')) : { assets: {} };
const next = econNext();
let built = 0, kept = 0, failed = [];
for (const A of ASSETS) {
  if (ONLY.length && !ONLY.includes(A.id)) continue;
  const f = path.join(OUTD, A.id + '.json');
  try {
    const D = A.D(), H = A.no4h ? null : A.H(), W = weeks(D, A.session);
    const key = [ENGINE_V, D.length, D[D.length - 1].t, D[D.length - 1].c, H ? H.length : 0, H ? H[H.length - 1].t : 0, H ? H[H.length - 1].c : 0].join(':');
    const prev = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
    if (!FORCE && prev && prev.key === key) { kept++; continue; }
    const sc = scaleOf(W), bpd = H && A.session ? barsPerDay(H) : 6;
    const t0 = Date.now();
    const T = trendRobust(D, W, sc.scale, H, bpd);
    T.key = key; T.id = A.id; T.name = A.name; T.group = A.group; T.unit = A.unit || '$'; T.inverse = !!A.inverse; T.src = A.src; T.wvol = sc.wvol; T.cba_wvol = CBA_WVOL;
    T.generated = new Date().toISOString().slice(0, 16) + 'Z';
    for (const tf of ['h4', 'daily', 'weekly']) if (T[tf]) T[tf].fomc_break = fomcFlag(T[tf].latest_break);
    T.events_next = next;
    fs.writeFileSync(f, JSON.stringify(T));
    index.assets[A.id] = { name: A.name, group: A.group, generated: T.generated, last_day: T.last_day, last_h4: T.last_h4 || null, scale: sc.scale };
    built++;
    console.log(`${A.name}: scale ${sc.scale} (weekly vol ${sc.wvol}%), ${D.length} days, ${W.length} weeks, ${H ? H.length + ' 4H bars (' + bpd + '/day)' : 'no 4H'}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } catch (e) { failed.push(A.name + ': ' + e.message); console.log(`::warning::D Trend Line ${A.name} kept its last good file: ${e.message}`); }
}
index.order = ASSETS.map((A) => ({ id: A.id, name: A.name, group: A.group }));
index.events_next = next;
fs.writeFileSync(path.join(OUTD, 'index.json'), JSON.stringify(index));
console.log(`D Trend Line: ${built} built, ${kept} unchanged, ${failed.length} failed${failed.length ? ': ' + failed.join('; ') : ''}`);
