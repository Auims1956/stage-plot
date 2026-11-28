# Selling stage plots

The app is a static single-page app. It has no accounts and no payments. This note is the path from the current browser-only build to a paid site, without rewriting the plot editor.

## What exists now

- The editor is one HTML file, `release/stage-plot.html`, plus the Vite source that builds it. It can be double-clicked (`file://`) or placed on any static host.
- Plots, templates, and spacing defaults are saved only through `StagePlotRepository` in `src/storage.ts`. The live implementation is `LocalStorageStagePlotRepository`. It writes one JSON blob under the key `nms-stage-plots-v1`.
- `usePlot` is the only caller of `loadPersisted` / `savePersisted`, and those functions delegate to `stagePlotRepository`. A later API client should implement the same interface.
- Built-in orchestra layouts live in `src/templates.ts`. The product name and the title-block line live in `src/brand.ts`. Instrument spacing defaults live in `src/factory.ts`.

## Where the browser stores data

The HTML file does not contain the user’s plots. The browser does.

| How the file is opened | Storage bucket |
| --- | --- |
| Double-click, `file://` | That browser’s storage for the file origin. Chrome lists it under Local Storage for `file://`. The origin is not a website. |
| Dev server, for example `http://127.0.0.1:4737` | A separate bucket for that exact origin (scheme, host, and port). |
| A public site, for example `https://plots.example.com` | Another separate bucket for that origin. |

Caveats:

- A different browser, a different profile, or a private window does not see these plots. Private windows usually discard them when the window closes.
- Clearing the browser’s site data, cookies, or “cookies and other site data” for that origin deletes the plots. Clearing the cache alone may not.
- Firefox can give each `file://` path its own origin, so moving the HTML file to another folder can look like an empty app.
- The `file://` copy and a hosted copy do not share saves. Use **Export all plots** and **Import JSON** to move them.
- The JSON backup is the only copy that leaves the browser. Keep that file if the layout matters.

## Steps before taking payment

1. **Host the static build.** Upload `release/stage-plot.html` (or the Vite `release` output) to a host with HTTPS. No server code is required for the editor itself. Point a domain at that host.
2. **Make storage async.** Change `StagePlotRepository.load` and `.save` to return `Promise`s, and have `usePlot` wait for the first load. The local class stays the offline fallback.
3. **Add sign-in.** A hosted API (or a hosted auth provider) issues a session. The editor still does not need a database of its own for drawing; it only needs the signed-in user id.
4. **Per-user cloud storage.** Add `ApiStagePlotRepository` that `GET`s and `PUT`s the same `Persisted` JSON at `/v1/library`, scoped to the user. Keep the local repository for guests and for `file://`. On sign-in, offer to upload the local library once.
5. **Stripe subscription.** Stripe Checkout or Customer Portal for a monthly plan. The API stores `stripeCustomerId` and subscription status. The static app asks the API “is this session paid?” before cloud save. Do not put Stripe secret keys in the HTML file. Webhooks belong on the API.
6. **Licensing of the icons.** The traced instrument drawings are licensed art, not generic clip art. The paid terms should state that a subscription allows use inside this app, and does not grant the right to lift the SVG files out for other products. Keep the icon bytes in the app build. If a contract requires it, record the license holder and the grant next to `src/icons/`.

## What not to do yet

Do not add login screens, a user table, or Stripe until the repository methods are asynchronous and the static file is on a host. The plot math, icons, and templates do not need to change for that.
