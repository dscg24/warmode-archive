# WAR MODE Archive

Static chronological web player for the **WAR MODE** podcast combining:
1. **Public episodes** from Libsyn (`https://warmode.libsyn.com/rss`), auto-synced every 6 hours via GitHub Actions.
2. **Private Patreon episodes**, unlocked client-side by each listener pasting their own private Patreon RSS link. No paid audio is hosted or stored on any server.

## Features
- Chronological merge (Newest First or Oldest First) with optional **Pt. 1 + Pt. 2 automatic pairing**
- Full-text search across titles and show notes + year filters + Unplayed / In Progress filters
- Persistent HTML5 player with playback speed (`1.0x` - `2.0x`), `-15s / +30s` skip, auto-advance, and iOS/macOS Media Session lock-screen controls
- Progress saved in browser `localStorage` with JSON export/import across devices
- Installable PWA (`Add to Home Screen` on iPhone/iPad)
- Manual XML import fallback if you want to test before deploying the Cloudflare Worker

---

## 5-Minute Deployment Guide

### 1. Push to GitHub
1. Create a new public repository on GitHub (e.g., `warmode-archive`).
2. Upload all unzipped files from this folder (including the hidden `.github/workflows/update-feed.yml` file) to the `main` branch.

### 2. Populate Public Episodes via GitHub Actions
1. Open your GitHub repository and click the **Actions** tab.
2. Select **Update War Mode Feed** in the left sidebar.
3. Click **Run workflow** -> **Run workflow**.
4. In ~15 seconds, GitHub Actions fetches all ~250+ public Libsyn episodes and commits `data/public_episodes.json` automatically. From then on, it refreshes every 6 hours.

### 3. Enable GitHub Pages
1. Go to **Settings** -> **Pages**.
2. Under **Build and deployment**, set Source to **Deploy from a branch**.
3. Select branch `main` and folder `/ (root)`, then click **Save**.
4. Your site will be live in ~1 minute at `https://<your-username>.github.io/<repo-name>/`.

### 4. Deploy the Free Cloudflare Worker CORS Proxy (for live Patreon sync)
Browsers block static sites from fetching `patreon.com/rss/...` directly due to CORS.
1. Sign into a free account at [dash.cloudflare.com](https://dash.cloudflare.com).
2. Go to **Workers & Pages** -> **Create** -> **Create Worker** (name it e.g. `warmode-rss-proxy`).
3. Click **Edit code**, replace the default template with the entire contents of `worker/cors-proxy.js`, and click **Deploy**.
4. Copy your Worker URL (e.g. `https://warmode-rss-proxy.yourname.workers.dev`).
5. Paste that URL into `PROXY_URL` inside `config.js` and commit the change to GitHub (or paste it locally inside the site's **Settings** modal).

### 5. Link Your Patreon Feed & Listen
1. Open your live GitHub Pages site.
2. Click **Link Patreon RSS** and paste your private War Mode Patreon RSS URL.
3. Every paid episode unlocks immediately, merges chronologically, and pairs with its matching public `Pt. 1` episode.
