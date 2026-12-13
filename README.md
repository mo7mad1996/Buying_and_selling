# Nuxt Minimal Starter

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Desktop app (Electron)

The desktop app runs the built server with Electron's own Node, so Node.js is not needed on the till. MongoDB still is.

```bash
# build, then open the app in a desktop window
npm run desktop

# open the desktop window on the existing build (.output)
npm run desktop:start

# build the Windows installer: dist-electron/TRUEEMIT Setup <version>.exe
npm run desktop:dist
```

- **Data folder:** `%APPDATA%\TRUEEMIT` holds `.env`, the `secret` file, `uploads/` and `logs/server.log`. Put `secret` (and `.env` if needed) next to `TRUEEMIT.exe`, and they move there on the next start. Run from the project, the project folder is used instead.
- **Port:** 3000, or the next free one. If a TRUEEMIT server is already running there (start.bat), the window uses it.
- **Printing:** receipts print straight to the Windows default printer when automatic printing is on, like start.bat's kiosk mode. The first start turns it on with 80 mm paper. Use `--paper=58` or `--paper=a4` to change that.
- **Updates:** install the new version. The in-app update button only works for start.bat installs.
- **Icon:** `public/favicon.svg` is the source for the favicon, the web app icons and `electron/build/icon.ico`.
