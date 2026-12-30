// Results of the P17.3 study, per group. Read only; needs the owner's Cloudflare login.
// Run from the folder that holds wrangler.jsonc of posters.wds.quest:
//   node <repo>/tools/pilot_report.mjs [--profile datawarsaw] [--qa] [--local]
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const REVIEW_AT = 500; // qualified visits, both groups together
export const DATABASE = 'cartographication-pilot';
export const query = (qa = false) => `SELECT variant, event, surface, COUNT(*) AS n, MIN(day) AS first, MAX(day) AS last FROM events WHERE qa = ${qa ? 1 : 0} GROUP BY variant, event, surface`;

const share = (n, of) => (of ? `${n}/${of} (${(100 * n / of).toFixed(1)}%)` : `${n}/0 (no basis yet)`);

/** Rows of `query` as counters per group. */
export function summarise(rows) {
  const out = {};
  for (const v of ['A', 'B']) out[v] = { visit: 0, exposure: 0, interest: 0, start: 0, done3: 0, surfaces: {} };
  for (const r of rows) {
    out[r.variant][r.event] += r.n;
    (out[r.variant].surfaces[r.surface] ||= {})[r.event] = r.n;
  }
  return out;
}

export function report(rows, { qa = false } = {}) {
  const sum = summarise(rows), visits = sum.A.visit + sum.B.visit;
  const days = rows.length ? `${rows.map((r) => r.first).sort()[0]} to ${rows.map((r) => r.last).sort().at(-1)}` : 'no entries';
  const lines = [`P17.3 study, ${qa ? 'QA entries only' : 'QA left out'}, ${days} (UTC)`];
  for (const [v, label] of [['A', 'A · ready-made set, €4.90'], ['B', 'B · personalised set, €9.90']]) {
    const c = sum[v];
    lines.push('', label,
      `  qualified visits              ${c.visit}`,
      `  offer seen / visits           ${share(c.exposure, c.visit)}`,
      `  interest / offer seen         ${share(c.interest, c.exposure)}   <- the comparison`,
      `  interest / visits             ${share(c.interest, c.visit)}`,
      `  projects started              ${c.start}`,
      `  saved within 3 min / started  ${share(c.done3, c.start)}`,
      ...Object.entries(c.surfaces).map(([w, s]) => `  from ${w}: ${Object.entries(s).map(([e, n]) => `${e} ${n}`).join(', ')}`));
  }
  lines.push('', qa ? 'QA entries are never part of a result.' : `Review point: ${visits} of ${REVIEW_AT} qualified visits${visits >= REVIEW_AT ? ' — reached' : ''}.`,
    'Intent only: nobody ordered or paid. Two offers are compared, not two prices of one thing.');
  return lines.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2), qa = args.includes('--qa'), at = args.indexOf('--profile');
  const profile = at >= 0 ? args[at + 1] : 'datawarsaw';
  if (!/^[\w-]+$/.test(profile)) throw new Error('not a profile name');
  const where = args.includes('--local') ? '--local' : `--remote --profile ${profile}`;
  const answer = execSync(`npx --yes wrangler@4.166.0 d1 execute ${DATABASE} ${where} --json --command "${query(qa)}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  console.log(report(JSON.parse(answer.slice(answer.indexOf('[')))[0].results, { qa }));
}
