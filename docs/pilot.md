# Premium study (P17.3): what is measured and how to read it

A study of interest in an optional paid set, in the Transit Gallery and under My Line on
**posters.wds.quest**. Nothing is sold. The editor, every export, saved posters and projects and the daily
GTFS refresh are free and unchanged. On GitHub Pages the study does not appear: nothing there can count.

## The two offers

| | A | B |
| --- | --- | --- |
| Name | Ready-made digital set | Personalised digital set |
| Proposed price | €4.90 | €9.90 |
| Made of | two gallery designs (Warszawa M2, Helsinki 4) in every size, wallpapers, print guide | the visitor's line, stops and words in every size, the way back, wallpapers, gift card |

Contents and price differ together, so this **compares two offers**. It cannot say what a price change
alone would do.

## Definitions

- **Visit**: one browser, until 30 minutes pass without it doing anything with the study.
- **Group**: A or B, one random byte, half each, kept for the visit (reloads and tabs included). The
  invitation is the same for both and names no price.
- **Qualified visit** (`visit`): the visitor chose *Show me, and count my answer*. Not counted: visitors who
  look without being counted or ignore the invitation, browsers with Do Not Track or Global Privacy
  Control, QA and automated browsers.
- **Exposure** (`exposure`): the offer's price was on screen, in a visible tab, for one second (or the
  interest button was pressed sooner).
- **Interest** (`interest`): *I'd be interested at …* pressed. Intent, not an order.
- **Project started** (`start`): in a qualified visit, a new My Line poster begun, either by opening a
  ready-made one from the gallery (surface `gallery`) or by opening Transit Poster Studio with no line yet
  (surface `studio`). The first of a visit only.
- **Completed within 3 minutes** (`done3`): a PNG, PDF, SVG or print PDF of a poster with a My Line saved
  no more than 180 s after that start. `Print…`, mockup pictures and Save to My Studio do not count.

Each event counts once per visit, whatever is clicked again, reloaded or resent.

| Result | Numerator | Denominator |
| --- | --- | --- |
| Offer seen | exposure | visit |
| **Interest (the comparison)** | interest | exposure |
| Interest overall | interest | visit |
| Completion (guardrail) | done3 | start |

## Read the results (owner only)

There is no web page or address that returns results. They are read from the D1 database
`cartographication-pilot` with the Cloudflare login of the account, from the folder with the site's
`wrangler.jsonc` (`warsaw-digital-studio/domains/posters`):

```
node <this repo>/tools/pilot_report.mjs            # real visits, per group
node <this repo>/tools/pilot_report.mjs --qa       # test entries only
```

## Switch it off, or on

No deployment is needed; pages ask on every load.

```
npx wrangler@4.166.0 d1 execute cartographication-pilot --remote --profile datawarsaw --command "UPDATE settings SET value = 'off' WHERE key = 'enabled'"
```

`'on'` brings it back. Off, the invitation is not shown and no entry is accepted; withdrawing still works.
Delete the results after the review: `--command "DELETE FROM events"`.

## Test without spoiling the results

Open any page with `?pilot_qa=A` or `?pilot_qa=B` (`?pilot_qa=1` for a random group). The visit is marked
QA, left out of results, and stays QA until it ends. Automated browsers are marked by themselves. **The
owner and testers should always use it.**

## Review

At **500 qualified visits**, both groups together, look at the report. It is a point to look, not a test of
significance: with about 250 visits per group only large differences stand out (for example 4% against
12%). Paid orders, margin per visit, cost of acquiring a visit and refunds can only be measured after a
separate decision to sell. Intent is counted apart from all of them.

## Usability test

Ten people, at least 8 alone within 3 minutes: [usability-test.md](usability-test.md). Prepared, not yet run.
Its visits use `pilot_qa`, and its 3 minutes are its own measure, apart from `done3`.

## Limits

- Only visitors who agree are counted; they are likely keener than the rest. Rates describe them.
- A person on two devices or browsers, or back after 30 minutes, is counted again and may see the other offer.
- The address that takes entries is public: it checks origin, shape and order and caps new visits at
  2000 a day, but a determined script could add false entries. Treat sudden jumps with suspicion.
- A visit that ends before a failed entry could be resent loses that entry.
- Blockers, private windows and failed connections lower the counts in both groups alike.

## Where it lives

`js/pilot.js` (logic), `js/pilot-card.js`, `js/pilot-ui.js` and `pilot.css` (page), `server/pilot.js` and `server/schema.sql`
(Worker route `/pilot/*` and D1), `tools/pilot_report.mjs`, `tests/pilot.test.mjs`. The Worker of
posters.wds.quest imports a copy of `server/pilot.js`; copy it again when it changes. To remove the study:
switch it off, then remove the `data-pilot-slot` elements and their script and style lines (until then the page briefly
keeps a blank space where the invitation was).
