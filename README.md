# Nashville Music Scoring — Stage Plots

A browser app for laying out orchestra stage plots. The drawing is a top-down plan: each player is a line icon at real size, on a stage grid of 2 ft, with clearance zones you can turn on when you need them.

## Run it

```bash
npm install
npm run dev
```

Open http://127.0.0.1:4737

To open the plotter on a Windows PC with no install, use `release/stage-plot.html`. Double-click it. It runs from the file itself. Plots stay in that browser’s local storage. Rebuild it with `npm run build`.

`npm run build` typechecks and writes a static site to `dist/`. There is no server to deploy beyond hosting those files.

## What you can do

- Set the stage in feet or meters. The grid defaults to a line every 2 ft, with dimensions along the edges. Snap follows that grid; 6-inch snap is the finer option. Shapes are a rectangle, a trapezoid front, or a curved apron. Risers are dotted zones.
- Drag players from the palette. They face the conductor, who always sits at the front center. Turn facing off per player by rotating the handle (hold Shift to snap to 15°). Re-aim one player or everyone.
- Chairs are 2 ft wide and every person is the same size. A harp, piano, or timpani is drawn at instrument size around that person. Spacing (side-by-side, front-to-back, flute footjoint, horn bell, trombone slide) is a separate zone. Players closer than the minimum are outlined amber, then red.
- Violins, violas, and cellos share two players per stand. An odd player sits alone. Labels read like `1ST VIOLIN × 10 (5 stands)`. Other instruments are one to a stand. Players per stand is editable.
- Sizes live in **Sizes**. “My defaults” is what the next plot starts from and is saved in this browser. “This plot” overrides one session. **Reset** restores the studio table (the midpoint of each published range).
- Templates: Standard strings 10-8-6-6-4, Full orchestra, and Chamber orchestra. Save your own, duplicate, delete, and move plots as JSON.
- Export PNG, PDF, or SVG with the title block (project, studio, date). Undo, redo, duplicate, arrow-key nudge, zoom, and pan are on the toolbar.

## Icons

Drawings are in `src/icons/assets/`, one file per instrument. See `src/icons/README.md` for the scale contract if you swap in another traced set. A contact sheet of the set, at one scale next to the violinist, is `public/icon-contact-sheet.svg`.
