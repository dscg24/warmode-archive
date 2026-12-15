(function () {
  "use strict";

  const CFG = window.WM_CONFIG;
  const KEYS = CFG.STORAGE_KEYS;
  const SPEEDS = [1.0, 1.25, 1.5, 1.75, 2.0];

  const ICON_PLAY_MINI = '<polygon points="7,4 20,12 7,20" />';
  const ICON_PAUSE_MINI = '<rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" />';
  const ICON_PLAY_FULL = '<polygon points="9,5 27,16 9,27" />';
  const ICON_PAUSE_FULL = '<rect x="7" y="5" width="6" height="22" rx="1.5" /><rect x="19" y="5" width="6" height="22" rx="1.5" />';

  const state = {
    publicEpisodes: [],
    patreonEpisodes: [],
    merged: [],
    filtered: [],
    duplicateCount: 0,
    filter: "all",
    year: "all",
    sort: "desc",
    search: "",
    groupPairs: true,
    hideDuplicates: true,
    playerExpanded: false,
    showingNotes: false,
    progress: loadJSON(KEYS.PROGRESS, {}),
    settings: loadJSON(KEYS.SETTINGS, {
      speed: 1.0,
      autoplay: true,
      groupPairs: true,
      hideDuplicates: true
    }),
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
    hideDuplicatesToggle: null,
    hideDuplicatesLabel: null,
    episodeList: document.getElementById("episodeList"),
    btnRefresh: document.getElementById("btnRefresh"),
    btnPatreon: document.getElementById("btnPatreon"),
    btnSettings: document.getElementById("btnSettings"),
    // Mini-Player
    playerDock: document.getElementById("playerDock"),
    miniProgressFill: document.getElementById("miniProgressFill"),
    miniExpandArea: document.getElementById("miniExpandArea"),
    miniBack15: document.getElementById("miniBack15"),
    btnExpandPlayer: document.getElementById("btnExpandPlayer"),
    playerBadge: document.getElementById("playerBadge"),
    playerTitle: document.getElementById("playerTitle"),
    playerDate: document.getElementById("playerDate"),
    btnPlayPause: document.getElementById("btnPlayPause"),
    miniPlayIcon: document.getElementById("miniPlayIcon"),
    // Full-Screen Player
    fullPlayer: document.getElementById("fullPlayer"),
    fpSheet: document.getElementById("fpSheet"),
    fpHandleZone: document.getElementById("fpHandleZone"),
    fpCloseBtn: document.getElementById("fpCloseBtn"),
    fpGrabber: document.getElementById("fpGrabber"),
    fpArtworkWrap: document.getElementById("fpArtworkWrap"),
    fpNotesPanel: document.getElementById("fpNotesPanel"),
    fpNotesBody: document.getElementById("fpNotesBody"),
    fpDate: document.getElementById("fpDate"),
    fpTitle: document.getElementById("fpTitle"),
    fpSourceText: document.getElementById("fpSourceText"),
    fpPlayedTag: document.getElementById("fpPlayedTag"),
    seekBar: document.getElementById("seekBar"),
    timeCurrent: document.getElementById("timeCurrent"),
    timeRemaining: document.getElementById("timeRemaining"),
    btnSpeed: document.getElementById("btnSpeed"),
    btnBack15: document.getElementById("btnBack15"),
    fpPlayPause: document.getElementById("fpPlayPause"),
    fpPlayIcon: document.getElementById("fpPlayIcon"),
    btnFwd30: document.getElementById("btnFwd30"),
    btnPrev: document.getElementById("btnPrev"),
    btnNext: document.getElementById("btnNext"),
    fpNotesBtn: document.getElementById("fpNotesBtn"),
    fpPlayedBtn: document.getElementById("fpPlayedBtn"),
    fpPlayedBtnLabel: document.getElementById("fpPlayedBtnLabel"),
    fpAutoplayBtn: document.getElementById("fpAutoplayBtn"),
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

  function mountHideDuplicatesToggle() {
    const pairLabel = el.groupPairsToggle ? el.groupPairsToggle.closest("label") : null;
    if (!pairLabel || !pairLabel.parentElement) return;

    const label = document.createElement("label");
    label.className = "toggle-chip";
    label.title = "Hide free / Pt. 1 episodes that were cross-posted to Patreon";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = "hideDuplicatesToggle";
    checkbox.checked = state.settings.hideDuplicates !== false;
    state.hideDuplicates = checkbox.checked;

    const span = document.createElement("span");
    span.textContent = "Hide Duplicates";

    label.appendChild(checkbox);
    label.appendChild(span);
    pairLabel.parentElement.appendChild(label);

    el.hideDuplicatesToggle = checkbox;
    el.hideDuplicatesLabel = span;

    checkbox.addEventListener("change", (e) => {
      state.hideDuplicates = e.target.checked;
      state.settings.hideDuplicates = state.hideDuplicates;
      saveJSON(KEYS.SETTINGS, state.settings);
      rebuildAndRender();
    });
  }

  // Normalization & fuzzy matching helpers for Pt. 1 / Pt. 2 pairing and cross-feed deduplication
  function parsePartAndKey(title) {
    const raw = (title || "").trim();
    const partRegex = /[\(\[\-\s]*(?:pt\.?|part)\s*([123])[\)\]]*/i;
    const match = raw.match(partRegex);
    const part = match ? parseInt(match[1], 10) : null;

    const isPaytchLabeled = /\b(?:paytch|patreon|bonus)\b/i.test(raw);
    const isFreeLabeled = /(?:[\(\[\-\s]|^)(?:free(?:\s+ep(?:isode)?)?|public)(?:[\)\]\-\s]|$)/i.test(raw);

    const cleaned = raw
      .replace(/^ep(?:isode)?\.?\s*\d+\s*[-:\s]+/i, "")
      .replace(partRegex, " ")
      .replace(/[\(\[\-\s]*(?:paytch|patreon|bonus|free(?:\s+ep(?:isode)?)?|public)[\)\]]*/gi, " ")
      .replace(/[^a-z0-9\s]/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

    // Strip standalone year tags (e.g., "26" or "2026" in "Gobble Gobble 26") for fuzzy matching
    const baseKey = cleaned
      .replace(/\b(?:20)?2\d\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    return { part, pairKey: cleaned, baseKey: baseKey || cleaned, isPaytchLabeled, isFreeLabeled };
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    const curr = new Array(b.length + 1);
    for (let i = 1; i <= a.length; i++) {
      curr[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
    }
    return prev[b.length];
  }

  function titlesRoughlyMatch(epA, epB) {
    const kA = epA.pairKey || "";
    const kB = epB.pairKey || "";
    if (!kA || !kB) return false;
    if (kA === kB) return true;

    const bA = epA.baseKey || kA;
    const bB = epB.baseKey || kB;
    if (bA.length >= 3 && bA === bB) return true;

    // Prefix / containment check (e.g., "gobble gobble" inside "gobble gobble 26")
    const shorter = bA.length <= bB.length ? bA : bB;
    const longer = bA.length <= bB.length ? bB : bA;
    if (shorter.length >= 5 && longer.includes(shorter)) {
      // Avoid matching sequel numbers like "incestors 1" vs "incestors 2"
      const numA = kA.match(/\b([1-9])\b/);
      const numB = kB.match(/\b([1-9])\b/);
      if (numA && numB && numA[1] !== numB[1]) return false;
      return true;
    }

    // Word-level Jaccard overlap
    const wordsA = new Set(bA.split(" ").filter((w) => w.length >= 2));
    const wordsB = new Set(bB.split(" ").filter((w) => w.length >= 2));
    if (wordsA.size > 0 && wordsB.size > 0) {
      let inter = 0;
      for (const w of wordsA) {
        if (wordsB.has(w)) inter++;
      }
      const union = wordsA.size + wordsB.size - inter;
      if (union > 0 && inter / union >= 0.6) return true;
    }

    // Small typo tolerance via edit distance
    const maxLen = Math.max(bA.length, bB.length);
    if (maxLen >= 5) {
      const dist = levenshtein(bA, bB);
      if (1 - dist / maxLen >= 0.78) return true;
    }

    return false;
  }

  function enrichEpisode(ep, source) {
    const parsed = parsePartAndKey(ep.title);
    return {
      ...ep,
      source: source || ep.source,
      id: ep.id || `${source || ep.source}:${ep.guid || ep.audioUrl}`,
      part: ep.part ?? parsed.part,
      pairKey: parsed.pairKey || ep.pairKey || "",
      baseKey: parsed.baseKey || parsed.pairKey || ep.pairKey || "",
      isPaytchLabeled: parsed.isPaytchLabeled,
      isFreeLabeled: parsed.isFreeLabeled
    };
  }

  // Detect whether a Patreon item is a cross-posted duplicate of ANY public Libsyn episode
  function findDuplicatePublicMatch(pat, publicList) {
    // Hard safeguard 1: never treat a Patreon Pt. 2 / Pt. 3 as a duplicate of a Pt. 1 / unnumbered episode
    if (pat.part && pat.part >= 2) {
      // Only allow duplicate match if a public episode ALSO has that exact same part >= 2
      const exactPartCandidates = publicList.filter((pub) => pub.part === pat.part);
      if (exactPartCandidates.length === 0) return null;
      publicList = exactPartCandidates;
    }

    const DAY_MS = 24 * 60 * 60 * 1000;

    for (const pub of publicList) {
      // Hard safeguard 2: never hide episodes explicitly labeled Paytch / Patreon / Bonus
      if (pat.isPaytchLabeled && !pub.isPaytchLabeled) continue;

      const hasBothDates = Boolean(pat.timestamp && pub.timestamp);
      const dayDiff = hasBothDates ? Math.abs(pat.timestamp - pub.timestamp) / DAY_MS : 0;
      if (hasBothDates && dayDiff > 21) continue;

      const hasBothDurations = pat.duration > 60 && pub.duration > 60;
      const durDiff = hasBothDurations ? Math.abs(pat.duration - pub.duration) : null;
      const similarTitle = titlesRoughlyMatch(pat, pub);

      // Rule 1: Exact same audio runtime (within 2 seconds) released within 10 days
      // Catches cross-posts even when Bill/Spud gave the Patreon upload a slightly different title
      if (hasBothDurations && durDiff <= 2 && (!hasBothDates || dayDiff <= 10)) {
        if (similarTitle || pat.part === 1 || pat.isFreeLabeled || (durDiff <= 1 && dayDiff <= 3)) {
          return pub;
        }
      }

      // Rule 2: Patreon item explicitly says Pt. 1 and matches a public Pt. 1 on same week
      if (pat.part === 1 && pub.part === 1 && (!hasBothDates || dayDiff <= 7)) {
        if (similarTitle && (!hasBothDurations || durDiff <= 300)) return pub;
        if (hasBothDurations && durDiff <= 15 && dayDiff <= 2) return pub;
      }

      // Rule 3: Similar/fuzzy title + explicit Pt. 1 or Free label on Patreon
      if (similarTitle && (pat.part === 1 || pat.isFreeLabeled)) {
        if (!hasBothDurations || durDiff <= 300) return pub;
      }

      // Rule 4: Similar/fuzzy title + matching runtime (within 20 seconds)
      if (similarTitle && hasBothDurations && durDiff <= 20) {
        return pub;
      }

      // Rule 5: Both unnumbered with matching/fuzzy title within 10 days (when duration missing on either feed)
      if (
        similarTitle &&
        pat.part === null &&
        pub.part === null &&
        !hasBothDurations &&
        (!hasBothDates || dayDiff <= 10)
      ) {
        return pub;
      }
    }

    return null;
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

      episodes.push(
        enrichEpisode(
          {
            id: `${source}:${guid}`,
            guid,
            source,
            title,
            pubDate: ts ? new Date(ts).toISOString() : "",
            timestamp: Number.isFinite(ts) ? ts : 0,
            year: ts ? new Date(ts).getFullYear() : 0,
            duration: durationSec,
            description,
            audioUrl
          },
          source
        )
      );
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
          state.publicEpisodes = data.episodes.map((ep) => enrichEpisode(ep, "public"));
          return true;
        }
      }
    } catch (err) {
      console.warn("Could not load static public_episodes.json:", err);
    }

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
        const dupNote = state.duplicateCount > 0 ? ` (${state.duplicateCount} free duplicates hidden)` : "";
        setModalStatus(el.patreonStatus, `Unlocked ${episodes.length} Patreon episodes${dupNote}.`, false);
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
      state.patreonEpisodes = cached.map((ep) => enrichEpisode(ep, "patreon"));
    }
    updatePatreonButtonState();
  }

  function updatePatreonButtonState() {
    const hasPatreon = state.patreonEpisodes.length > 0;
    const visiblePatreon = state.merged.filter((e) => e.source === "patreon").length;
    el.btnPatreon.textContent = hasPatreon
      ? `Patreon Linked (${visiblePatreon || state.patreonEpisodes.length})`
      : "Link Patreon RSS";
    el.btnClearPatreon.classList.toggle(
      "hidden",
      !hasPatreon && !localStorage.getItem(KEYS.PATREON_URL)
    );
  }

  // Merge, Deduplicate, Filter, Sort, Render
  function rebuildAndRender() {
    const seen = new Set();
    const combined = [];
    const publicList = [];
    let progressMigrated = false;

    for (const rawPub of state.publicEpisodes) {
      const ep = enrichEpisode(rawPub, "public");
      const dedupeKey = ep.audioUrl || ep.id;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      combined.push(ep);
      publicList.push(ep);
    }

    let dupCount = 0;
    for (const rawPat of state.patreonEpisodes) {
      const ep = enrichEpisode(rawPat, "patreon");
      const dedupeKey = ep.audioUrl || ep.id;
      if (seen.has(dedupeKey)) continue;

      const matchedPub = findDuplicatePublicMatch(ep, publicList);
      if (matchedPub) {
        dupCount += 1;
        const patProg = state.progress[ep.id];
        const pubProg = state.progress[matchedPub.id];
        if (patProg && (!pubProg || (!pubProg.played && (patProg.played || (patProg.currentTime || 0) > (pubProg.currentTime || 0))))) {
          state.progress[matchedPub.id] = { ...patProg };
          progressMigrated = true;
        }
        if (state.hideDuplicates) continue;
      }

      seen.add(dedupeKey);
      combined.push({ ...ep, isDuplicate: Boolean(matchedPub) });
    }

    if (progressMigrated) {
      saveJSON(KEYS.PROGRESS, state.progress);
    }

    state.duplicateCount = dupCount;
    if (el.hideDuplicatesLabel) {
      el.hideDuplicatesLabel.textContent =
        dupCount > 0 ? `Hide Duplicates (${dupCount})` : "Hide Duplicates";
    }

    combined.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    state.merged = combined;

    if (combined.length > 0) showBanner("");

    updatePatreonButtonState();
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

  // Group matching Public Pt. 1 + Patreon Pt. 2 episodes released near each other (with fuzzy title matching)
  function buildDisplayBlocks(episodes) {
    if (!state.groupPairs || state.patreonEpisodes.length === 0) {
      return episodes.map((ep) => ({ type: "single", episodes: [ep] }));
    }

    const used = new Set();
    const blocks = [];
    const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;

    for (const ep of episodes) {
      if (used.has(ep.id)) continue;

      const candidates = episodes.filter(
        (other) =>
          !used.has(other.id) &&
          other.id !== ep.id &&
          other.source !== ep.source &&
          !other.isDuplicate &&
          !ep.isDuplicate &&
          !(ep.part && other.part && ep.part === other.part) &&
          Math.abs((other.timestamp || 0) - (ep.timestamp || 0)) <= TEN_DAYS_MS &&
          titlesRoughlyMatch(ep, other)
      );

      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          const aExact = a.pairKey === ep.pairKey ? 0 : 1;
          const bExact = b.pairKey === ep.pairKey ? 0 : 1;
          if (aExact !== bExact) return aExact - bExact;
          const aPart = a.part === 2 ? 0 : 1;
          const bPart = b.part === 2 ? 0 : 1;
          if (aPart !== bPart) return aPart - bPart;
          return Math.abs((a.timestamp || 0) - (ep.timestamp || 0)) - Math.abs((b.timestamp || 0) - (ep.timestamp || 0));
        });
        const partner = candidates[0];
        used.add(ep.id);
        used.add(partner.id);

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
            ${ep.isDuplicate ? `<span class="badge">DUPLICATE</span>` : ""}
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
  function formatLongDate(ts) {
    if (!ts) return "";
    return new Date(ts).toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function formatSpeedLabel(spd) {
    const n = Number(spd) || 1;
    return `${Number.isInteger(n) ? n : n}x`;
  }

  function updateScrubberFill(pct) {
    const safePct = Math.max(0, Math.min(100, pct || 0));
    if (el.seekBar) {
      el.seekBar.style.background = `linear-gradient(to right, #ffffff 0%, #ffffff ${safePct}%, rgba(255,255,255,0.22) ${safePct}%, rgba(255,255,255,0.22) 100%)`;
    }
    if (el.miniProgressFill) {
      el.miniProgressFill.style.width = `${safePct.toFixed(2)}%`;
    }
  }

  function syncPlayButtonIcons(isPlaying) {
    if (el.miniPlayIcon) {
      el.miniPlayIcon.innerHTML = isPlaying ? ICON_PAUSE_MINI : ICON_PLAY_MINI;
    }
    if (el.fpPlayIcon) {
      el.fpPlayIcon.innerHTML = isPlaying ? ICON_PAUSE_FULL : ICON_PLAY_FULL;
    }
  }

  function syncFullPlayerMetadata() {
    const ep = state.currentEpisode;
    if (!ep) return;
    const isPatreon = ep.source === "patreon";
    const isPlayed = Boolean(state.progress[ep.id]?.played);

    el.playerTitle.textContent = ep.title;
    el.playerDate.textContent = `${formatDate(ep.timestamp)}${ep.duration ? " • " + formatTime(ep.duration) : ""}`;
    el.playerBadge.textContent = isPatreon ? "PATREON" : "PUBLIC";
    el.playerBadge.className = `badge ${isPatreon ? "badge-patreon" : "badge-public"}`;

    el.fpDate.textContent = formatLongDate(ep.timestamp);
    el.fpTitle.textContent = ep.title;
    el.fpSourceText.textContent = isPatreon ? "WAR MODE • PATREON" : "WAR MODE • PUBLIC";
    el.fpSourceText.className = `fp-source ${isPatreon ? "is-patreon" : "is-public"}`;
    el.fpPlayedTag.classList.toggle("hidden", !isPlayed);

    el.fpNotesBody.textContent = ep.description || "No show notes available for this episode.";

    el.fpPlayedBtn.classList.toggle("is-played", isPlayed);
    el.fpPlayedBtnLabel.textContent = isPlayed ? "Unplay" : "Played";

    const autoOn = state.settings.autoplay !== false;
    el.fpAutoplayBtn.classList.toggle("active", autoOn);
  }

  function openFullPlayer() {
    if (!state.currentEpisode) return;
    state.playerExpanded = true;
    syncFullPlayerMetadata();
    el.fullPlayer.classList.remove("hidden");
    document.body.classList.add("player-expanded");
  }

  function closeFullPlayer() {
    state.playerExpanded = false;
    el.fullPlayer.classList.add("hidden");
    el.fpSheet.style.transform = "";
    document.body.classList.remove("player-expanded");
  }

  function setNotesVisible(show) {
    state.showingNotes = Boolean(show);
    el.fpArtworkWrap.classList.toggle("hidden", state.showingNotes);
    el.fpNotesPanel.classList.toggle("hidden", !state.showingNotes);
    el.fpNotesBtn.classList.toggle("active", state.showingNotes);
  }

  function playEpisode(epId, autoExpand) {
    const ep = state.merged.find((e) => e.id === epId);
    if (!ep) return;

    if (state.currentEpisode && state.currentEpisode.id === ep.id) {
      if (el.audio.paused) {
        el.audio.play().catch(console.warn);
      } else {
        el.audio.pause();
      }
      if (autoExpand) openFullPlayer();
      return;
    }

    state.currentEpisode = ep;
    setNotesVisible(false);
    el.playerDock.classList.remove("hidden");
    syncFullPlayerMetadata();

    const saved = state.progress[ep.id];
    const resumeAt = saved && !saved.played && saved.currentTime > 5 ? saved.currentTime : 0;

    el.audio.src = ep.audioUrl;
    el.audio.playbackRate = state.settings.speed || 1.0;

    const initDur = ep.duration || 0;
    el.timeCurrent.textContent = formatTime(resumeAt);
    el.timeRemaining.textContent = `-${formatTime(Math.max(0, initDur - resumeAt))}`;
    const initPct = initDur > 0 ? (resumeAt / initDur) * 100 : 0;
    el.seekBar.value = initPct.toFixed(2);
    updateScrubberFill(initPct);

    const onMeta = () => {
      const dur = el.audio.duration || ep.duration || 0;
      if (resumeAt > 0 && resumeAt < (dur || Infinity) - 10) {
        el.audio.currentTime = resumeAt;
      }
      const cur = el.audio.currentTime || 0;
      el.timeCurrent.textContent = formatTime(cur);
      el.timeRemaining.textContent = `-${formatTime(Math.max(0, dur - cur))}`;
      if (dur > 0) {
        const pct = (cur / dur) * 100;
        el.seekBar.value = pct.toFixed(2);
        updateScrubberFill(pct);
      }
      el.audio.removeEventListener("loadedmetadata", onMeta);
    };
    el.audio.addEventListener("loadedmetadata", onMeta);

    el.audio.play().catch((err) => {
      console.warn("Playback error:", err);
      showBanner(`Unable to play audio for <strong>${escapeHtml(ep.title)}</strong>. If this is a Patreon episode, your private RSS token may need to be refreshed.`);
    });

    updateMediaSession(ep);
    applyFiltersAndRender();
    if (autoExpand) openFullPlayer();
  }

  function updateMediaSession(ep) {
    if (!("mediaSession" in navigator)) return;
    const iconAbsUrl = new URL("./icon.png?v=5", window.location.href).href;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: ep.title,
      artist: "WAR MODE",
      album: ep.source === "patreon" ? "WAR MODE (Patreon)" : "WAR MODE (Public)",
      artwork: [
        { src: iconAbsUrl, sizes: "512x512", type: "image/png" }
      ]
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
    const dur = el.audio.duration || state.currentEpisode?.duration || 0;
    const next = Math.max(0, Math.min(dur || 0, el.audio.currentTime + delta));
    el.audio.currentTime = next;
  }

  function getAdjacentEpisodeId(step) {
    if (!state.currentEpisode || state.filtered.length === 0) return null;
    const idx = state.filtered.findIndex((e) => e.id === state.currentEpisode.id);
    if (idx === -1) return null;
    const target = state.filtered[idx + step];
    return target ? target.id : null;
  }

  function playAdjacent(step) {
    const targetId = getAdjacentEpisodeId(step);
    if (targetId) playEpisode(targetId, false);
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
    syncFullPlayerMetadata();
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
    if (state.currentEpisode && state.currentEpisode.id === epId) {
      syncFullPlayerMetadata();
    }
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

  // Swipe-down gesture to dismiss full-screen Now Playing sheet
  function bindSwipeDismiss() {
    let startY = null;
    let deltaY = 0;

    const onStart = (e) => {
      if (!state.playerExpanded) return;
      if (e.target.closest("input, button, .fp-notes-panel")) return;
      startY = e.touches[0].clientY;
      deltaY = 0;
      el.fpSheet.style.transition = "none";
    };

    const onMove = (e) => {
      if (startY === null) return;
      deltaY = e.touches[0].clientY - startY;
      if (deltaY > 0) {
        el.fpSheet.style.transform = `translateY(${deltaY}px)`;
      }
    };

    const onEnd = () => {
      if (startY === null) return;
      el.fpSheet.style.transition = "transform 0.2s ease";
      if (deltaY > 85) {
        closeFullPlayer();
      } else {
        el.fpSheet.style.transform = "";
      }
      startY = null;
      deltaY = 0;
    };

    el.fpSheet.addEventListener("touchstart", onStart, { passive: true });
    el.fpSheet.addEventListener("touchmove", onMove, { passive: true });
    el.fpSheet.addEventListener("touchend", onEnd, { passive: true });
  }

  // Wire up events
  function bindEvents() {
    mountHideDuplicatesToggle();
    bindSwipeDismiss();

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
      if (btn) {
        const action = btn.dataset.action;
        const id = btn.dataset.id;
        if (action === "play") playEpisode(id, false);
        if (action === "toggle-played") togglePlayed(id);
        return;
      }
      // Tapping the active episode card opens the full-screen player
      const card = e.target.closest(".episode-card.playing");
      if (card) openFullPlayer();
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

    // Mini & Full Player controls
    const togglePlay = () => {
      if (!el.audio.src) return;
      if (el.audio.paused) el.audio.play();
      else el.audio.pause();
    };

    el.btnPlayPause.addEventListener("click", togglePlay);
    el.fpPlayPause.addEventListener("click", togglePlay);
    el.miniBack15.addEventListener("click", () => seekBy(-15));
    el.btnBack15.addEventListener("click", () => seekBy(-15));
    el.btnFwd30.addEventListener("click", () => seekBy(30));
    el.btnPrev.addEventListener("click", () => playAdjacent(-1));
    el.btnNext.addEventListener("click", () => playAdjacent(1));

    el.miniExpandArea.addEventListener("click", openFullPlayer);
    el.miniExpandArea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openFullPlayer();
      }
    });
    el.btnExpandPlayer.addEventListener("click", openFullPlayer);
    el.fpCloseBtn.addEventListener("click", closeFullPlayer);
    el.fpGrabber.addEventListener("click", closeFullPlayer);

    el.fpNotesBtn.addEventListener("click", () => setNotesVisible(!state.showingNotes));
    el.fpPlayedBtn.addEventListener("click", () => {
      if (state.currentEpisode) togglePlayed(state.currentEpisode.id);
    });
    el.fpAutoplayBtn.addEventListener("click", () => {
      state.settings.autoplay = !(state.settings.autoplay !== false);
      saveJSON(KEYS.SETTINGS, state.settings);
      el.fpAutoplayBtn.classList.toggle("active", state.settings.autoplay !== false);
    });

    el.seekBar.addEventListener("input", () => {
      const dur = el.audio.duration || state.currentEpisode?.duration || 0;
      if (!dur) return;
      const pct = parseFloat(el.seekBar.value);
      const targetSec = (pct / 100) * dur;
      el.audio.currentTime = targetSec;
      el.timeCurrent.textContent = formatTime(targetSec);
      el.timeRemaining.textContent = `-${formatTime(Math.max(0, dur - targetSec))}`;
      updateScrubberFill(pct);
    });

    el.btnSpeed.textContent = formatSpeedLabel(state.settings.speed || 1.0);
    el.btnSpeed.addEventListener("click", () => {
      const curIdx = SPEEDS.indexOf(state.settings.speed || 1.0);
      const nextSpeed = SPEEDS[(curIdx + 1) % SPEEDS.length];
      state.settings.speed = nextSpeed;
      el.audio.playbackRate = nextSpeed;
      el.btnSpeed.textContent = formatSpeedLabel(nextSpeed);
      saveJSON(KEYS.SETTINGS, state.settings);
    });

    // Audio events
    el.audio.addEventListener("play", () => {
      syncPlayButtonIcons(true);
      applyFiltersAndRender();
    });

    el.audio.addEventListener("pause", () => {
      syncPlayButtonIcons(false);
      persistCurrentProgress(false);
      applyFiltersAndRender();
    });

    el.audio.addEventListener("timeupdate", () => {
      const cur = el.audio.currentTime || 0;
      const dur = el.audio.duration || state.currentEpisode?.duration || 0;
      el.timeCurrent.textContent = formatTime(cur);
      if (dur > 0) {
        const pct = (cur / dur) * 100;
        el.timeRemaining.textContent = `-${formatTime(Math.max(0, dur - cur))}`;
        el.seekBar.value = pct.toFixed(2);
        updateScrubberFill(pct);
      }
      const now = Date.now();
      if (now - state.lastSaveTs > 5000) {
        state.lastSaveTs = now;
        persistCurrentProgress(false);
      }
    });

    el.audio.addEventListener("ended", () => {
      // Grab next episode ID BEFORE marking played & re-filtering (fixes Unplayed / In Progress Auto-Next)
      const nextId = state.settings.autoplay !== false ? getAdjacentEpisodeId(1) : null;
      syncPlayButtonIcons(false);
      persistCurrentProgress(true);
      applyFiltersAndRender();
      if (nextId) {
        playEpisode(nextId, false);
      }
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      if (e.key === "Escape" && state.playerExpanded) {
        closeFullPlayer();
      } else if (e.code === "Space" && el.audio.src) {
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
      rebuildAndRender();
      updatePatreonButtonState();
      const dupNote = state.duplicateCount > 0 ? ` (${state.duplicateCount} free duplicates hidden)` : "";
      setModalStatus(el.patreonStatus, `Imported ${episodes.length} Patreon episodes locally${dupNote}.`, false);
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
