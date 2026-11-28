# Instrument icons

One SVG per instrument lives in `assets/`. `manifest.ts` (generated) records how to scale it.

The drawings are authored in inches. A seated chair is exactly 24 units wide, which the app treats as 2 ft. Standing players (bass, percussion, conductor) have a 17-unit shoulder span, the same span as the seated violinist, so the body stays one size. Music stands are scaled from the desk width (20 in, or 30 in for the conductor’s score desk).

Do not scale an icon to fill its spacing footprint. Spacing is a separate clearance zone.

To replace an icon, drop `assets/<id>.svg` in place and set the measurement in `scripts/draw-icons.mjs` (or edit `manifest.ts`):

- `scale: "chair"` and `spanUnits` = the chair width in SVG units, `spanFeet: 2`
- `scale: "shoulder"` and `spanUnits` = the shoulder width, `spanFeet` = the violinist’s shoulder width (about 1.417 ft)
- `scale: "span"` for furniture, with the real-world size of the measured edge

`baseRotation` is degrees added when drawing. Players face down in the file (`0`). The conductor drawing faces up, so its base rotation is `180` and a stored rotation of `180` points the conductor upstage. The harp faces left (`-90`). The piano and music stand face up (`180`), so the pianist and the stand's ledge turn toward the people using them.

`anchorX` / `anchorY` are the seat or stance point in viewBox units, measured from the viewBox origin. Rotation pivots there.

Regenerate the set with:

```bash
node scripts/draw-icons.mjs
```
