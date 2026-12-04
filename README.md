# Women Count geographic explorer

A national choropleth of 2024 female homicide rates per 100,000 women, with
state and county drill-downs using reported female homicide victim records with
at least one recorded male offender (SHR, 50 states and D.C., 1976–2024). Women Count USA provides separate city grids
and individual profiles. The application uses React, TypeScript,
Vite, Leaflet, and Supercluster. See [SHR geography documentation](data/shr_geography/README.md)
for processed files, official boundaries, and validation results.

The single-page dashboard keeps the map on the left and state trends or
profiles on the right, with a stacked layout on smaller screens. Click a map
target or zoom in over a clear target to drill down. State selection opens
Socioeconomic Trends. County and city selection opens Individual Profiles.
The panel control preserves the current map position and open profile, and the
charts always represent the selected state. Victim Demographics has a
full-width section below the explorer.

## Local development

With Node.js 24 installed:

```sh
cd web
npm ci
npm run dev
```

Prepared public city and case files are included, so running the website does
not require the original CSV, Python, BigQuery, or credentials.

## Where to make changes

```text
web/src/
├── App.tsx
├── main.tsx
├── sections/
│   ├── map/
│   ├── socioeconomic/
│   └── demographics/
└── shared/
```

- **Map, geographic navigation, city search, and victim profiles** — start in `sections/map/MapSection.tsx`. Map components, utilities, and CSS live alongside it.
- **Socioeconomic trends** — start in `sections/socioeconomic/SocioeconomicSection.tsx`. The chart and aggregation code sits alongside it. See [trend data provenance](web/README.md#socioeconomic-trends).
- **Victim demographics** — start in `sections/demographics/DemographicsSection.tsx`, the current placeholder.
- **Shared styling and code** — use `shared/` for global CSS, reusable components, data loaders, and types. Update brand colors in `web/theme.py` and run `npm run prepare:palette` from `web/`.
- **Overall layout and navigation** — use `App.tsx` for the page shell and shared selected-state FIPS in the URL. `main.tsx` mounts the app and loads global styles.

## Cloudflare Workers deployment

The current site is hosted as static assets on Cloudflare Workers:

https://viz-proj-women-count.jiaruichang10.workers.dev

The repository-root `wrangler.jsonc` publishes only `web/dist`, never the source
directory. From the repository root, install dependencies and deploy with:

```sh
npm --prefix web ci
npx wrangler deploy
```

Wrangler builds the website before uploading it. For Git-connected Workers
Builds, use these explicit dashboard settings:

- Root directory: repository root (`/`)
- Build command: `npm --prefix web ci && npm --prefix web run build`
- Deploy command: `npx wrangler deploy`
- Production branch: `main`
- Build variable: `NODE_VERSION=24`

Workers Builds has separate build settings; keep the build command above even
though the local Wrangler configuration also declares a build command.

## Alternative: Cloudflare Pages

Connect this repository and use:

- Production branch: `main`
- Root directory: `web`
- Build command: `npm run build`
- Build output directory: `dist`
- Node.js version: `24` (also set in `web/.node-version`)

Deploy only the built website. The original Airtable export, local preparation
reports, geocoding caches, environment files, and dependencies are excluded from
Git. The existing allowlisted files in `web/public/data/` are public website
assets. No BigQuery integration is used.

For subsequent changes, test locally, commit, and push to `main`. A connected
Cloudflare project rebuilds automatically when its Git build integration is configured.

See [the application README](web/README.md) for data methodology, geographic
limitations, interactions, and tests. Rebuilding the prepared data requires the
original CSV and local geocoding cache; neither is required for deployment.
