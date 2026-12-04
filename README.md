<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/handset-brand-dark.svg">
    <img src="public/handset-brand.svg" alt="Handset" width="480">
  </picture>
</h1>

## What is this?!

_Handset_ is a tool exclusively for administrators of the _Mobile Phone Museum_ catalog, designed to aid management of
the main library database.

## Local development with Docker Compose

The development Compose stack runs the Next.js development server, Directus 10.13.4, and MariaDB 10.11. The app is
available at `http://localhost:3000` and Directus at `http://localhost:8055`. MariaDB is only reachable by other
Compose services. Docker publishes the app and Directus ports on loopback; the app container uses Directus's internal
Compose address for server-side requests, while browsers and asset URLs use `http://localhost:8055`.

### Requirements and startup

Install Docker Desktop or Docker Engine with the Docker Compose plugin. A local Node.js installation is not required;
the app container uses Node.js 22.

Copy the local-only environment example and replace its placeholder credentials before starting the stack:

```sh
cp .env.docker.example .env.docker
```

`.env.docker` is separate from the application's usual `.env` and is passed explicitly to Compose. The Compose service
configuration sets the local browser and container Directus URLs, so this stack does not replace the hosted URL used by
other local development commands.

Then start the services:

```sh
docker compose --env-file .env.docker up
```

Compose installs dependencies from `package-lock.json` with `npm ci` when the app container starts, then runs
`npm run dev`. The project directory is mounted into the container, so source edits are picked up by Next.js. The
container keeps `node_modules` and `.next` in separate named volumes.

Useful commands:

```sh
# Check the Compose configuration and resolved local environment
docker compose --env-file .env.docker config

# Follow service logs
docker compose --env-file .env.docker logs -f app directus mariadb

# Stop services while preserving the database and uploaded files
docker compose --env-file .env.docker down
```

The MariaDB database and Directus uploads persist in named volumes across restarts and `down`. To delete all stack
volumes and start from an empty state, run:

```sh
docker compose --env-file .env.docker down --volumes
```

This permanently removes the local database, uploads, dependency cache, and Next.js build cache. Do not use this
command if you need to keep local CMS data. The Compose environment is development-only; do not put production
credentials or data in `.env.docker`.

## Run Next.js on the host with Compose Directus

To run Next.js with your local Node.js installation while keeping Directus and MariaDB in Compose, first create
`.env.docker` as described above. Start only the CMS and database services:

```sh
docker compose --env-file .env.docker up -d mariadb directus
```

In the host application's local environment, such as the ignored `.env.local` file, set:

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_DIRECTUS_API=http://localhost:8055
```

Also set `BETTER_AUTH_SECRET` to a private local value of at least 32 characters. Keep it server-only (do not give it a
`NEXT_PUBLIC_` prefix), and do not commit or share it. `.env.docker` is read by the Compose command; it does not set
environment variables for a separately started host `npm run dev` process.

Do not set `DIRECTUS_INTERNAL_API` for host-run Next.js. The hostname `directus` resolves only inside the Compose
network; with the internal URL unset, host-side server requests use `NEXT_PUBLIC_DIRECTUS_API` at
`http://localhost:8055`. The Compose `app` service still uses `http://directus:8055` internally.

In a terminal that has no `DIRECTUS_INTERNAL_API` exported, start Next.js:

```sh
unset DIRECTUS_INTERNAL_API
npm run dev
```

The host app is available at `http://localhost:3000`. The browser-side Better Auth client uses the current page origin,
but the server's Better Auth base URL and trusted-origin check still use `NEXT_PUBLIC_APP_URL`. That value must match
the
app's scheme, hostname, and port exactly (for example, `http://localhost:3000`); do not add `localhost:8787` as a
trusted origin to work around a mismatch.

When diagnosing a wrong auth or CMS URL, inspect only `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_DIRECTUS_API`, and
`DIRECTUS_INTERNAL_API` in the host process and its Next.js environment files. Next.js checks `process.env` first,
followed by `.env.development.local`, `.env.local`, `.env.development`, and `.env`; a shell-exported value can therefore
override a value in `.env.local`. Do not dump or share the full environment, which may contain secrets. Restart Next.js
after changing these settings so both the server configuration and client bundle use the updated values.

