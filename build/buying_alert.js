/* Company buying email alert (added 30 Nov 2026 at the owner's request).

   What it watches: the hint on the Forecast tab's "Companies buying BTC (treasuries)" row (build.js treasuryRow, BTC view):
   the first item of the row's change text, e.g. "Hint: buying dried up" or "Early hint: buying picking up".

   On every build:
     - reads that row from public/snapshot.json (written by build.js just before);
     - when the hint switches TO "Early hint: buying picking up" from anything else, writes an alert to
       /tmp/buying_alerts.json; the workflow's "Email ..." step opens a GitHub issue that mentions the owner, and GitHub
       emails it. No second email within 14 days of the last one (the hint can flicker as purchases are announced);
     - keeps the current hint and a log of every hint change (last 500) in history/buying.json. The first run only
       records the current hint (no email).
   The hint can only change at a build (the daily 02:40 UTC company purchases load, new candles, a Refresh).

   usage: node build/buying_alert.js        (after build/build.js)
          BUY_STATE / BUY_ALERTS / BUY_SNAP env vars override the paths (for tests).
   Any failure exits 0 with a warning, so the dashboard still deploys. Not financial advice. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PUB = path.join(ROOT, 'public');
const SNAP = process.env.BUY_SNAP || path.join(PUB, 'snapshot.json');
const STATE = process.env.BUY_STATE || path.join(ROOT, 'history', 'buying.json');
const ALERTS = process.env.BUY_ALERTS || '/tmp/buying_alerts.json';
const URL = 'https://dashboards.mbzazad.workers.dev/btc-eth/#forecast';
const WAKE = 'Early hint: buying picking up', QUIET_DAYS = 14;

function body(row, prev, at) {
  return [
    `## Company BTC buying is picking up`, '',
    `The Forecast tab's company-buying row changed from **${prev}** to **${WAKE}**.`, '',
    `**Now:** ${row.value}  `,
    `**Detail:** ${row.change.split(' · ').slice(1).join(' · ')}`, '',
    row.note.split(' ' + row.note.match(/\d+ listed companies hold/)?.[0])[0], '',
    '### What it means',
    'Companies are buying faster than their normal pace, faster than in the 4 weeks before, and more of them are joining in. This is the earliest sign on the board that treasury demand is coming back.', '',
    '### How to use it',
    '- Treat it as an **early hint, not a signal** (score 0). It fired twice since Apr 2025: on 1 Apr 2025 before BTC ran from about 85K to 111K, and on 29 Apr 2026 when BTC did not follow (−3% in 30 days).',
    '- Company buying mostly follows price (purchases are announced after they happen), so look for confirmation before acting:',
    '  - ETF net flows turning to steady inflows (same card);',
    '  - stablecoin dominance turning down from its high (Market sentiment card, Stablecoin RSI board);',
    '  - the daily / 4H structure turning up (Trade plan tab).',
    '- If buying gets heavy (1.5x normal from 12+ companies) the row says "heavy, broad buying": in 2025-26 that came late in moves, not at the start.', '',
    `Board: ${URL}  ·  Build ${at}`, '',
    '_Not financial advice._'
  ].join('\n');
}

try {
  const snap = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
  let row = null;
  for (const d of Object.values(snap.docs || {})) if (d && Array.isArray(d.rows)) { const r = d.rows.find((x) => x && x.id === 'treasuries'); if (r) { row = r; break; } }
  if (!row) throw new Error('no treasuries row in the snapshot');
  const tag = String(row.change || '').split(' · ')[0];
  const hint = /hint/i.test(tag) ? tag : 'No hint';
  const at = snap.generated || new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : { last: null, last_email: null, log: [] };
  const prev = st.last && st.last.hint;
  console.log(`Company buying hint: ${hint}${prev ? ` (saved: ${prev})` : ' (first run, no email)'}`);
  if (prev !== hint) {
    if (prev && hint === WAKE) {
      const quiet = st.last_email && (Date.parse(at.replace(' UTC', 'Z').replace(' ', 'T')) - Date.parse(st.last_email.replace(' UTC', 'Z').replace(' ', 'T'))) / 864e5 < QUIET_DAYS;
      if (quiet) console.log(`Picking up again within ${QUIET_DAYS} days of the last email (${st.last_email}): no email.`);
      else {
        fs.writeFileSync(ALERTS, JSON.stringify([{ title: `Company BTC buying picking up: ${row.value}`, body: body(row, prev, at) }]));
        st.last_email = at;
      }
    }
    st.log.unshift({ at, from: prev || null, to: hint, value: row.value });
    st.log = st.log.slice(0, 500);
    st.last = { hint, since: at, value: row.value };
  } else st.last.value = row.value;
  st.last.checked = at;
  fs.mkdirSync(path.dirname(STATE), { recursive: true });
  fs.writeFileSync(STATE, JSON.stringify(st, null, 1) + '\n');
} catch (e) {
  console.log('::warning::Company buying alert skipped: ' + (e && e.message));
}
process.exit(0);
