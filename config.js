// WAR MODE Archive Configuration
// After deploying worker/cors-proxy.js to Cloudflare Workers,
// paste your Worker URL below (e.g., "https://warmode-rss-proxy.yourname.workers.dev").

window.WM_CONFIG = {
  SHOW_TITLE: "WAR MODE",
  SHOW_SUBTITLE: "Chronological Public + Patreon Archive",
  PUBLIC_JSON_PATH: "./data/public_episodes.json",
  PUBLIC_RSS_URL: "https://warmode.libsyn.com/rss",
  // Set this to your deployed Cloudflare Worker URL (no trailing slash)
  PROXY_URL: "https://warmode-rss-proxy.dscg24.workers.dev",
  STORAGE_KEYS: {
    PATREON_URL: "wm_patreon_rss_url",
    PATREON_CACHE: "wm_patreon_episodes_cache",
    PATREON_SYNCED_AT: "wm_patreon_synced_at",
    PROXY_OVERRIDE: "wm_proxy_url_override",
    PROGRESS: "wm_episode_progress",
    SETTINGS: "wm_player_settings"
  }
};
