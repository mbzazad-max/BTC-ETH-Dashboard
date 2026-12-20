# Crypto Dashboard (was BTC & ETH dashboard)

The Crypto Dashboard (named "BTC & ETH" until 20 Dec 2026; originally the Claude artifact "Bitcoin Dashboard"), rebuilt on GitHub and shown on Cloudflare.
Claude only loads data; it does not run the dashboard's logic. Spot only: there are no futures plans.

- **Data**: read from the shared repo `mbzazad-max/market-data`, closed candles only.
  - BTC: the stored Coinbase BTCUSD history (TradingView, loaded once on 13 Nov 2026: 1D from Dec 2014, 4H from Aug 2024), then every newer candle from Binance BTCUSDT (laptop upload). No TradingView calls for BTC after the first load.
  - ETH: Binance ETHUSDT 1D and 4H, from your laptop upload.
  - SOL and BNB (added 14 Nov 2026): Binance SOLUSDT and BNBUSDT 1D and 4H, from your laptop upload. The coin switch and these coins come from the fixed edits in tools/page.js; the original page file is unchanged.
  - Gauges: CRYPTOCAP USDT.D, USDC.D and TOTAL2ES (4H, made into daily), the same files the daily 11:30 TradingView task already loads for other dashboards. The page's "Alt market cap (TOTAL2)" gauge shows TOTAL2ES (alts without stablecoins); BTC dominance is left out (context only on the page).
  - Readings: US macro calendar and CoinMarketCap (daily 11:30 Claude task), and CoinGlass BTC and ETH (daily CoinGlass Claude task).
  - Nothing is fetched twice: series used by other dashboards are shared.
- **Logic**: all of it stays in the original page, which runs unchanged in the browser. `public/index.html` is the artifact page plus two script tags: `shim.js` (the saved snapshot, read-only, in place of the claude.ai database) and `cloud.js` (Refresh button and freshness strip). The original is `reference/index.original.html`, and every run checks it against `reference/PAGE_SHA256SUMS` (`node tools/check_page.js`).
- **Build**: `build/build.js` turns the shared candles and readings into the documents the page's own Refresh saves (`public/snapshot.json`), using the page's own rules. Weekly and monthly bars are made from closed days, and gauge days from closed 4H candles.
- **Address**: none of its own. It opens at `/btc-eth/` on the home site (the address kept its old name when the dashboard was renamed, so links, alert emails and the public Access rule keep working) (repo `dashboards`), which holds the one login lock.
- **Runs**: when market-data gets new candles or readings, once a day as a safety net (01:15 UTC), or when Refresh is pressed. If nothing new arrived, nothing is rebuilt.
- **Safety**: a source that cannot be built keeps its last good version. It is listed in `public/freshness.json` and the page shows "kept from an older refresh". If validation fails, nothing is written.
- **Spot buy checklist** (`build/checklist.js`, after the build): four checks per coin added at the end of the CoinGlass table on the Trade plan tab:
  1. Flush over: long liquidations under $20M in 4h and $5M in 1h.
  2. Leverage steady: open interest 4h change within ±1%.
  3. Funding reset: OI-weighted funding at or below 0%.
  4. Price confirms: the last closed 4H close at or above the floor of the page's own 1D buy zone, with the page's 4H RSI above 30.
  5. Structure shift (added 15 Nov 2026, **required**): a bullish 4H market structure shift (`build/structure.js`): price swept a swing low inside the 1D buy zone, then a 4H candle closed above the last lower high, with displacement (a fair value gap, or a candle body of 1.2× ATR). It shows the entry (middle of the FVG, or a retest of the broken level) and the stop (below the sweep low), and stays valid 5 days unless a 4H close goes below the sweep low.
  Verdict: no structure shift = **Wait** (a tiny starter only when 3+ other checks are green and the weekly trend is up). With it: 3–4 green = starter buy at the MSS entry, 5/5 = main buy; half size when the 1D trend is down.
  When the page finds no support zone below price ("No qualified support", e.g. SOL at new lows), there is no 1D plan: checks 4 and 5 turn red with that reason and the verdict is **Wait: no support zone below price**; the sell list then uses the nearest resistance zone from Key levels.
  Below it, a mirror **spot sell / trim checklist** (take some profit, never short):
  1. Squeeze over: short liquidations of at least $50M in 24h that have faded below $20M in 4h and $5M in 1h.
  2. Leverage piling in: open interest up 2% or more in 4h.
  3. Funding hot: funding at or above 0.03%.
  4. Price stalls: a 4H close at or above the floor of the page's 1D sell zone, with 4H RSI at or above 70.
  5. Structure breaks: a bearish 4H MSS from the sell zone; a bigger profit needs it (5/5).
  Thresholds 1–3 of both lists are rules of thumb, not backtested: free open-interest and funding history isn't available, and the daily CoinGlass readings kept in market-data build that history. Spot only, not financial advice.
