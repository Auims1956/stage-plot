# Nashville Music Scoring — Stage Plots

A browser app for laying out orchestra stage plots. The drawing is a top-down plan: each player is a line icon, on a 1 ft stage grid, with clearance zones you can turn on when you need them. The stage itself has no titles, labels, or dimension text.

## Run it

```bash
npm install
npm run dev
```

Open http://127.0.0.1:4737

To open the plotter on a Windows PC with no install, use `release/stage-plot.html`. Double-click it. It runs from the file itself. Plots stay in that browser’s local storage. Rebuild it with `npm run build`.

`npm run build` typechecks and writes `release/stage-plot.html`. Without the account server, plots stay in this browser.

## Accounts

```bash
npm run dev:api
npm run dev
```

The API listens on port 8787. The dev server proxies `/v1` to it. With no `DATABASE_URL`, accounts are stored in `data/stageplots.sqlite`. Sign in from the toolbar. The same email and password work on another browser once this API is the one both browsers use.

A hosted deploy is one Node service plus Postgres. `render.yaml` is a Render blueprint: web service `nashville-stage-plots` and database `stageplots`. The service builds the page and serves it with the API, so the site is one HTTPS origin.

Required environment variable:

- `DATABASE_URL` — Postgres connection string. The blueprint fills this in from the Render database.

Render also sets `PORT` and `NODE_ENV`. No mail provider and no payment key are required. Cloud save uses email and a password (stored only as a scrypt hash). A magic-link email would need a mail service later. Subscriptions can sit on the `users.plan` column (`free` or `paid`) without a second user table.

## What you can do

- Set the stage in feet or meters. The grid defaults to a line every 1 ft (a saved plot that still has the old 2 ft grid is updated to 1 ft on open). Every 5 ft line is darker, and every 10 ft line is heavier. Snap follows that grid; 6-inch snap is the finer option. Shapes are a rectangle, a trapezoid front, or a curved apron. Risers are dotted zones.
- Drag players from the palette. They face the conductor, who always sits at the front center. Turn facing off per player by rotating the handle (hold Shift to snap to 15°). Re-aim one player or everyone.
- Every player is scaled so the head matches the violinist. Violin, viola, cello, and brass chairs are 18 in wide by 24 in deep, with 24 in between chairs (42 in center to center). Woodwind and horn chairs are 24 in square, with 18 in between (42 in center to center). Bass stools stay 24 in square, with 24 in between (48 in center to center). The stand’s near edge is 24 in in front of a string, bass, or brass chair, and 18 in in front of a woodwind or horn. The next row sits directly behind that stand: 5 ft for strings, basses, and brass, and 4.5 ft for woodwinds and horns. Players closer than the minimum are outlined amber, then red.
- A music stand is part of each player icon. The conductor, harp, and piano do not get that stand. A violin, viola, or cello desk is one item: two 18 in chairs with 24 in of clear space between them, and one stand centered on the pair. Ungroup splits a desk into two players.
- Sizes live in **Sizes**. “My defaults” is what the next plot starts from and is saved in this browser. “This plot” overrides one session. **Reset** restores the studio table (the midpoint of each published range).
- Templates: Standard strings 10-8-6-6-4, Full orchestra, and Chamber orchestra. Save your own, duplicate, delete, and move plots as JSON.
- Export PNG, PDF, or SVG. The file is the drawing only: no title block and no captions. Undo, redo, duplicate, arrow-key nudge, zoom, and pan are on the toolbar.

## Icons

Drawings are in `src/icons/assets/`, one file per instrument. See `src/icons/README.md` for the scale contract if you swap in another traced set. A contact sheet of the set, at one scale next to the violinist, is `public/icon-contact-sheet.svg`.
