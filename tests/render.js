/* Render check: public/index.html (the original page + shim.js + cloud.js) opened with the built public/snapshot.json (and the D Trend Line tab for every coin and, with BTC, all 19 assets; 3 Dec 2026),
   once with each coin (BTC, ETH, SOL, BNB) selected; with BTC also the Alts page and each of its 7 coins (27 Nov 2026). Fails on any page error, a missing number, or a futures section.
   usage: node tests/render.js <node_modules dir that has jsdom and d3> */
'use strict';
const fs = require('fs'), path = require('path');
const NM = path.resolve(process.argv[2]);
const { JSDOM, VirtualConsole } = require(path.join(NM, 'jsdom'));
const PUB = path.resolve(__dirname, '..', 'public');
async function view(asset) {
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8')
    .replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js"></script>', () => '<script>' + fs.readFileSync(path.join(NM, 'd3/dist/d3.min.js'), 'utf8') + '</script>')
    .replace('<script src="shim.js"></script>', () => '<script>' + fs.readFileSync(path.join(PUB, 'shim.js'), 'utf8') + '</script>')
    .replace('<script src="cloud.js"></script>', () => '<script>' + fs.readFileSync(path.join(PUB, 'cloud.js'), 'utf8') + '</script>')
    .replace('<script src="usdtd.js"></script>', () => '<script>' + fs.readFileSync(path.join(PUB, 'usdtd.js'), 'utf8') + '</script>')
    .replace('<script src="trend.js"></script>', () => '<script>' + fs.readFileSync(path.join(PUB, 'trend.js'), 'utf8') + '</script>')
    .replace(/<link[^>]+>/g, '');
  const errors = [], vc = new VirtualConsole(); vc.on('error', (...a) => errors.push(a.map(String).join(' '))); vc.on('jsdomError', (e) => errors.push('jsdom: ' + e.message));
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'https://dashboards.example/btc-eth/', beforeParse(w) {
    try { w.localStorage.setItem('bd_asset', asset); } catch (e) { /* none */ }
    w.fetch = async (u) => { const f = String(u);
      if (f.includes('/api/')) return { ok: false, status: 302, json: async () => ({}) };             // visitor without the owner login
      const rel = f.split('?')[0].replace(/^https?:\/\/[^/]+\/btc-eth\//, ''), file = fs.existsSync(path.join(PUB, rel)) ? path.join(PUB, rel) : path.join(PUB, rel.replace(/^.*\//, ''));
      if (!fs.existsSync(file)) return { ok: false, status: 404, json: async () => null };
      const b = fs.readFileSync(file, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(b) }; };
    w.SVGElement.prototype.getComputedTextLength = function () { return (this.textContent || '').length * 7; };
    Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return 900; } });
  } });
  const w = dom.window, d = w.document, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(2500);
  const CYC = { ETH: 'ethcyc', SOL: 'solcyc', BNB: 'bnbcyc' }, own = CYC[asset];
  const eth_tab_ok = Object.entries({ BTC: 'btccyc', ...CYC }).every(([c, id]) => d.getElementById(id).hidden === (c !== asset));
  for (const tab of ['patterns', 'plan', 'forecast', own || 'btccyc', 'usdtd', 'spx', 'total2']) { d.getElementById(tab).click(); await sleep(400); }
  await sleep(1200);   // the last tab drawn (TOTAL2ES) loads its JSON after the click
  // USDT.D and TOTAL2ES sit in the top switch (22 Nov 2026): picking one hides the coin's tiles and tab bar; picking the coin brings them back
  const nav = d.querySelector('nav.br-tabs'), gauge_view = nav.hidden && d.getElementById('tiles').hidden && !d.querySelector('[data-page="total2"]').hidden &&
    d.getElementById('total2').getAttribute('aria-pressed') === 'true' && ![...d.querySelectorAll('#assetSw button')].some((b) => b.getAttribute('aria-pressed') === 'true');
  // Alts page (owner, 27 Nov 2026): the Alts button, then every coin in its row; each shows the full cycle analysis for that coin
  const alts = {};
  if (asset === 'BTC') {
    d.getElementById('alts').click(); await sleep(400);
    alts.view = nav.hidden && d.getElementById('tiles').hidden && !d.querySelector('[data-page="alts"]').hidden;
    for (const c of ['XRP', 'DOGE', 'LINK', 'UNI', 'ARB', 'XLM', 'TRX']) {
      d.querySelector(`#alts-root [data-alt="${c}"]`).click(); await sleep(900);
      const R = d.getElementById('alt-' + c.toLowerCase() + '-root');
      alts[c] = { shown: !R.hidden && [...d.querySelectorAll('#alts-root > div[id^="alt-"]')].filter((x) => !x.hidden).length === 1, cards: R.querySelectorAll('.br-card').length, lines: R.querySelectorAll('svg path').length,
        now: (R.querySelector('h2') || {}).textContent || '', nan: /NaN|undefined/.test(R.textContent), price: ((R.querySelectorAll('h2')[5] || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 60) };
    }
  }
  // USDT.D page (7 Dec 2026): a USDT.D / USDT.D+USDC.D button row; the second view is the same analysis on the summed dominance
  const stable = {};
  if (asset === 'BTC') {
    d.getElementById('usdtd').click(); await sleep(400);
    const one = d.getElementById('usdtd-one-root'), R = d.getElementById('usdtd-stable-root');
    stable.first = !!one && !one.hidden && !!R && R.hidden;
    d.querySelector('#usdtd-root [data-dom="stable"]').click(); await sleep(1200);
    Object.assign(stable, { shown: !R.hidden && one.hidden, cards: R.querySelectorAll('.br-card').length, lines: R.querySelectorAll('svg path').length,
      now: (R.querySelector('h2') || {}).textContent || '', nan: /NaN|undefined/.test(R.textContent), name: /USDT\.D\+USDC\.D/.test(R.textContent),
      levels: [...R.querySelectorAll('.br-card h2')].some((h) => h.textContent === 'Levels to watch next') });
    d.querySelector('#usdtd-root [data-dom="usdtd"]').click(); await sleep(300);
    stable.back = !one.hidden && R.hidden;
  }
  d.querySelector(`#assetSw button[data-asset="${asset}"]`).click(); await sleep(300);
  const coin_back = !nav.hidden && !d.getElementById('tiles').hidden && !d.querySelector(`[data-page="${own || 'btccyc'}"]`).hidden && d.querySelector(`#assetSw button[data-asset="${asset}"]`).getAttribute('aria-pressed') === 'true' &&
    [...nav.querySelectorAll('button')].map((b) => b.id).join() === 'daily,weekly,monthly,quarterly,yearly,patterns,plan,forecast,btccyc,ethcyc,solcyc,bnbcyc';
  // D Trend Line tab (3 Dec 2026): opens on the picked coin; with BTC also every one of the 14 assets from its button row
  d.getElementById('trend').click(); await sleep(700);   // top-level button next to Alts: hides the coin's tiles and tab bar
  const trendTop = nav.hidden && d.getElementById('tiles').hidden && !d.querySelector('[data-page="trend"]').hidden && d.getElementById('trend').getAttribute('aria-pressed') === 'true';
  const TR = d.getElementById('trend-root'), trendOne = () => ({ cur: TR.dataset.cur, cards: TR.querySelectorAll('.br-card').length, charts: TR.querySelectorAll('.br-card svg').length,
    nan: /NaN|undefined|Infinity/.test(TR.textContent), title: ((TR.querySelector('.br-card h2') || {}).textContent || '').slice(0, 60) });
  const trend = { top: trendTop, first: trendOne(), assets: {} };
  if (asset === 'BTC') for (const b of [...TR.querySelectorAll('[data-trend]')]) { b.click(); await sleep(400); trend.assets[b.dataset.trend] = trendOne(); }
  d.querySelector(`#assetSw button[data-asset="${asset}"]`).click(); await sleep(300);   // back to the coin view
  const t = (s) => { const e = d.querySelector(s); return e ? e.textContent.trim().replace(/\s+/g, ' ') : ''; };
  const rows = (src) => [...d.querySelectorAll(`table[data-source="${src}"] tbody tr`)].length;
  const v = { asset, h1: t('h1'), lede: t('#lede'), status: t('#rfAt'), cg: t('#rfCg'), cmc: t('#rfCr'), fc1w: t('#fc-7 .big'), price4h: t('.tp-strip .v'),
    levels: rows('tp_levels'), spot: rows('tp_spot'), derivs: rows('derivs'), signals: rows('fc_signals'), sentiment: rows('mkt_sentiment'), events: rows('fc_events'),
    monthly: rows('monthly_grid'), checklist: [...d.querySelectorAll('table[data-source="derivs"] tbody tr')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()).filter((x) => /checklist|Flush over|Leverage steady|Funding reset|Price confirms|Squeeze over|Leverage piling in|Funding hot|Price stalls|Structure shift|Structure breaks|Structure test/.test(x)).length, futures: !!d.getElementById('plan-futures'), chk4: [...d.querySelectorAll('table[data-source="derivs"] tbody tr')].map((r) => r.textContent).find((x) => /^\s*4\. Price confirms/.test(x)) || '', refresh_hidden: d.getElementById('rfBtn').hidden && d.getElementById('ghRefresh').hidden,
    fresh: t('#fresh summary'), errors, gauge_view, coin_back, alts, trend, stable,
    // "Levels to watch next" card (28 Nov 2026) on every cycle tab drawn in this view
    lvnext: ['btccyc-root', 'ethcyc-root', 'solcyc-root', 'bnbcyc-root', 'usdtd-root', 'spx-root', 'total2-root', ...['xrp', 'doge', 'link', 'uni', 'arb', 'xlm', 'trx'].map((c) => 'alt-' + c + '-root')]
      .filter((id) => d.getElementById(id) && d.getElementById(id).querySelector('.br-card'))
      .map((id) => [id, [...d.getElementById(id).querySelectorAll('.br-card h2')].some((h) => h.textContent === 'Levels to watch next'), d.getElementById(id).querySelectorAll('.br-card').length]),
    btccyc: { gold: [...d.querySelectorAll('#btccyc-root h2')].some((h) => /BTC \/ gold ratio/.test(h.textContent)), cards: d.querySelectorAll('#btccyc-root .br-card').length, lines: d.querySelectorAll('#btccyc-root svg path').length, now: t('#btccyc-root h2') },
    ethcyc: own ? { cards: d.querySelectorAll('#' + own + '-root .br-card').length, lines: d.querySelectorAll('#' + own + '-root svg path').length, now: t('#' + own + '-root h2') } : null, eth_tab_ok,
    total2: { cards: d.querySelectorAll('#total2-root .br-card').length, lines: d.querySelectorAll('#total2-root svg path').length, now: t('#total2-root h2') },
    spx: { cards: d.querySelectorAll('#spx-root .br-card').length, lines: d.querySelectorAll('#spx-root svg path').length, now: t('#spx-root h2'), link: /What BTC can do next/.test(t('#spx-root')) },
    usdtd: { cards: d.querySelectorAll('#usdtd-root .br-card').length, lines: d.querySelectorAll('#usdtd-root svg path').length, now: t('#usdtd-root h2'), tables: d.querySelectorAll('#usdtd-root table').length },
    // the artifact host's head must be there: UTF-8 and "hidden" really hides (else the loading box and empty pills show)
    loading_box_shown: !d.getElementById('rfEmpty').hidden || !/\[hidden\]:not\(\[hidden=until-found i\]\)\{display:none!important\}/.test(d.head.innerHTML),
    utf8: d.characterSet === 'UTF-8' && t('#rfAt').indexOf('Â') < 0 };
  w.close(); return v;
}
(async () => {
  const out = [await view('BTC'), await view('ETH'), await view('SOL'), await view('BNB')];
  const noCg = (v) => (v.asset === 'SOL' || v.asset === 'BNB') && /not saved yet/.test(v.cg);   // until the CoinGlass load includes SOL and BNB
  const altBad = (v) => v.asset === 'BTC' && (!v.alts.view || ['XRP', 'DOGE', 'LINK', 'UNI', 'ARB', 'XLM', 'TRX'].some((c) => { const x = v.alts[c]; return !x || !x.shown || x.cards < 10 || x.lines < 5 || x.nan || !new RegExp("This week's read for " + c).test(x.now); }));
  const trendBad = (v) => { const ok = (x, id) => x && x.cur === id && x.cards >= 5 && x.charts >= 2 && !x.nan; return !v.trend.top || !ok(v.trend.first, v.asset.toLowerCase()) || (v.asset === 'BTC' && (Object.keys(v.trend.assets).length !== 19 || Object.entries(v.trend.assets).some(([id, x]) => !ok(x, id)))); };
  const stableBad = (v) => v.asset === 'BTC' && (!v.stable.first || !v.stable.shown || !v.stable.back || v.stable.cards < 10 || v.stable.lines < 5 || v.stable.nan || !v.stable.name || !v.stable.levels || !/This week's read/.test(v.stable.now));
  const bad = out.filter((v) => v.errors.length || stableBad(v) || trendBad(v) || v.lvnext.some((x) => !x[1]) || altBad(v) || v.spx.cards < 10 || !v.spx.link || !v.eth_tab_ok || (v.ethcyc && (v.ethcyc.cards < 10 || v.ethcyc.lines < 5 || !new RegExp("This week's read for " + v.asset).test(v.ethcyc.now))) || !v.gauge_view || !v.coin_back || /—/.test(v.fc1w + v.price4h) || !v.fc1w || v.levels < 3 || (v.spot < 3 && !/no buy zone/.test(v.chk4)) || (v.derivs < 6 && !noCg(v)) || v.signals < 8 || v.sentiment < 6 || v.monthly < 5 || (v.checklist < 15 && !noCg(v)) || v.futures || !v.refresh_hidden || v.loading_box_shown || !v.utf8 || v.usdtd.cards < 10 || (v.asset === 'BTC' && (!v.btccyc.gold || v.btccyc.cards < 10 || v.btccyc.lines < 5 || !/This week's read for BTC/.test(v.btccyc.now))) || v.total2.cards < 10 || v.total2.lines < 5 || !/This week's read for altcoins/.test(v.total2.now) || v.usdtd.lines < 5 || !/This week's read/.test(v.usdtd.now));
  console.log(JSON.stringify(out, null, 1));
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