- **Structure test** (`build/structure_test.js`, before the checklist): replays two ways of buying the page's own 1D buy zone on closed 4H candles since 1 Jan 2025: *zone only* (limit buy at the middle of the zone, the page's stop) and *zone + MSS* (buy only after a 4H structure shift whose sweep reached the zone, at its FVG entry, stop below the sweep low), both to the page's Target 1. Each day's zone, stop and target are what the original page's engine showed that day (run in jsdom on that day's closed candles; checked identical to the build's own documents). Day plans are kept in `history/plans.json`, so a build only works out new days. Results (win rate to Target 1, average R, and the average without the single best trade) are shown as "Structure test" rows under the checklists. First run, 15 Nov 2026, all 4 coins: zone + MSS 25% to T1, avg +0.91R (24 trades; +0.18R without its best trade) vs zone only 7%, −0.06R (180 trades). The MSS sample is small: a lean, not proof.
- **Closed candles only**: prices are the last closed 4H and daily candles. This week, month and year run to the last closed day.

Tests (need `npm i jsdom@24 d3@7.9.0` in some folder):
- Parity, the original page's own Refresh vs build.js on identical data: `node tests/parity.js <market-data dir> <node_modules dir>`. 13 Nov 2026: all 20 saved documents identical.
- Render, the Cloudflare page for BTC and ETH: `node tests/render.js <node_modules dir>`.

## Bull case / Bear case email alerts (18 Nov 2026)

**Minor levels in the Bull / Bear case (20 Nov 2026, tools/page.js edit 6).** Where there is no qualified zone (3+ methods) on a side, or price or the next qualified zone is more than 1.5 daily ATR away, the Trade plan's Bull / Bear lines list the nearest minor levels (1–2 methods, within 35%, up to 4) with what each is and its timeframes, e.g. "No qualified support (3+ methods) below. Nearest minor levels (1–2 methods): price gap 1,646–1,695 (1D); swing low 1,506 (1D+1W+1M, 1-year low)". The Forecast's breakdown/breakout targets use them when no qualified zone lies beyond the trigger. Buy zones, Key levels, the checklists and the Bull / Bear alert levels still use 3+ method zones only.