## Label printer connections

Labels are built with `webzlp` and reach a Zebra printer in one of two ways, chosen in the printer settings dialog:

- **USB (this browser)** uses WebUSB, so it needs Chrome, Edge or Opera on HTTPS or localhost and nothing else
  installed.
- **Zebra Browser Print** sends ZPL through
  Zebra's [Browser Print](https://www.zebra.com/us/en/support-downloads/software/printer-software/browser-print.html)
  desktop app using `browserprint-es`. It works in any browser and with network and Bluetooth printers. Browser Print
  asks once to allow each site.

Browser Print reads replies from the printer slowly (about 1 KB a second), so that connection skips WebZLP's printer
setup and checks status with Browser Print's own status query before each job. It is only contacted when the printer
settings are opened or the browser last used a Browser Print printer, since reaching it can trigger the browser's local
network permission prompt. Each browser remembers its last printer and reconnects to it on the next visit.

If deploying a Content Security Policy, Browser Print also needs `connect-src http://127.0.0.1:9100
https://127.0.0.1:9101`.

## Label printer fonts

Product and location label SVGs embed the bundled Galano Grotesque regular and bold files so the preview and `webzlp`
SVG-image rasterizer use the same fonts. Font paths, family names, and weights are allowlisted in
`lib/printer/label-fonts.ts`; add or change a font there and include its licensed asset under `public/fonts`. Do not
accept font paths or font files from label data or user uploads. Check the font's redistribution and embedding terms
before bundling it. The current Galano license in `public/fonts/README.md` permits commercial use by the Mobile Phone
Museum and non-commercial public use.

The label renderer fetches `/fonts/...` in the browser and embeds the returned bytes as data URLs. If deploying a
Content Security Policy, allow same-origin font fetches and the embedded SVG resources (for example,
`connect-src 'self'`,
`font-src data:`, and `img-src data:`); ensure `style-src` also permits the SVG's embedded font-face rules. The
automated
Chromium check requires the Playwright browser binary:

```sh
npx playwright install chromium
npm run test:printer-fonts
```

## Local CMS data

The first Directus startup creates an empty CMS and a local administrator using the bootstrap credentials in
`.env.docker`. It does not contain the Mobile Phone Museum collections, relationships, catalog records, permissions,
users, or uploaded files. Catalog pages and other CMS-dependent features are not expected to work against this empty
instance until it has been populated appropriately. Successful authentication only confirms the login and profile path;
it
does not create the museum schema, permissions, catalog, or uploaded files.

If you have permission to use a separately supplied Directus schema snapshot, import one that is compatible with the
local Directus 10 version using Directus's schema import workflow. A schema snapshot supplies structure only; separately
restore or create the required roles and permissions, users, catalog content, and uploaded files. Verify that imported
relationships and file references match the restored content.

Alternatively, restore an authorized, sanitized database backup that is compatible with Directus 10.13.4 into the local
MariaDB instance. A database restore replaces the local CMS state and may replace the bootstrap administrator or other
credentials. Restore only into this disposable local stack, and restore matching uploads separately into Directus's
uploads volume when the backup depends on them. Neither a schema snapshot nor a database backup should be assumed to
include all of these resources.

## GraphQL code generation

`npm run generate` continues to use the hosted museum CMS configured in `codegen.ts`; it is not redirected to the local
Directus instance. The code-generation request requires `DEV_MPM_DIRECTUS_TOKEN` as described in `.env.example`. The
local Compose stack does not provide the hosted schema or that token, and no production CMS access is needed to run the
local development services.

## AI Disclosure

It's unfortunate, but LLM output has been used in the production of this tool.
This has been to meet budget and time requirements, as well as to simplify very trivial operations.

Engineering decisions, such as layout and database design, are 100% human and are intended to remain so.