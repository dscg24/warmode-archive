(function () {
  "use strict";

  const CFG = window.WM_CONFIG;
  const KEYS = CFG.STORAGE_KEYS;
  const SPEEDS = [1.0, 1.25, 1.5, 1.75, 2.0];

  const state = {
    publicEpisodes: [],
    patreonEpisodes: [],
    merged: [],
    filtered: [],
    filter: "all",
    year: "all",
    sort: "desc",
    search: "",
    groupPairs: true,
    progress: loadJSON(KEYS.PROGRESS, {}),
    settings: loadJSON(KEYS.SETTINGS, { speed: 1.0, autoplay: true, groupPairs: true }),
    currentEpisode: null,
    lastSaveTs: 0
  };

  // DOM References
  const el = {
    statusBanner: document.getElementById("statusBanner"),
    statTotal: document.getElementById("statTotal"),
    statPublic: document.getElementById("statPublic"),
    statPatreon: document.getElementById("statPatreon"),
    statPlayed: document.getElementById("statPlayed"),
    searchInput: document.getElementById("searchInput"),
    yearFilter: document.getElementById("yearFilter"),
    yearBar: document.getElementById("yearBar"),
    sortOrder: document.getElementById("sortOrder"),
    groupPairsToggle: document.getElementById("groupPairsToggle"),
    episodeList: document.getElementById("episodeList"),
    btnRefresh: document.getElementById("btnRefresh"),
    btnPatreon: document.getElementById("btnPatreon"),
    btnSettings: document.getElementById("btnSettings"),
    // Player
    playerDock: document.getElementById("playerDock"),
    playerBadge: document.getElementById("playerBadge"),
    playerTitle: document.getElementById("playerTitle"),
    playerDate: document.getElementById("playerDate"),
    btnPrev: document.getElementById("btnPrev"),
    btnBack15: document.getElementById("btnBack15"),
    btnPlayPause: document.getElementById("btnPlayPause"),
    btnFwd30: document.getElementById("btnFwd30"),
    btnNext: document.getElementById("btnNext"),
    seekBar: document.getElementById("seekBar"),
    timeCurrent: document.getElementById("timeCurrent"),
    timeTotal: document.getElementById("timeTotal"),
    btnSpeed: document.getElementById("btnSpeed"),
    autoplayToggle: document.getElementById("autoplayToggle"),
    audio: document.getElementById("audioEl"),
    // Patreon modal
    patreonModal: document.getElementById("patreonModal"),
    patreonUrlInput: document.getElementById("patreonUrlInput"),
    proxyWarning: document.getElementById("proxyWarning"),
    btnSavePatreon: document.getElementById("btnSavePatreon"),
    btnClearPatreon: document.getElementById("btnClearPatreon"),
    xmlFileInput: document.getElementById("xmlFileInput"),
    xmlPasteInput: document.getElementById("xmlPasteInput"),
    btnImportXml: document.getElementById("btnImportXml"),
    patreonStatus: document.getElementById("patreonStatus"),
    // Settings modal
    settingsModal: document.getElementById("settingsModal"),
    proxyUrlInput: document.getElementById("proxyUrlInput"),
    btnSaveProxy: document.getElementById("btnSaveProxy"),
    btnExportState: document.getElementById("btnExportState"),
    importStateInput: document.getElementById("importStateInput"),
    btnResetAll: document.getElementById("btnResetAll"),
    settingsStatus: document.getElementById("settingsStatus")
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn("Storage write failed:", err);
    }
  }

  function getProxyUrl() {
    const override = (localStorage.getItem(KEYS.PROXY_OVERRIDE) || "").trim();
    const configured = (CFG.PROXY_URL || "").trim();
    return (override || configured).replace(/\/+$/, "");
  }

  function showBanner(html) {
    if (!html) {
      el.statusBanner.classList.add("hidden");
      el.statusBanner.innerHTML = "";
      return;
    }
    el.statusBanner.innerHTML = html;
    el.statusBanner.classList.remove("hidden");
  }

  function setModalStatus(node, msg, isError) {
    node.textContent = msg || "";
    node.classList.toggle("error", Boolean(isError));
  }

  // Normalization helpers for Pt. 1 / Pt. 2 matching
  function parsePartAndKey(title) {
    const raw = (title || "").trim();
    const partRegex = /[\(\[\-\s]*(?:pt\.?|part)\s*([123])[\)\]]*/i;
    const match = raw.match(partRegex);
    let part = match ? parseInt(match[1], 10) : null;

    let cleaned = raw
      .replace(partRegex, " ")
      .replace(/[\(\[\-\s]*(?:paytch|patreon|bonus)[\)\]]*/gi, " ")
      .replace(/[^a-z0-9\s]/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

    return { part, pairKey: cleaned };
  }

  function parseDurationSeconds(str) {
    if (typeof str === "number" && Number.isFinite(str)) return Math.round(str);
    if (!str) return 0;
    const clean = String(str).trim();
    if (/^\d+$/.test(clean)) return parseInt(clean, 10);
    const parts = clean.split(":").map((p) => parseInt(p, 10) || 0);
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return 0;
  }

  function formatTime(sec) {
    if (!sec || !Number.isFinite(sec) || sec < 0) return "0:00";
    const s = Math.floor(sec);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(rem)}` : `${mins}:${pad(rem)}`;
  }

  function formatDate(ts) {
    if (!ts) return "Unknown date";
    return new Date(ts).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }

  function stripHtml(html) {
    if (!html) return "";
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    return (tmp.textContent || tmp.innerText || "").replace(/\s+/g, " ").trim();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Cross-browser XML child reader (handles namespaced tags like itunes:duration)
  function getChildText(parent, localName) {
    for (const child of parent.children) {
      if (child.localName === localName) {
        return (child.textContent || "").trim();
      }
    }
    return "";
  }

  function parseRssXml(xmlText, source) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, "text/xml");
    if (doc.querySelector("parsererror")) {
      throw new Error("Invalid RSS XML. Verify your feed URL or pasted XML.");
    }

    const items = Array.from(doc.getElementsByTagName("item"));
    const episodes = [];

    for (const item of items) {
      const enclosure = item.getElementsByTagName("enclosure")[0];
      const audioUrl = enclosure ? enclosure.getAttribute("url") : "";
      if (!audioUrl) continue;

      const title = getChildText(item, "title") || "Untitled Episode";
      const guid = getChildText(item, "guid") || audioUrl;
      const pubDateRaw = getChildText(item, "pubDate");
      const ts = pubDateRaw ? Date.parse(pubDateRaw) : 0;
      const durationSec = parseDurationSeconds(getChildText(item, "duration"));
      const rawDesc = getChildText(item, "encoded") || getChildText(item, "description");
      const description = stripHtml(rawDesc).slice(0, 420);
      const { part, pairKey } = parsePartAndKey(title);

      episodes.push({
        id: `${source}:${guid}`,
        guid,
        source,
        title,
        pubDate: ts ? new Date(ts).toISOString() : "",
        timestamp: Number.isFinite(ts) ? ts : 0,
        year: ts ? new Date(ts).getFullYear() : 0,
        duration: durationSec,
        description,
        audioUrl,
        part,
        pairKey
      });
    }

    return episodes;
  }

  // Feed loaders
  async function loadPublicFeed() {
    try {
      const res = await fetch(`${CFG.PUBLIC_JSON_PATH}?t=${Date.now()}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.episodes) && data.episodes.length > 0) {
          state.publicEpisodes = data.episodes.map((ep) => {
            const parsed = parsePartAndKey(ep.title);
            return {
              ...ep,
              source: "public",
              id: ep.id || `public:${ep.guid || ep.audioUrl}`,
              part: ep.part ?? parsed.part,
              pairKey: ep.pairKey || parsed.pairKey
            };
          });
          return true;
        }
      }
    } catch (err) {
      console.warn("Could not load static public_episodes.json:", err);
    }

    // Fallback: if proxy is configured, pull Libsyn RSS live
    const proxy = getProxyUrl();
    if (proxy) {
      try {
        const res = await fetch(`${proxy}?url=${encodeURIComponent(CFG.PUBLIC_RSS_URL)}`);
        if (res.ok) {
          const xml = await res.text();
          state.publicEpisodes = parseRssXml(xml, "public");
          return true;
        }
      } catch (err) {
        console.warn("Live Libsyn fallback failed:", err);
      }
    }

    showBanner(
      "No public episodes loaded yet. Run the <code>Update War Mode Feed</code> GitHub Action once to populate <code>data/public_episodes.json</code>, or configure your Cloudflare Worker URL in Settings."
    );
    return false;
  }

  async function syncPatreonFeed(rssUrl, silent) {
    const cleanUrl = (rssUrl || "").trim();
    if (!cleanUrl) return;

    const proxy = getProxyUrl();
    if (!proxy) {
      if (!silent) {
        setModalStatus(
          el.patreonStatus,
          "Proxy URL is not configured. Add your Cloudflare Worker URL in Settings or use manual XML import below.",
          true
        );
      }
      return;
    }

    if (!silent) setModalStatus(el.patreonStatus, "Syncing private Patreon RSS...", false);

    try {
      const res = await fetch(`${proxy}?url=${encodeURIComponent(cleanUrl)}`);
      if (!res.ok) {
        throw new Error(`Proxy returned HTTP ${res.status}. Verify your Patreon RSS link and Worker setup.`);
      }
      const xml = await res.text();
      const episodes = parseRssXml(xml, "patreon");
      if (episodes.length === 0) {
        throw new Error("Feed parsed, but 0 audio episodes were found. Make sure this is a paid RSS link.");
      }

      state.patreonEpisodes = episodes;
      localStorage.setItem(KEYS.PATREON_URL, cleanUrl);
      saveJSON(KEYS.PATREON_CACHE, episodes);
      localStorage.setItem(KEYS.PATREON_SYNCED_AT, String(Date.now()));

      rebuildAndRender();
      updatePatreonButtonState();
      if (!silent) {
        setModalStatus(el.patreonStatus, `Unlocked ${episodes.length} Patreon episodes.`, false);
      }
    } catch (err) {
      if (!silent) {
        setModalStatus(el.patreonStatus, err.message || "Failed to sync Patreon feed.", true);
      } else {
        console.warn("Background Patreon sync failed:", err);
      }
    }
  }

  function loadCachedPatreon() {
    const cached = loadJSON(KEYS.PATREON_CACHE, []);
    if (Array.isArray(cached) && cached.length > 0) {
      state.patreonEpisodes = cached;
    }
    updatePatreonButtonState();
  }

  function updatePatreonButtonState() {
    const hasPatreon = state.patreonEpisodes.length > 0;
    el.btnPatreon.textContent = hasPatreon
      ? `Patreon Linked (${state.patreonEpisodes.length})`
      : "Link Patreon RSS";
    el.btnClearPatreon.classList.toggle(
      "hidden",
      !hasPatreon && !localStorage.getItem(KEYS.PATREON_URL)
    );
  }

  // Merge, Filter, Sort, Render
  function rebuildAndRender() {
    const seen = new Set();
    const combined = [];

    for (const ep of [...state.publicEpisodes, ...state.patreonEpisodes]) {
      const dedupeKey = ep.audioUrl || ep.id;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      combined.push(ep);
    }

    combined.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    state.merged = combined;

    if (combined.length > 0) showBanner("");

    populateYears();
    updateStats();
    applyFiltersAndRender();
  }

  function updateStats() {
    const pubCount = state.merged.filter((e) => e.source === "public").length;
    const patCount = state.merged.filter((e) => e.source === "patreon").length;
    const playedCount = state.merged.filter((e) => state.progress[e.id]?.played).length;

    el.statTotal.textContent = state.merged.length;
    el.statPublic.textContent = pubCount;
    el.statPatreon.textContent = patCount;
    el.statPlayed.textContent = playedCount;
  }

  function populateYears() {
    const counts = {};
    for (const ep of state.merged) {
      if (!ep.year) continue;
      counts[ep.year] = (counts[ep.year] || 0) + 1;
    }
    const years = Object.keys(counts)
      .map(Number)
      .sort((a, b) => b - a);

    const prevYear = state.year;
    el.yearFilter.innerHTML =
      `<option value="all">All Years (${state.merged.length})</option>` +
      years.map((y) => `<option value="${y}">${y} (${counts[y]})</option>`).join("");
    el.yearFilter.value = years.includes(Number(prevYear)) ? prevYear : "all";

    el.yearBar.innerHTML =
      `<button class="year-chip ${state.year === "all" ? "active" : ""}" data-year="all">All</button>` +
      years
        .map(
          (y) =>
            `<button class="year-chip ${String(state.year) === String(y) ? "active" : ""}" data-year="${y}">${y} <span class="year-count">${counts[y]}</span></button>`
        )
        .join("");
  }

  function getFilteredList() {
    const q = state.search.trim().toLowerCase();
    const list = state.merged.filter((ep) => {
      if (state.filter === "public" && ep.source !== "public") return false;
      if (state.filter === "patreon" && ep.source !== "patreon") return false;
      if (state.filter === "played" && !state.progress[ep.id]?.played) return false;
      if (state.filter === "unplayed" && state.progress[ep.id]?.played) return false;
      if (state.filter === "in_progress") {
        const p = state.progress[ep.id];
        if (!p || p.played || !p.currentTime || p.currentTime < 15) return false;
      }
      if (state.year !== "all" && String(ep.year) !== String(state.year)) return false;
      if (q) {
        const hay = `${ep.title} ${ep.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const diff = (a.timestamp || 0) - (b.timestamp || 0);
      return state.sort === "asc" ? diff : -diff;
    });

    return list;
  }

  // Group matching Public Pt. 1 + Patreon Pt. 2 episodes released near each other
  function buildDisplayBlocks(episodes) {
    if (!state.groupPairs || state.patreonEpisodes.length === 0) {
      return episodes.map((ep) => ({ type: "single", episodes: [ep] }));
    }

    const used = new Set();
    const blocks = [];
    const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;

    // Index by pairKey for fast lookup
    const byKey = new Map();
    for (const ep of episodes) {
      if (!ep.pairKey || ep.pairKey.length < 3) continue;
      if (!byKey.has(ep.pairKey)) byKey.set(ep.pairKey, []);
      byKey.get(ep.pairKey).push(ep);
    }

    for (const ep of episodes) {
      if (used.has(ep.id)) continue;

      const candidates = (byKey.get(ep.pairKey) || []).filter(
        (other) =>
          !used.has(other.id) &&
          other.id !== ep.id &&
          other.source !== ep.source &&
          Math.abs((other.timestamp || 0) - (ep.timestamp || 0)) <= TEN_DAYS_MS
      );

      if (candidates.length > 0) {
        const partner = candidates[0];
        used.add(ep.id);
        used.add(partner.id);
        // Always order Pt. 1 (Public) before Pt. 2 (Patreon) inside the pair card
        const pair = [ep, partner].sort((a, b) => {
          if (a.part && b.part && a.part !== b.part) return a.part - b.part;
          if (a.source !== b.source) return a.source === "public" ? -1 : 1;
          return (a.timestamp || 0) - (b.timestamp || 0);
        });
        blocks.push({ type: "pair", episodes: pair });
      } else {
        used.add(ep.id);
        blocks.push({ type: "single", episodes: [ep] });
      }
    }

    return blocks;
  }

  function renderEpisodeCard(ep) {
    const prog = state.progress[ep.id] || {};
    const isCurrent = state.currentEpisode && state.currentEpisode.id === ep.id;
    const isPlaying = isCurrent && !el.audio.paused;
    const dur = ep.duration || prog.duration || 0;
    const pct = dur > 0 && prog.currentTime ? Math.min(100, (prog.currentTime / dur) * 100) : 0;

    const badgeClass = ep.source === "patreon" ? "badge-patreon" : "badge-public";
    const badgeLabel = ep.source === "patreon" ? "PATREON" : "PUBLIC";

    return `
      <article class="episode-card ${isCurrent ? "playing" : ""} ${prog.played ? "played" : ""}" data-id="${escapeHtml(ep.id)}">
        <button class="ep-play-btn" data-action="play" data-id="${escapeHtml(ep.id)}" aria-label="Play ${escapeHtml(ep.title)}">
          ${isPlaying ? "Pause" : "Play"}
        </button>
        <div class="ep-body">
          <div class="ep-meta-top">
            <span class="badge ${badgeClass}">${badgeLabel}</span>
            <span>${formatDate(ep.timestamp)}</span>
            ${dur ? `<span>&middot; ${formatTime(dur)}</span>` : ""}
            ${prog.currentTime > 10 && !prog.played ? `<span>&middot; Resume ${formatTime(prog.currentTime)}</span>` : ""}
            ${prog.played ? `<span class="badge badge-played">PLAYED</span>` : ""}
          </div>
          <h3 class="ep-title">${escapeHtml(ep.title)}</h3>
          ${ep.description ? `<p class="ep-desc">${escapeHtml(ep.description)}</p>` : ""}
          ${pct > 1 && !prog.played ? `<div class="ep-progress-track"><div class="ep-progress-fill" style="width:${pct.toFixed(1)}%"></div></div>` : ""}
        </div>
        <div class="ep-actions">
          <button class="ep-mark-btn" data-action="toggle-played" data-id="${escapeHtml(ep.id)}">
            ${prog.played ? "Mark Unplayed" : "Mark Played"}
          </button>
        </div>
      </article>
    `;
  }

  function applyFiltersAndRender() {
    const filtered = getFilteredList();
    const blocks = buildDisplayBlocks(filtered);

    // Flatten rendered order for Prev/Next auto-advance
    state.filtered = blocks.flatMap((b) => b.episodes);

    if (blocks.length === 0) {
      el.episodeList.innerHTML = `<div class="empty-state">No episodes match the current filters.</div>`;
      return;
    }

    el.episodeList.innerHTML = blocks
      .map((block) => {
        if (block.type === "pair") {
          const dt = formatDate(block.episodes[0].timestamp);
          return `
            <div class="pair-group">
              <div class="pair-group-header">
                <span>Matched Pair (Public + Patreon)</span>
                <span>${dt}</span>
              </div>
              ${block.episodes.map(renderEpisodeCard).join("")}
            </div>
          `;
        }
        return renderEpisodeCard(block.episodes[0]);
      })
      .join("");
  }

  // Audio Player Engine
  function playEpisode(epId) {
    const ep = state.merged.find((e) => e.id === epId);
    if (!ep) return;

    // Toggle play/pause if clicking currently loaded episode
    if (state.currentEpisode && state.currentEpisode.id === ep.id) {
      if (el.audio.paused) {
        el.audio.play().catch(console.warn);
      } else {
        el.audio.pause();
      }
      return;
    }

    state.currentEpisode = ep;
    el.playerDock.classList.remove("hidden");
    el.playerTitle.textContent = ep.title;
    el.playerDate.textContent = `${formatDate(ep.timestamp)}${ep.duration ? " • " + formatTime(ep.duration) : ""}`;
    el.playerBadge.textContent = ep.source === "patreon" ? "PATREON" : "PUBLIC";
    el.playerBadge.className = `badge ${ep.source === "patreon" ? "badge-patreon" : "badge-public"}`;

    const saved = state.progress[ep.id];
    const resumeAt = saved && !saved.played && saved.currentTime > 5 ? saved.currentTime : 0;

    el.audio.src = ep.audioUrl;
    el.audio.playbackRate = state.settings.speed || 1.0;

    const onMeta = () => {
      if (resumeAt > 0 && resumeAt < (el.audio.duration || Infinity) - 10) {
        el.audio.currentTime = resumeAt;
      }
      el.timeTotal.textContent = formatTime(el.audio.duration || ep.duration);
      el.audio.removeEventListener("loadedmetadata", onMeta);
    };
    el.audio.addEventListener("loadedmetadata", onMeta);

    el.audio.play().catch((err) => {
      console.warn("Playback error:", err);
      showBanner(`Unable to play audio for <strong>${escapeHtml(ep.title)}</strong>. If this is a Patreon episode, your private RSS token may need to be refreshed.`);
    });

    updateMediaSession(ep);
    applyFiltersAndRender();
  }

  function updateMediaSession(ep) {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: ep.title,
      artist: "WAR MODE",
      album: ep.source === "patreon" ? "WAR MODE (Patreon)" : "WAR MODE (Public)"
    });
    navigator.mediaSession.setActionHandler("play", () => el.audio.play());
    navigator.mediaSession.setActionHandler("pause", () => el.audio.pause());
    navigator.mediaSession.setActionHandler("seekbackward", () => seekBy(-15));
    navigator.mediaSession.setActionHandler("seekforward", () => seekBy(30));
    navigator.mediaSession.setActionHandler("previoustrack", () => playAdjacent(-1));
    navigator.mediaSession.setActionHandler("nexttrack", () => playAdjacent(1));
  }

  function seekBy(delta) {
    if (!el.audio.src) return;
    const next = Math.max(0, Math.min(el.audio.duration || 0, el.audio.currentTime + delta));
    el.audio.currentTime = next;
  }

  function playAdjacent(step) {
    if (!state.currentEpisode || state.filtered.length === 0) return;
    const idx = state.filtered.findIndex((e) => e.id === state.currentEpisode.id);
    if (idx === -1) return;
    const target = state.filtered[idx + step];
    if (target) playEpisode(target.id);
  }

  function persistCurrentProgress(forcePlayed) {
    const ep = state.currentEpisode;
    if (!ep) return;
    const cur = el.audio.currentTime || 0;
    const dur = el.audio.duration || ep.duration || 0;
    const played = forcePlayed || (dur > 60 && cur / dur >= 0.96);

    state.progress[ep.id] = {
      currentTime: played ? 0 : Math.floor(cur),
      duration: Math.floor(dur),
      played,
      updatedAt: Date.now()
    };
    saveJSON(KEYS.PROGRESS, state.progress);
    updateStats();
  }

  function togglePlayed(epId) {
    const prev = state.progress[epId] || {};
    state.progress[epId] = {
      ...prev,
      played: !prev.played,
      currentTime: !prev.played ? 0 : prev.currentTime || 0,
      updatedAt: Date.now()
    };
    saveJSON(KEYS.PROGRESS, state.progress);
    updateStats();
    applyFiltersAndRender();
  }

  // Modal helpers
  function openModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    if (id === "patreonModal") {
      el.patreonUrlInput.value = localStorage.getItem(KEYS.PATREON_URL) || "";
      el.proxyWarning.classList.toggle("hidden", Boolean(getProxyUrl()));
      setModalStatus(el.patreonStatus, "", false);
    }
    if (id === "settingsModal") {
      el.proxyUrlInput.value = getProxyUrl();
      setModalStatus(el.settingsStatus, "", false);
    }
    m.classList.remove("hidden");
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add("hidden");
  }

  // Wire up events
  function bindEvents() {
    el.searchInput.addEventListener("input", (e) => {
      state.search = e.target.value;
      applyFiltersAndRender();
    });

    document.querySelectorAll(".pill[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".pill[data-filter]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.filter = btn.dataset.filter;
        applyFiltersAndRender();
      });
    });

    el.yearFilter.addEventListener("change", (e) => {
      state.year = e.target.value;
      populateYears();
      applyFiltersAndRender();
    });

    el.yearBar.addEventListener("click", (e) => {
      const chip = e.target.closest(".year-chip");
      if (!chip) return;
      state.year = chip.dataset.year;
      el.yearFilter.value = state.year;
      populateYears();
      applyFiltersAndRender();
    });

    el.sortOrder.addEventListener("change", (e) => {
      state.sort = e.target.value;
      applyFiltersAndRender();
    });

    el.groupPairsToggle.checked = state.settings.groupPairs !== false;
    state.groupPairs = el.groupPairsToggle.checked;
    el.groupPairsToggle.addEventListener("change", (e) => {
      state.groupPairs = e.target.checked;
      state.settings.groupPairs = state.groupPairs;
      saveJSON(KEYS.SETTINGS, state.settings);
      applyFiltersAndRender();
    });

    el.episodeList.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      if (action === "play") playEpisode(id);
      if (action === "toggle-played") togglePlayed(id);
    });

    // Header actions
    el.btnPatreon.addEventListener("click", () => openModal("patreonModal"));
    el.btnSettings.addEventListener("click", () => openModal("settingsModal"));
    el.btnRefresh.addEventListener("click", async () => {
      el.btnRefresh.textContent = "Syncing...";
      await loadPublicFeed();
      const savedPatreon = localStorage.getItem(KEYS.PATREON_URL);
      if (savedPatreon && getProxyUrl()) {
        await syncPatreonFeed(savedPatreon, true);
      }
      rebuildAndRender();
      el.btnRefresh.textContent = "Refresh";
    });

    // Modal close buttons & backdrops
    document.querySelectorAll("[data-close]").forEach((node) => {
      node.addEventListener("click", () => closeModal(node.dataset.close));
    });

    // Patreon modal actions
    el.btnSavePatreon.addEventListener("click", () => {
      syncPatreonFeed(el.patreonUrlInput.value, false);
    });

    el.btnClearPatreon.addEventListener("click", () => {
      localStorage.removeItem(KEYS.PATREON_URL);
      localStorage.removeItem(KEYS.PATREON_CACHE);
      localStorage.removeItem(KEYS.PATREON_SYNCED_AT);
      state.patreonEpisodes = [];
      el.patreonUrlInput.value = "";
      updatePatreonButtonState();
      rebuildAndRender();
      setModalStatus(el.patreonStatus, "Patreon feed unlinked and cleared from this browser.", false);
    });

    el.xmlFileInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const text = await file.text();
      importManualXml(text);
    });

    el.btnImportXml.addEventListener("click", () => {
      importManualXml(el.xmlPasteInput.value);
    });

    // Settings modal actions
    el.btnSaveProxy.addEventListener("click", () => {
      const val = el.proxyUrlInput.value.trim().replace(/\/+$/, "");
      if (val) {
        localStorage.setItem(KEYS.PROXY_OVERRIDE, val);
        setModalStatus(el.settingsStatus, "Proxy URL saved locally.", false);
      } else {
        localStorage.removeItem(KEYS.PROXY_OVERRIDE);
        setModalStatus(el.settingsStatus, "Proxy override cleared (reverted to config.js).", false);
      }
    });

    el.btnExportState.addEventListener("click", () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        progress: state.progress,
        settings: state.settings
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `warmode-progress-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    el.importStateInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed.progress) {
          state.progress = { ...state.progress, ...parsed.progress };
          saveJSON(KEYS.PROGRESS, state.progress);
        }
        if (parsed.settings) {
          state.settings = { ...state.settings, ...parsed.settings };
          saveJSON(KEYS.SETTINGS, state.settings);
        }
        rebuildAndRender();
        setModalStatus(el.settingsStatus, "Progress imported successfully.", false);
      } catch (err) {
        setModalStatus(el.settingsStatus, "Invalid backup JSON file.", true);
      }
    });

    el.btnResetAll.addEventListener("click", () => {
      if (!confirm("Clear all playback progress, Patreon cache, and local settings?")) return;
      Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
      state.progress = {};
      state.patreonEpisodes = [];
      updatePatreonButtonState();
      rebuildAndRender();
      setModalStatus(el.settingsStatus, "Local browser data cleared.", false);
    });

    // Player controls
    el.btnPlayPause.addEventListener("click", () => {
      if (!el.audio.src) return;
      if (el.audio.paused) el.audio.play();
      else el.audio.pause();
    });
    el.btnBack15.addEventListener("click", () => seekBy(-15));
    el.btnFwd30.addEventListener("click", () => seekBy(30));
    el.btnPrev.addEventListener("click", () => playAdjacent(-1));
    el.btnNext.addEventListener("click", () => playAdjacent(1));

    el.seekBar.addEventListener("input", () => {
      if (!el.audio.duration) return;
      el.audio.currentTime = (parseFloat(el.seekBar.value) / 100) * el.audio.duration;
    });

    el.btnSpeed.textContent = `${(state.settings.speed || 1.0).toFixed(2).replace(/\.00$/, ".0")}x`;
    el.btnSpeed.addEventListener("click", () => {
      const curIdx = SPEEDS.indexOf(state.settings.speed || 1.0);
      const nextSpeed = SPEEDS[(curIdx + 1) % SPEEDS.length];
      state.settings.speed = nextSpeed;
      el.audio.playbackRate = nextSpeed;
      el.btnSpeed.textContent = `${nextSpeed}x`;
      saveJSON(KEYS.SETTINGS, state.settings);
    });

    el.autoplayToggle.checked = state.settings.autoplay !== false;
    el.autoplayToggle.addEventListener("change", (e) => {
      state.settings.autoplay = e.target.checked;
      saveJSON(KEYS.SETTINGS, state.settings);
    });

    // Audio events
    el.audio.addEventListener("play", () => {
      el.btnPlayPause.textContent = "Pause";
      applyFiltersAndRender();
    });

    el.audio.addEventListener("pause", () => {
      el.btnPlayPause.textContent = "Play";
      persistCurrentProgress(false);
      applyFiltersAndRender();
    });

    el.audio.addEventListener("timeupdate", () => {
      const cur = el.audio.currentTime || 0;
      const dur = el.audio.duration || 0;
      el.timeCurrent.textContent = formatTime(cur);
      if (dur > 0) {
        el.timeTotal.textContent = formatTime(dur);
        el.seekBar.value = ((cur / dur) * 100).toFixed(2);
      }
      const now = Date.now();
      if (now - state.lastSaveTs > 5000) {
        state.lastSaveTs = now;
        persistCurrentProgress(false);
      }
    });

    el.audio.addEventListener("ended", () => {
      persistCurrentProgress(true);
      applyFiltersAndRender();
      if (state.settings.autoplay !== false) {
        playAdjacent(1);
      }
    });

    // Keyboard shortcuts when not typing in an input
    document.addEventListener("keydown", (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      if (e.code === "Space" && el.audio.src) {
        e.preventDefault();
        el.audio.paused ? el.audio.play() : el.audio.pause();
      } else if (e.code === "ArrowLeft" && el.audio.src) {
        seekBy(-15);
      } else if (e.code === "ArrowRight" && el.audio.src) {
        seekBy(30);
      }
    });
  }

  function importManualXml(xmlText) {
    if (!xmlText || !xmlText.trim()) {
      setModalStatus(el.patreonStatus, "Paste XML or pick a saved .xml file first.", true);
      return;
    }
    try {
      const episodes = parseRssXml(xmlText, "patreon");
      if (episodes.length === 0) {
        throw new Error("No audio episodes found in XML.");
      }
      state.patreonEpisodes = episodes;
      saveJSON(KEYS.PATREON_CACHE, episodes);
      localStorage.setItem(KEYS.PATREON_SYNCED_AT, String(Date.now()));
      updatePatreonButtonState();
      rebuildAndRender();
      setModalStatus(el.patreonStatus, `Imported ${episodes.length} Patreon episodes locally.`, false);
    } catch (err) {
      setModalStatus(el.patreonStatus, err.message || "Failed to parse XML.", true);
    }
  }

  // Bootstrap
  async function init() {
    bindEvents();
    loadCachedPatreon();
    await loadPublicFeed();
    rebuildAndRender();

    // Background refresh Patreon RSS if synced more than 3 hours ago
    const savedUrl = localStorage.getItem(KEYS.PATREON_URL);
    const lastSync = Number(localStorage.getItem(KEYS.PATREON_SYNCED_AT) || 0);
    if (savedUrl && getProxyUrl() && Date.now() - lastSync > 3 * 60 * 60 * 1000) {
      syncPatreonFeed(savedUrl, true);
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  init();
})();