`build/levels.js` runs on every build after `signals.js`. For BTC, ETH, SOL and BNB it runs the original page's engine (in jsdom, like `structure_test.js`) on the candles closed by the end of each UTC day and stores the Trade plan's two lines with their exact levels in `history/levels.json`. When a new daily candle closes **above the Bull case level** or **below the Bear case level** that the page showed the day before, the case is logged as active. Only on such a day (owner's choice) the workflow opens ONE GitHub issue that mentions the owner, so GitHub emails it (same as the checklist alerts): the active cases in the title, and for each such coin the close, the line it broke and the new lines. Quiet days send nothing; never twice for the same close; the first run only sets the starting point. Test: `node tests/levels.js <node_modules> <market-data>`.

## USDT.D row (20 Nov 2026)

Owner's request: USDT.D on its own in the Market sentiment card, right under Stablecoin dominance (USDT + USDC), same columns (now, 1D/7D/30D change, trend, 90-day range read). Context only (tilt 0), so the overall tilt and the Forecast are unchanged and stablecoin dominance is not counted twice. One edit in tools/page.js; data is the gauge_usdtd series the page already loads.

## USDT.D tab (21 Nov 2026)

Owner's request: a tab after Forecast that shows how USDT.D behaves around its 20/50/100/200 SMAs on the daily and weekly charts in BTC bull and bear markets (2020–21 bull, 2022 bear, 2023–25 bull, the bear since Oct 2025), and 2022 vs now.

- `build/usdtd.js` (every build, after levels.js) writes `public/usdtd.json` from market-data only: USDT.D daily = the stored `tv/CRYPTOCAP_USDT.D/1D` history, then days made from closed `tv/CRYPTOCAP_USDT.D/4H` candles (same rule as build.js); weekly = Monday weeks of those days (the current week shown as forming); BTC closes (Coinbase BTCUSD, then Binance BTCUSDT) for context. It writes nothing when the result is unchanged, and keeps the last good file on any failure.
- Regimes are fixed BTC cycle dates (closes): top 8 Nov 2021, bottom 21 Nov 2022, top 6 Oct 2025; the last one runs to today until a new date is added to `REGIMES`.
- Measures: share of closes above each SMA; "support held" / "resistance held" (a bar that came from one side and reached the SMA, low/high within 1%, then closed back on its side); weekly 50W/100W/200W closes and SMA crosses since 2020; swing lows (bears) and highs (bulls) with the nearest SMA; stretch over the SMAs at the 2022 peak and today; how the 2022 peak unwound.
- `public/usdtd.js` draws it (d3 chart with Daily/Weekly and 1Y/3Y/since-2020). `tools/page.js` edits: the tab button, the page section, draw() hands the tab to `window.__usdtd`, `#usdtd` opens it. The original page is unchanged.
- **This week's read** (box at the top of the tab): a rule-based verdict for crypto from USDT.D: Bull (weekly close below the 100W), Turning bull (below the 50W, above the 100W), Bear, possibly ending (above the 50W, turned back near the prior peaks and a daily close below the 20D or 50D), Bear (above the 50W and 100W, 50W over 100W), Turning bear (above the 100W, 50W still under it). Uses the last closed week and the last closed day; shows the checks, what changed since last week, the last 8 weeks and every change since Jun 2021.
- **Top watch / Bottom watch** (owner, 21 Nov 2026): after the latest USDT.D 90-day closing high (top watch; USDT.D top = crypto bottom or relief rally) or low (bottom watch; USDT.D bottom = crypto top or pullback), six signs in the order they usually fire: daily close beyond the 20D, the 50D, 20D crossing the 50D, weekly close beyond the 20W, daily close beyond the 200D, weekly close beyond the 50W. Each shows when it fired and its past record since Apr 2019 (counted once per 90-day extreme, within 120 days): USDT.D then moved 20%+ the other way within 180 days, and the extreme stayed the top/bottom for 4 months. Plus a weekly RSI(14) divergence check against the strongest (weakest) week 8-52 weeks earlier, the clue that marked the Nov 2022 final top.
- **2018 bear and the launch years** (owner, 21 Nov 2026): regimes now start with Bull 2017, Bear 2018 and Rally 2019 (flagged "launch years": USDT supply grew many times over, so USDT.D rose whatever crypto did and never closed a week below its 100W from 2017 to Dec 2020). "Past bears vs now" compares 2018, 2022 and now (USDT.D peaked in week 52 after the BTC top both times, within 0-2 weeks of the BTC bottom). Crosses, the read's record and the watch records start in 2017 (the 100W exists from Feb 2017); the chart has a "Since 2017 (log)" view.
- **BTC in the watches** (owner, 21 Nov 2026): each sign shows BTC's close the day it fired and the change since the USDT.D high/low, the card shows BTC at the extreme vs now, and the past record adds "BTC by then": BTC's median move from the USDT.D extreme to the sign (what waiting for that sign usually cost).
- **Early warning (daily)** (owner, 21 Nov 2026): a fast layer at the top of each watch card, after the latest USDT.D 30-day closing high/low: RSI(14) divergence at the extreme (setup), divergence then a close beyond the 10D (★ best early sign for tops), key reversal, close beyond the 10D, swing break (close beyond the 7-day low/high before the extreme; ★ for bottoms), close beyond the 20D. Past record since Jun 2017: USDT.D moved 10%+ the other way within 60 days, held 60 days, days after the extreme, BTC's move by then and over the 30 days after, plus a "no sign" baseline. Calls short-term crypto bounces/pullbacks; the slower 90-day layer below it judges the cycle turn.
- **Watches restart after each turn** (owner, 21 Nov 2026): the slow Top/Bottom watch tracks its own latest 90-day extreme unless the opposite watch turned more recently; then it restarts and follows the running extreme since that turn ("Waiting" on the day of the turn, "Restarted" while USDT.D keeps moving away), keeping the old episode as "previous". All signs count only as crosses (USDT.D was on the other side of the level after the extreme), and weekly signs fire only when a week closes. Replay with `USDTD_ASOF=YYYY-MM-DD USDTD_OUT=/tmp/x.json node build/usdtd.js <market-data>` (checked on Nov 2022 - Dec 2023).
- **Every USDT.D top and bottom** (owner, 21 Nov 2026): `swings` in usdtd.json, one per swing between a 90-day high and the next 90-day low (29 since Jun 2017): the extreme with BTC, the fast and slow signs (first cross, BTC then and change), and the move to the next swing; the last one is open. `history/usdtd_log.json` (committed by the workflow) is the permanent log: every sign and every closed swing, with the time it was written; the first run filled it from history (live=false), later entries are live (● on the page).
- `tests/render.js` now also opens the USDT.D tab for every coin.

## BTC cycle tab (21 Nov 2026)

Owner's request: the same analysis as the USDT.D tab, for BTC itself, in a "BTC cycle" tab after USDT.D.

- `build/usdtd.js` is now one engine for both tabs: `node build/usdtd.js <market-data> --asset=btc` writes `public/btccycle.json` and `history/btc_log.json` (BTC = Coinbase BTCUSD daily from Dec 2014, then Binance BTCUSDT; records from Sep 2015). For BTC the bear side of an SMA is below it, the turning points are swing highs in bears and lows in bulls, and "past bears vs now" compares the 2018 and 2022 BTC lows (depth from the top, weeks, distance from the SMAs, how BTC got back above them).
- BTC weekly read: below the 100W = Bear; in a Bear, holding near the prior year's low with a daily close back above the 20D or 50D = Bear, possibly ending (fired Dec 2018 at $3.9k, Jul–Nov 2022 at $17–21k, Jun 2026); below the 50W but above the 100W = Turning bear; above both with the 50W under the 100W = Turning bull; else Bull.
- Look-ahead fix for both tabs (21 Nov 2026): "possibly ending" compares with the prior year's peak (USDT.D) / low (BTC) as known on each day, not with peaks found later. The USDT.D record now shows more of these (2 hits since 2021, several false alarms).
- `public/usdtd.js` is one renderer for both tabs (`window.__usdtd`, `window.__btccyc`); the ★ fast sign is the one with the best record on each side. tools/page.js edits add the tab, its section and the draw() hook. `tests/render.js` opens both tabs.

## Swing vs cycle (21 Nov 2026)

The slower layer of each watch is now called **Swing confirmation**: it fires on every 90-day swing (BTC about 2.4 a year, USDT.D about 3 a year since 2017), and only 5 of 21 BTC swings were cycle tops or bottoms. Its statuses read "Swing top/bottom likely in". Each watch now has a **Cycle** line from the weekly read: whether a confirmed swing here could also be the cycle turn, and which weekly closes would show it (e.g. after the Nov 2022 low: 20W Jan 2023, 50W Mar 2023, 100W Oct 2023). The swings table tags the BTC cycle tops and bottoms (Dec 2017, Dec 2018, Nov 2021, Nov 2022, Oct 2025).

## TOTAL2ES tab (22 Nov 2026)

A "TOTAL2ES" tab after "BTC cycle": the same engine and renderer (`build/usdtd.js --asset=total2es`, `window.__total2` in `public/usdtd.js`) on TradingView CRYPTOCAP:TOTAL2ES, the altcoin market cap without BTC and stablecoins. It reads like BTC (up = bullish): weekly read (below the 100W = Bear, …), bottom watch first while it makes lows, top watch, fast early warning, every swing since 2015 (permanent log `history/total2es_log.json`), SMA behaviour by BTC market, weekly crosses, past bears, turning points. BTC stays as the context column.
Data: the daily history from Apr 2014 was fetched once from TradingView and stored in `history/total2es_1d.csv` (to 20 Nov 2026); new days are made from the closed 4H candles the PC uploads to market-data (`tv/CRYPTOCAP_TOTAL2ES/4H`). Output `public/total2es.json`. Engine flags: `UP` (price-like direction, BTC and TOTAL2ES), `IS_BTC`, `IS_T2`; renderer: `B` (price-like), `OB` (BTC itself), `T2`.

## USDT.D and TOTAL2ES in the top switch (22 Nov 2026)

Owner's request: USDT.D and TOTAL2ES are their own tabs next to BTC / ETH / SOL / BNB instead of page tabs under each coin; BTC cycle stays a page tab. A second button group (`#gaugeSw`) sits beside the coin switch. Picking USDT.D or TOTAL2ES hides the coin's headline, price tiles and tab bar and shows that page (same content, same renderer); picking a coin brings them back on the coin tab you were on. `#usdtd` and `#total2` links still open them. One tools/page.js edit (plus the switch and tab-bar edits); `tests/render.js` checks both directions for every coin.

## ETH cycle tab (22 Nov 2026)

Owner's request: the BTC cycle analysis, same logic, for ETH, as a tab under ETH. A page tab "ETH cycle" after "BTC cycle", shown only while ETH is the coin (switching away while on it goes to BTC cycle).
- Engine: `node build/usdtd.js <market-data> --asset=eth` -> `public/ethcycle.json`, permanent log `history/eth_log.json`. Same rules as BTC (weekly read, bottom/top watch, early warning, every swing, SMA behaviour, weekly crosses, past bears vs now, turning points); BTC is kept as the context column (like TOTAL2ES).
- ETH's own cycle dates (closes): low 21 Oct 2015, top 13 Jan 2018, bottom 15 Dec 2018, rally high 26 Jun 2019, low 12 Mar 2020, top 8 Nov 2021, bottom 18 Jun 2022, top 22 Aug 2025. Regimes, "past bears vs now" (2018: top→bottom 48 weeks, −94%; 2022: 32 weeks, −79%) and the swing tags use them.
- Data: Kraken ETHUSD daily 7 Aug 2015 – 16 Aug 2017, fetched once from TradingView and stored in `history/eth_1d.csv` (Binance ETHUSDT starts 17 Aug 2017, too late for a 100W/200W in the 2018 bear; on the hand-over day Kraken closed 300.79, Binance 302.00), then the dashboard's own Binance ETHUSDT 1D from market-data. The 100W exists from Jun 2017, the 200W from May 2019.
- Renderer: `window.__ethcyc` in `public/usdtd.js` (flag `ET`). BTC, USDT.D and TOTAL2ES outputs checked byte-identical (apart from the build time) before and after the engine change.

## SOL and BNB cycle tabs (22 Nov 2026)

Owner's request: the same cycle analysis for SOL and BNB, each under its own coin. Page tabs "SOL cycle" / "BNB cycle" after "BTC cycle", shown only while that coin is picked (the ETH / SOL / BNB cycle tab follows the coin switch; BTC goes to BTC cycle).
- Engine: `--asset=sol` / `--asset=bnb` -> `public/solcycle.json`, `public/bnbcycle.json`, logs `history/sol_log.json`, `history/bnb_log.json`. Data: the dashboard's own Binance SOLUSDT (from 11 Aug 2020) and BNBUSDT (from 6 Nov 2017) daily candles; nothing new is fetched.
- Own cycle dates (closes). SOL: low 23 Dec 2020, top 6 Nov 2021, bottom 29 Dec 2022, top 18 Jan 2025 (one past bear: 60 weeks, −96%). BNB: top 6 Jan 2018, bottom 7 Dec 2018, rally high 21 Jun 2019, low 12 Mar 2020, top 3 May 2021, bottom 18 Jun 2022, top 8 Oct 2025 (2018: 48 weeks, −80%; 2021–22: 59 weeks, −71%).
- Short histories: SOL's 100W starts Jul 2022 and 200W Jun 2024; BNB's 100W Sep 2019 and 200W Aug 2021. The weekly read and its record start there.
- Renderer: one coin table (`COINS` in public/usdtd.js) holds each coin's dates and wording; ETH moved onto it. Coin tabs ("weekly 200W ... came near the bottom") no longer quote BTC's history.

## One cycle tab per coin (22 Nov 2026)

Owner's request: BTC cycle shows only under BTC; ETH / SOL / BNB show only their own cycle tab. Switching coin while on a cycle tab goes to the new coin's own one; a `#btccyc` / `#ethcyc` / `#solcyc` / `#bnbcyc` link opens the cycle tab of the coin you have picked. Checked the same day: ETH / SOL / BNB prices equal the market-data candles, every daily and weekly SMA recomputed independently matches, the cycle dates are the real highest/lowest closes, the drawdowns and week counts match, and the BTC context column equals the BTC cycle tab.

## S&P 500 tab (26 Nov 2026)
A third market button next to USDT.D and TOTAL2ES (`#spx`). `build/usdtd.js --asset=spx` runs the cycle engine on Market-Data `tv/SP_SPX/1D`
(TradingView SP:SPX, from Dec 2010) with the S&P's own cycle dates, and `build/spxlink.js` adds "What BTC can do next, from the S&P 500":
BTC's next 7/30 days in each S&P state and after each S&P early sign since Sep 2015, plus the 60-day BTC–S&P correlation.
Output `public/spxcycle.json`, log `history/spx_log.json`. The S&P trades Mon–Fri: day counts are trading days and a week closes on its
last trading day.

## Alts page (27 Nov 2026)
Owner's request: the BTC cycle analysis (#btccyc) for XRP, DOGE, LINK, UNI, ARB, XLM and TRX, under one **Alts** button next to S&P 500 in the market switch (`#alts`; `#alts-<coin>` opens one coin). A row of coin buttons picks the coin; each shows the same cards as the BTC cycle tab (weekly read, bottom/top watch with the early warning, every swing, SMAs now, chart, SMA behaviour by the coin's own bulls and bears, weekly crosses, past bears vs now, turning points). BTC is the context column.
- Engine: `node build/usdtd.js <market-data> --asset=<xrp|doge|link|uni|arb|xlm|trx>` -> `public/<coin>cycle.json`, permanent log `history/<coin>_log.json`. Same rules and code path as ETH / SOL / BNB; the existing tabs' outputs were checked byte-identical before and after (apart from the build time).
- Per-coin settings in `config/alts.json`: Market-Data series, cycle dates (each coin's own highest/lowest daily closes), regimes, past-bear labels and the page wording. To add a coin: add it there and to `order`, to `ALTS` in public/usdtd.js, to the build.yml loop and to Market-Data `dashboards.json` uses.
- Data (nothing new fetched): Market-Data `binance/<COIN>USDT/1D`; XRP before 4 May 2018 = the stored `tv/BITSTAMP_XRPUSD/1D` history (frozen, from Aug 2013). Prices under $1 keep 6 significant digits.
- Short histories: DOGE from Jul 2019, LINK Jan 2019, UNI Sep 2020, ARB Mar 2023 (no 200W yet, no past bear), XLM May 2018 (after its Jan 2018 top), TRX May 2021. The weekly read starts when each coin's 100W exists.
- Rebuilds: Market-Data `dashboards.json` lists the 7 daily series, so a new daily candle rebuilds the board. They are not in `public/freshness.json`, so Check dashboards does not watch them (same as the cycle tabs' other inputs).
- `tests/render.js` opens the Alts page with BTC selected and checks each of the 7 coins.

## Cycle early-sign email alerts (27 Nov 2026)
Owner's request: an email when any cycle-tab asset shows at least two early, or two daily/weekly swing, bottom or top signs. `build/cycle_alerts.js` runs after the cycle tabs on every build and reads the "⚡ Early warning (daily)" block of BTC, ETH, SOL, BNB, the 7 alts, S&P 500, USDT.D and TOTAL2ES.
- Episode = one live 30-day closing low (bottom) or high (top). A sign counts once fired (the RSI divergence setup included; the baseline row not). Expired episodes (30+ days without a new extreme) never alert.
- Email 1: the episode reaches 2+ fired signs. Email 2: the ★ swing break fires later (if it was not already in email 1). At most two emails per episode.
- Same delivery as the checklist alerts: a GitHub issue mentioning @mbzazad-max, opened by the workflow's email step; GitHub emails it.
- State in `history/cycle_alerts.json` (per episode: signs fired, alerts sent; log of every alert). Prices in the email are the asset's own closes from its tab's daily series.
- Also the slower **🧭 swing confirmation (daily + weekly)** signs after the 90-day extreme (20D, 50D, 20D/50D cross, 20W, 200D, 50W): email 1 when 2+ have fired, email 2 when the first weekly sign (20W or 50W) fires later. A swing episode can stay open for months, so it emails only if its newest sign fired within the last 10 days; older ones are recorded silently.
- First run sends the episodes already at 2+ (on 27 Nov 2026: early bottoms SOL, XRP, LINK after the 20 Nov lows, early top TRX after the 29 Oct high, swing top ARB after the 22 Sep high; UNI's swing top recorded without email, newest sign 15 Nov).

## Levels to watch next + email alerts (added 28 Nov 2026, owner's request)
- Every cycle tab (BTC, ETH, SOL, BNB, the 7 alts, S&P 500, USDT.D, TOTAL2ES) has a **Levels to watch next** card under the two
  watch cards: the same list as the Metal Cycle page. Upside: the live early bottom signs not fired yet (10D, key reversal, 20D,
  swing break), the bottom swing-confirmation signs not fired yet (20D, 50D, 20W, 200D, 50W) and the 100W while the weekly close
  is below it. Downside: the latest 30-day low, the 200W while above it, and the live early top signs not fired yet. Nearest first.
- `build/levels_next.js` builds it from each tab's own JSON (nothing new fetched) with `build/levels_core.js` (byte-identical copy
  in repo Metal) and writes `public/levels_next.json` (only when a list changed); `public/usdtd.js` draws the card.
- Email: each build compares the list saved last time (`history/levels_next.json`) with the new closed candles. A level triggers
  when the listed sign has now fired in the same episode, a new weekly close is above its 100W / under its 200W, or a new daily
  close is under the 30-day low. One email per tab per build lists every level that triggered plus the next levels (GitHub issue
  mentioning the owner, the same email step as the other alerts). The first run only saves the lists.
- `tests/render.js` checks the card is on every cycle tab.

## D Trend Line tab (3 Dec 2026)
Owner's request: the Stocks dashboard's "D Trend Line" tab (claude/stocks/D Trend Line - Asset Template.md, Parts B and C) for every asset on this dashboard, on **4H, 1D and 1W**, updated with every build. A top-level button after Alts in the market switch (moved there from the coin tab bar the same day at the owner's request; `#trend`, `#trend-<asset>`); inside it a row of buttons picks any of the 19 assets (BTC, ETH, SOL, BNB, XRP, DOGE, LINK, UNI, ARB, XLM, TRX, USDT.D, USDT.D+USDC.D, TOTAL, TOTAL2ES, STABLE.C, S&P 500, Gold, Silver). It opens on the coin picked in the top switch.
- Engine: `build/trendlines.js`, a copy of the Stocks engine (repo ASX build/trendlines.js, same rules) with one shared addition, the 4H timeframe: pivots 5 bars, margin / target / pole = CBA's daily sizes ×0.4, lines live 120 days (found within 90), touch horizon 10 days, break follow-through 4 days, chart 60 days; day counts × bars per day (6 for crypto, about 2 for the S&P 500's session bars). Robustness re-runs include 4H (pivots 3/8 bars).
- Runner: `node build/trend.js <market-data> [--force] [--only=btc,eth]` writes `public/trend/<id>.json` and `public/trend/index.json`. Only assets with new candles are reworked (about 23 s for all 14); a failure keeps the last good file. Drawn by `public/trend.js` (tools/page.js edit 12).
- Data: the dashboard's own market-data series (closed candles). BTC 1D = Coinbase BTCUSD then Binance; BTC 4H = Binance BTCUSDT (from Aug 2017, longer than the stored Coinbase 4H). ETH 1D with the Kraken history. XRP 1D with the Bitstamp history. USDT.D / TOTAL2ES days from closed 4H candles after the stored daily history (4H from Jan / Jul 2024 only, so their 4H record is thinner). Weeks = closed Monday weeks.
- Scale per asset (template Part B 2): weekly volatility of the last 5 years / CBA's 3.06%, kept between 0.25 and 5 (stocks used 0.75–2.5; ARB and XLM reach 5; STABLE.C, under 1% a week, is the only one below 0.75 at 0.31). First run: BTC 2.22, ETH 3.02, SOL 4.48, BNB 2.38, XRP 3.83, DOGE 4.59, LINK 3.77, UNI 4.33, ARB 5, XLM 5, TRX 2.17, USDT.D 2.07, TOTAL2ES 2.77, S&P 500 0.77 (stocks: 0.78).
- USDT.D is shown as the mirror of crypto: its support = a crypto trim zone, its resistance = a crypto buy area, breaks read risk-on / risk-off.
- Crypto has no earnings or ex-dates: a latest break on an FOMC decision day (or the day after) is flagged instead; the method card names the next FOMC and CPI from the US calendar.
- `tests/render.js` opens the tab for each coin and, with BTC, all 14 assets.
- USDT.D+USDC.D (added 3 Dec 2026, owner): stablecoin dominance, the sum the dashboard's gauge shows, read in reverse like USDT.D. Daily = USDT.D + USDC.D per closed day (USDC 0 before its Dec 2018 history; four near-zero 2019 USDC prints replaced by the prior close); 4H only from Jan 2026, where the USDC.D 4H history starts, so its 4H record is short. Highs / lows are the sums of the two highs / lows (approximate).
- TOTAL and STABLE.C (added 3 Dec 2026, owner). TOTAL: daily history from Mar 2014 fetched once from TradingView into `history/total_1d.csv` (to 2 Dec 2026; within 0.05% of the market-data 4H days on all 855 overlapping days), then days from closed `tv/CRYPTOCAP_TOTAL/4H` candles. STABLE.C (total stablecoin market cap): TradingView has it only from 19 May 2025, daily and 4H alike, so its days come from `tv/CRYPTOCAP_STABLE.C/4H` and its daily / weekly records are too short to judge yet; not a mirror (a rising stablecoin cap = money waiting to buy crypto). Market-Data dashboards.json now lists TOTAL, STABLE.C and the 7 alts' 4H for this dashboard, so their new candles rebuild it.
- Gold and silver (added 3 Dec 2026, owner): daily and weekly only (no 4H, as asked), from market-data `tv/TVC_GOLD/1D` and `tv/TVC_SILVER/1D` (from Jan 2008); weeks close on Friday. Scale gold 0.8, silver 1.65. Market-Data dashboards.json lists both for this dashboard.

## BTC / gold ratio bottom watch (13 Dec 2026)
Owner's request: on the BTC cycle tab, a card that tracks BTC priced in gold ("when the BTC/gold ratio bottoms, BTC has bottomed"), right under This week's read.
- `build/btcgold.js` (every build, after the BTC cycle tab) writes `public/btcgold.json` from market-data only: BTC = Coinbase BTCUSD then Binance BTCUSDT daily closes; gold = `tv/TVC_GOLD/1D`, its last close carried over weekends and holidays (at most 4 days). Ratio = ounces of gold per BTC; weeks close on Sunday like BTC. Nothing is written when the result is unchanged; any failure keeps the last good file.
- Floor watch: floor = the lowest daily close since this cycle's ratio peak (17 Dec 2024). A close within 2% under the floor is a retest; more than 2% under it is a break and starts a new floor (both past bears retested their floor within 0.3%, 6–8 weeks after the BTC low). Status: New low, Holding the low (n of 3 weekly closes), Bottom likely in (3 Sunday closes held), Bottom confirmed (then a daily close back above the 200D SMA). Shows the due dates, the break level and its BTC price at today's gold.
- 2018 and 2022 vs now: ratio peak, floor and retest, fall and weeks, the BTC low (the floor day both times), weekly RSI, when 3 held closes and the 200D fired and BTC's gain from its low by then, and the false alarms (earlier floors that held 3 weeks and then broke, 3 in each bear). Charts: the weekly ratio for 3 years with the floor and the 50D/200D; each bear as % of its ratio peak by weeks.
- First run (13 Dec 2026): ratio 12.77 oz on 12 Dec, floor 11.35 oz on 5 Dec 2026 (−71.7% from the peak; 2022 fell −75.5%), New low, 0 of 3; the weekly closes due 13, 20 and 27 Dec; break under 11.12 oz.
- `tests/render.js` checks the card is on the BTC cycle tab. Market-Data `dashboards.json` already lists `tv/TVC_GOLD/` for this dashboard, so a new gold candle rebuilds it.
