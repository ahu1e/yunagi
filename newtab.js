// Страховка волны появления (см. revealWhenWallpaperReady): волна стартует
// только после готовности фона, поэтому если проверка почему-то не случится,
// таймер всё равно раскроет страницу. Первый оператор файла: ошибки ниже
// не должны оставлять пустой экран.
const revealFallback = setTimeout(revealPage, 2000);

function revealPage() {
  if (document.body.classList.contains("assets-ready")) return;
  clearTimeout(revealFallback);
  document.body.classList.add("assets-ready");
  // Отсчитываем время от показа, чтобы не обрезать анимацию на медленных обоях.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) document.body.classList.remove("page-enter");
  else setTimeout(() => document.body.classList.remove("page-enter"), 600);
}

const DEFAULTS = {
  profiles: [{ id: "personal", name: "Личное" }, { id: "work", name: "Работа" }, { id: "study", name: "Учёба" }, { id: "rest", name: "Отдых" }],
  activeProfileId: "personal",
  ambientSound: "rain",
  ambientVolume: 35,
  ambientSleepMinutes: 0,
  game2048: { version: 1, board: Array(16).fill(0), score: 0, best: 0, continued: false, undo: null },
  bookmarks: [
    { id: "legacy-bookmarks-0", name: "YouTube", url: "https://youtube.com", color: "#d34b4b" },
    { id: "legacy-bookmarks-1", name: "Spotify", url: "https://open.spotify.com", color: "#4e946b" },
    { id: "legacy-bookmarks-2", name: "Reddit", url: "https://reddit.com", color: "#bd654e" },
    { id: "legacy-bookmarks-3", name: "Twitch", url: "https://twitch.tv", color: "#7662a8" },
    { id: "legacy-bookmarks-4", name: "GitHub", url: "https://github.com", color: "#59606b" },
    { id: "legacy-bookmarks-5", name: "X", url: "https://x.com", color: "#4e535b" }
  ],
  engine: "google",
  city: "Tokyo",
  cityLocation: null,
  units: "celsius",
  timeFormat: "24",
  brightness: 76,
  shade: 27,
  scale: 100,
  position: "center",
  accent: "snow",
  scene: "classic",
  atmosphereEffect: "preset",
  clockFace: "preset",
  poster: false,
  posterPosition: "right",
  cinema: false,
  liteMode: false,
  surfaceStyle: "frosted",
  customWallpaper: "",
  customForeground: "",
  foregroundEnabled: false,
  foregroundBehindWidgets: ["date", "clock"],
  customVideo: "",
  hasCustomVideo: false,
  videoEnabled: false,
  parallaxEnabled: false,
  widgetSizes: { weather: 100, bookmarks: 100, date: 100, clock: 100 },
  hiddenWidgets: [],
  faviconEnabled: true,
  iconStyle: "color",
  layoutMode: "free",
  widgetLayout: {
    weather: { x: 1, y: 1, w: 2, h: 0 },
    bookmarks: { x: 1, y: 3, w: 1, h: 0 },
    date: { x: 22, y: 1, w: 2, h: 0 },
    clock: { x: 22, y: 3, w: 2, h: 0 },
    search: { x: 8, y: 10, w: 10, h: 0 },
    tools: { x: 9.5, y: 12, w: 7, h: 0 }
  },
  layoutWorkspace: { version: 1, base: null, variants: {}, history: [] },
  showCaption: true,
  snowEnabled: false,
  snowAccumulation: true,
  snowDensity: 45,
  snowWind: 20,
  snowSchedule: false,
  themeMode: "manual",
  daylightWallpaper: true,
  idleClockDelay: 120,
  focusNote: "",
  focusTasks: []
};

const ENGINES = {
  google: { label: "Google", mark: "G", url: "https://www.google.com/search?q=" },
  duckduckgo: { label: "DuckDuckGo", mark: "D", url: "https://duckduckgo.com/?q=" },
  bing: { label: "Bing", mark: "b", url: "https://www.bing.com/search?q=" }
};

// Короткие спокойные образы: без советов, оценок и призывов.
const SEARCH_CAPTIONS = [
  "Мягкий свет и немного тишины",
  "Тихое начало нового дня",
  "Шелест листвы за открытым окном",
  "Тёплый свет в знакомом окне",
  "Небо отражается в воде",
  "Лёгкий ветер в кронах деревьев",
  "Тихий вечер у окна",
  "Солнечные пятна на полу",
  "Капли дождя на стекле",
  "Свет сквозь тонкие шторы",
  "Запах свежего воздуха после дождя",
  "Медленные облака над городом",
  "Прохлада утра и тёплая чашка",
  "Далёкий шум моря",
  "Мягкие тени в вечернем свете",
  "Тихий сад после дождя",
  "Последние лучи на крышах",
  "Тёплый плед и открытая книга",
  "Свет фонарей на мокрой улице",
  "Тишина между волнами",
  "Ахули нет то?)"
];

const CAPTION_ROTATE_MS = 5 * 60 * 1000;
let captionIndex = 0;
let captionTimer = 0;

const WEATHER_SYMBOLS = {
  clearsky: ["☀", "Ясно"], fair: ["🌤", "Преимущественно ясно"],
  partlycloudy: ["⛅", "Переменная облачность"], cloudy: ["☁", "Облачно"], fog: ["🌫", "Туман"],
  lightrain: ["🌦", "Небольшой дождь"], rain: ["🌧", "Дождь"], heavyrain: ["🌧", "Сильный дождь"],
  lightrainshowers: ["🌦", "Кратковременный дождь"], rainshowers: ["🌧", "Ливень"], heavyrainshowers: ["🌧", "Сильный ливень"],
  lightsleet: ["🌧", "Небольшой дождь со снегом"], sleet: ["🌨", "Дождь со снегом"], heavysleet: ["🌨", "Сильный дождь со снегом"],
  lightsnow: ["🌨", "Небольшой снег"], snow: ["❄", "Снег"], heavysnow: ["❄", "Сильный снег"],
  lightsnowshowers: ["🌨", "Небольшой снегопад"], snowshowers: ["❄", "Снегопад"], heavysnowshowers: ["❄", "Сильный снегопад"],
  rainandsnow: ["🌨", "Дождь со снегом"], heavyrainandsnow: ["🌨", "Сильный дождь со снегом"],
  lightrainandthunder: ["⛈", "Дождь с грозой"], rainandthunder: ["⛈", "Дождь с грозой"],
  heavyrainandthunder: ["⛈", "Сильная гроза"], thunderstorm: ["⛈", "Гроза"]
};

function weatherPresentation(symbol) {
  const normalized = String(symbol || "cloudy").replace(/_(day|night|polartwilight)$/, "");
  if (WEATHER_SYMBOLS[normalized]) return WEATHER_SYMBOLS[normalized];
  if (normalized.includes("thunder")) return ["⛈", "Гроза"];
  if (normalized.includes("snow")) return ["❄", "Снег"];
  if (normalized.includes("sleet")) return ["🌨", "Дождь со снегом"];
  if (normalized.includes("rain")) return ["🌧", "Дождь"];
  return ["☁", "Облачно"];
}

function weatherSvg(icon) {
  const cloud = '<path d="M6 17h11a4 4 0 0 0 .2-8A5.5 5.5 0 0 0 6.6 8 4.5 4.5 0 0 0 6 17Z"/>';
  const sun = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>';
  const snow = '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3"/>';
  let paths = cloud;
  if (icon === "☀") paths = sun;
  else if (icon === "❄") paths = snow;
  else if (icon === "⛈") paths += '<path d="m12 14-3 5h4l-2 4"/>';
  else if (["🌧", "🌦", "🌨"].includes(icon)) paths += '<path d="m7 20-1 2m6-2-1 2m6-2-1 2"/>';
  else if (icon === "🌫") paths += '<path d="M4 20h16M7 23h10"/>';
  else if (["🌤", "⛅"].includes(icon)) paths = '<path d="M5 2v2M1 6h2m5-3L7 4"/><path d="M3 10a4 4 0 1 1 7-3"/>' + cloud;
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths + '</svg>';
}

async function fetchWeatherJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Ошибка сервиса погоды: ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

const ACCENT_PALETTES = {
  snow: { color: "#f5f1e9", edge: "rgba(255,255,255,.30)" },
  ice: { color: "#cce9f4", edge: "rgba(204,233,244,.36)" },
  lavender: { color: "#ded0f4", edge: "rgba(222,208,244,.34)" },
  rose: { color: "#f0cad9", edge: "rgba(240,202,217,.34)" },
  moss: { color: "#d6e4d0", edge: "rgba(214,228,208,.34)" }
};

let settings = structuredClone(DEFAULTS);
let drawerKind = "general";
let toastTimer;
let weatherRequest = 0;
let snowContext;
let snowflakes = [];
let snowFrame = 0;
let snowLastFrame = 0;
let snowResizeFrame = 0;
const snowSpriteCache = new Map();
let draggedBookmarkIndex = null;
let parallaxFrame = 0;
let focusNoteSaveTimer;
let videoObjectUrl = "";
let videoObjectSource = "";
let videoLoadingSource = "";
let videoLoadingPromise = null;
let videoLoadGeneration = 0;
let idleTimer = 0;
let lastIdleResetAt = 0;
let wallpaperObjectUrl = "";
let wallpaperObjectSource = "";
let wallpaperLoadingSource = "";
let wallpaperLoadingPromise = null;
let wallpaperLoadGeneration = 0;
let foregroundObjectUrl = "";
let foregroundObjectSource = "";
let foregroundLoadingSource = "";
let foregroundLoadingPromise = null;
let foregroundLoadGeneration = 0;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

let savedSettings = {};
let saveQueue = Promise.resolve();
const pendingStorageKeys = new Map();
const deferredStorageKeys = new Set();
const failedListBases = new Map();
let profileReloadPending = false;
const LIST_LIMITS = { bookmarks: 24, focusTasks: 12 };
const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function newItemId() {
  return globalThis.crypto?.randomUUID?.() || `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function identifyList(items, key, fresh = false) {
  const used = new Set();
  return (Array.isArray(items) ? items : []).map((item, index) => {
    let id = typeof item.id === "string" && /^[\w-]{1,100}$/.test(item.id) ? item.id : fresh ? newItemId() : `legacy-${key}-${index}`;
    if (used.has(id)) id = `${id}-${index}`;
    used.add(id);
    return { ...item, id };
  });
}

// Three-way merge: keep remote additions and independent field edits; deletion
// wins over editing an existing item. An intentional local reorder wins order.
function mergeListChanges(base, local, remote) {
  const before = new Map(base.map(item => [item.id, item]));
  const ours = new Map(local.map(item => [item.id, item]));
  const theirs = new Map(remote.map(item => [item.id, item]));
  const merged = new Map();
  for (const [id, item] of theirs) {
    if (before.has(id) && !ours.has(id)) continue;
    merged.set(id, { ...item });
  }
  for (const [id, item] of ours) {
    const original = before.get(id);
    if (!original) { merged.set(id, { ...item }); continue; }
    if (!theirs.has(id)) continue;
    const result = merged.get(id);
    for (const [key, value] of Object.entries(item)) {
      if (!sameValue(value, original[key])) result[key] = value;
    }
  }
  const localOrder = local.filter(item => before.has(item.id)).map(item => item.id);
  const baseOrder = base.filter(item => ours.has(item.id)).map(item => item.id);
  const reordered = !sameValue(localOrder, baseOrder);
  const ids = (reordered ? local : remote).map(item => item.id).filter(id => merged.has(id));
  // A restored/new item keeps its position relative to the next local item.
  // Preserve remote ordering unless the user actually reordered existing items.
  if (!reordered) local.forEach((item, index) => {
    if (before.has(item.id) || ids.includes(item.id) || !merged.has(item.id)) return;
    const next = local.slice(index + 1).find(candidate => ids.includes(candidate.id));
    ids.splice(next ? ids.indexOf(next.id) : ids.length, 0, item.id);
  });
  for (const item of [...remote, ...local]) if (!ids.includes(item.id)) ids.push(item.id);
  return ids.filter(id => merged.has(id)).map(id => merged.get(id));
}

async function withSettingsLock(write) {
  if (globalThis.navigator?.locks?.request) return navigator.locks.request("yunagi-settings", write);
  // Preview/test hosts without Web Locks retain the per-page write queue.
  return write();
}

async function loadSettings() {
  let readFailed = false;
  try {
    let stored;
    if (globalThis.chrome?.storage?.local) {
      stored = await chrome.storage.local.get([...Object.keys(DEFAULTS).filter(key => key !== "customVideo"), "snowIntensity"]);
      if (stored.videoEnabled && stored.hasCustomVideo) Object.assign(stored, await chrome.storage.local.get("customVideo"));
    } else stored = JSON.parse(localStorage.getItem("yunagi-settings") || localStorage.getItem("yukinagi-settings") || "{}");
    settings = normalizeImportedSettings(stored);
    // Disabled video is kept in storage without loading its large data URL.
    if (!stored.videoEnabled && stored.hasCustomVideo) settings.hasCustomVideo = true;
  } catch (error) {
    readFailed = true;
    console.warn("yunagi: using default settings", error);
    settings = structuredClone(DEFAULTS);
    showToast("Не удалось прочитать настройки. Исходные данные не изменены.");
  }
  savedSettings = structuredClone(settings);
  globalThis.YunagiLayouts?.load();
  if (!readFailed && migrateWidgetLayout(settings.widgetLayout)) saveSettings();
}

// Прежний дефолт держал правый столбец в колонке 22 — колонка 24 оставалась пустой,
// и правый край виджетов не совпадал с отступом слева. Сдвигаем только нетронутый макет.
function migrateWidgetLayout(layout) {
  const dateCell = layout?.date;
  const clockCell = layout?.clock;
  if (!dateCell || !clockCell) return false;
  const untouched =
    dateCell.x === 22 && dateCell.w === 2 && dateCell.y === 1 &&
    clockCell.x === 22 && clockCell.w === 2 && clockCell.y === 3;
  if (!untouched) return false;
  dateCell.x = 23;
  clockCell.x = 23;
  return true;
}

function saveSettings(options = {}) {
  if (!options.replaceLists) globalThis.YunagiLayouts?.beforeSave();
  const sourceProfile = settings.activeProfileId || "personal";
  const patch = {};
  const base = {};
  for (const key of Object.keys(LIST_LIMITS)) {
    if (!sameValue(settings[key], savedSettings[key])) settings[key] = identifyList(settings[key], key, true);
  }
  for (const [key, value] of Object.entries(settings)) {
    if (!options.includeMedia && ["customWallpaper", "customVideo", "customForeground"].includes(key)) continue;
    if (!sameValue(value, savedSettings[key])) {
      patch[key] = structuredClone(value);
      base[key] = structuredClone(savedSettings[key]);
    }
  }
  if (!Object.keys(patch).length) return saveQueue.then(result => result !== false ||
    // A media failure can be fully rolled back by its caller. Its old queue
    // result must not block switching profiles once there is nothing to retry.
    Object.keys(DEFAULTS).every(key => sameValue(settings[key], savedSettings[key])));
  Object.assign(savedSettings, structuredClone(patch));
  for (const key of Object.keys(patch)) pendingStorageKeys.set(key, (pendingStorageKeys.get(key) || 0) + 1);
  const write = async () => {
    try {
      await withSettingsLock(async () => {
        const listKeys = Object.keys(patch).filter(key => Object.hasOwn(LIST_LIMITS, key));
        let stored = globalThis.chrome?.storage?.local
          ? await chrome.storage.local.get([...listKeys, ...(patch.layoutWorkspace ? ["layoutWorkspace"] : []), ...(patch.game2048 ? ["game2048"] : []), "activeProfileId"])
          : JSON.parse(localStorage.getItem("yunagi-settings") || "{}");
        const inactive = !options.replaceLists && stored.activeProfileId && stored.activeProfileId !== sourceProfile;
        if (inactive && globalThis.YunagiProfiles) stored = await YunagiProfiles.snapshot(sourceProfile);
        const committed = structuredClone(patch);
        if (committed.layoutWorkspace && !options.replaceLists && globalThis.YunagiLayouts) {
          committed.layoutWorkspace = YunagiLayouts.merge(base.layoutWorkspace, committed.layoutWorkspace, stored.layoutWorkspace, DEFAULTS);
        }
        if (committed.game2048 && !options.replaceLists && globalThis.Yunagi2048Core) {
          committed.game2048 = Yunagi2048Core.normalize(committed.game2048);
          // Tabs share one board; an older board must never lower the record.
          committed.game2048.best = Math.max(committed.game2048.best, Yunagi2048Core.normalize(stored.game2048).best);
        }
        for (const key of listKeys) {
          const original = failedListBases.get(key) || base[key] || [];
          if (!options.replaceLists) committed[key] = mergeListChanges(
            identifyList(original, key), patch[key], identifyList(stored[key] ?? original, key));
          if (committed[key].length > LIST_LIMITS[key]) throw new Error(`Достигнут лимит списка (${LIST_LIMITS[key]}). Изменения не сохранены.`);
        }
        if (globalThis.YunagiProfiles) await YunagiProfiles.persist(committed, sourceProfile, inactive, stored);
        else if (globalThis.chrome?.storage?.local) await chrome.storage.local.set(committed);
        else localStorage.setItem("yunagi-settings", JSON.stringify({ ...stored, ...committed }));
        const mergedKeys = [];
        for (const [key, value] of Object.entries(committed)) {
          if (sameValue(settings[key], patch[key])) {
            if (!sameValue(settings[key], value)) mergedKeys.push(key);
            settings[key] = structuredClone(value);
          }
          if (sameValue(savedSettings[key], patch[key])) savedSettings[key] = structuredClone(value);
          failedListBases.delete(key);
        }
        if (mergedKeys.length) { globalThis.YunagiLayouts?.settingsChanged(mergedKeys, true); refreshSettingsView(mergedKeys); }
      });
      return true;
    } catch (error) {
      for (const key of Object.keys(patch)) {
        if (sameValue(savedSettings[key], patch[key])) savedSettings[key] = structuredClone(base[key]);
        if (Object.hasOwn(LIST_LIMITS, key) && !failedListBases.has(key)) failedListBases.set(key, base[key] || []);
      }
      console.error("Could not save yunagi settings", error);
      showToast(error.message?.startsWith("Достигнут лимит") ? error.message : "Не удалось сохранить настройку");
      return false;
    } finally {
      for (const key of Object.keys(patch)) {
        const count = pendingStorageKeys.get(key) - 1;
        if (count) pendingStorageKeys.set(key, count);
        else pendingStorageKeys.delete(key);
      }
      const keys = [...deferredStorageKeys].filter(key => !pendingStorageKeys.has(key));
      if (profileReloadPending && !pendingStorageKeys.size && globalThis.YunagiProfiles) {
        profileReloadPending = false; deferredStorageKeys.clear();
        await YunagiProfiles.reload();
      } else if (keys.length && globalThis.chrome?.storage?.local) {
        keys.forEach(key => deferredStorageKeys.delete(key));
        try {
          const latest = await chrome.storage.local.get(keys);
          await applySettingsChanges(Object.fromEntries(keys.map(key => [key, { newValue: latest[key] }])));
        } catch (error) { console.warn("yunagi: settings reconciliation failed", error); }
      }
    }
  };
  saveQueue = saveQueue.then(write, write);
  return saveQueue;
}

function refreshSettingsView(keys = Object.keys(DEFAULTS)) {
  if (keys.length === 1 && keys[0] === "game2048") {
    globalThis.Yunagi2048?.settingsChanged(keys);
    return;
  }
  renderAppearance();
  renderBookmarks();
  updateEngineButton();
  updateClock();
  if (keys.includes("focusNote")) $("#focusNote").value = settings.focusNote || "";
  if (keys.includes("focusTasks")) renderFocusTasks();
  setSnowEffect(isSnowEffectActive());
  resetIdleTimer(true);
  globalThis.YunagiFeatures?.settingsChanged(keys);
  globalThis.Yunagi2048?.settingsChanged(keys);
  globalThis.YunagiSearch?.refresh();
}

async function applySettingsChanges(changes) {
    if (changes.activeProfileId && changes.activeProfileId.newValue !== settings.activeProfileId && globalThis.YunagiProfiles) {
      flushPendingSave();
      if (pendingStorageKeys.size) { profileReloadPending = true; return; }
      await YunagiProfiles.reload(); return;
    }
    if (profileReloadPending) return;
    const preserveLayout = (globalThis.YunagiLayouts?.FIELDS || []).some(key => pendingStorageKeys.has(key) || !sameValue(settings[key], savedSettings[key]));
    const changedKeys = [];
    let weatherChanged = false;
    for (const [key, change] of Object.entries(changes)) {
      if (!Object.hasOwn(DEFAULTS, key)) continue;
      if (pendingStorageKeys.has(key)) { deferredStorageKeys.add(key); continue; }
      // Keep edits that this tab has not saved yet.
      if (JSON.stringify(settings[key]) !== JSON.stringify(savedSettings[key])) continue;
      const incoming = change.newValue ?? structuredClone(DEFAULTS[key]);
      const value = Object.hasOwn(LIST_LIMITS, key) ? identifyList(incoming, key) : incoming;
      if (JSON.stringify(settings[key]) === JSON.stringify(value)) continue;
      settings[key] = structuredClone(value);
      savedSettings[key] = structuredClone(value);
      changedKeys.push(key);
      if (["city", "cityLocation", "units"].includes(key)) weatherChanged = true;
    }
    if (!changedKeys.length) return;
    globalThis.YunagiLayouts?.settingsChanged(changedKeys, preserveLayout);
    if (settings.videoEnabled && settings.hasCustomVideo && !settings.customVideo) {
      const media = await chrome.storage.local.get("customVideo");
      settings.customVideo = media.customVideo || "";
      savedSettings.customVideo = settings.customVideo;
    }
    refreshSettingsView(changedKeys);
    if (weatherChanged) updateWeather();
    const drawerKeys = {
      general: ["engine", "showCaption", "hiddenWidgets", "layoutMode"],
      appearance: ["scene", "atmosphereEffect", "clockFace", "poster", "posterPosition", "cinema", "liteMode", "accent", "surfaceStyle", "themeMode"],
      background: ["customWallpaper", "customForeground", "foregroundEnabled", "foregroundBehindWidgets", "customVideo", "hasCustomVideo", "videoEnabled", "parallaxEnabled", "brightness", "shade", "scale", "position", "daylightWallpaper"],
      snow: ["snowEnabled", "snowAccumulation", "snowSchedule", "snowDensity", "snowWind"],
      weather: ["city", "cityLocation", "units", "widgetSizes"],
      clock: ["timeFormat", "idleClockDelay", "widgetSizes"],
      bookmarks: ["bookmarks", "faviconEnabled", "iconStyle", "widgetSizes"]
    };
    if (document.body.classList.contains("drawer-open") && changedKeys.some(key => drawerKeys[drawerKind]?.includes(key))) {
      const focused = document.activeElement;
      const cityInput = $(".city-control input");
      const cityDraft = cityInput && cityInput.value !== settings.city ? cityInput.value : null;
      const controls = [...$("#settingsDrawer").querySelectorAll("input, select, button, textarea")];
      const index = controls.indexOf(focused);
      renderDrawer();
      if (cityDraft !== null) {
        const replacement = $(".city-control input");
        replacement.value = cityDraft;
        replacement.dispatchEvent(new Event("input", { bubbles: true }));
      }
      $("#settingsDrawer").querySelectorAll("input, select, button, textarea")[index]?.focus();
    }
}

function setupSettingsSync() {
  globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => {
    if (area === "local") return applySettingsChanges(changes).catch(error => console.warn("yunagi: settings sync failed", error));
  });
}

let widgetLayoutFrame = 0;
let pendingSaveTimer = 0;

function scheduleWidgetLayout() {
  if (widgetLayoutFrame) return;
  widgetLayoutFrame = requestAnimationFrame(() => { widgetLayoutFrame = 0; renderWidgetLayout(); });
}

function scheduleSaveSettings() {
  clearTimeout(pendingSaveTimer);
  pendingSaveTimer = setTimeout(() => { pendingSaveTimer = 0; saveSettings(); }, 350);
}

function flushPendingSave() {
  if (!pendingSaveTimer && !focusNoteSaveTimer) return;
  clearTimeout(pendingSaveTimer);
  clearTimeout(focusNoteSaveTimer);
  pendingSaveTimer = 0;
  focusNoteSaveTimer = 0;
  saveSettings();
}

// Дешёвая часть внешнего вида — только CSS-переменные и класс параллакса.
// Вызывается на каждый тик слайдера (input): перетаскивание яркости не должно
// дергать обои, видео и тему — для этого есть полная renderAppearance().
function applyAppearanceVars() {
  document.documentElement.dataset.surface = ["metal", "frosted", "clear"].includes(settings.surfaceStyle) ? settings.surfaceStyle : DEFAULTS.surfaceStyle;
  const brightness = Number(settings.brightness) || DEFAULTS.brightness;
  const shade = Number(settings.shade) || 0;
  const scale = Number(settings.scale) || 100;
  const parallaxActive = Boolean(settings.parallaxEnabled) && !settings.liteMode && !reducedMotion.matches;
  document.documentElement.style.setProperty("--wallpaper-brightness", String(brightness / 100));
  document.documentElement.style.setProperty("--wallpaper-shade", String(shade / 100));
  document.documentElement.style.setProperty("--wallpaper-scale", String((scale / 100) * (parallaxActive ? 1.025 : 1)));
  document.body.classList.toggle("parallax-enabled", parallaxActive);
  if (!parallaxActive) {
    document.documentElement.style.setProperty("--parallax-x", "0px");
    document.documentElement.style.setProperty("--parallax-y", "0px");
  }
  applyIconStyle();
}

function renderAppearance() {
  applyAppearanceVars();
  updateTheme();
  scheduleWidgetLayout();
  for (const widget of ["weather", "bookmarks", "date", "clock"]) {
    const size = Number(settings.widgetSizes?.[widget]) || 100;
    document.documentElement.style.setProperty(`--widget-${widget}-scale`, String(size / 100));
  }
  updateWallpaperImage();
  renderForeground();
  scheduleWallpaperVideo();
  applyCaptionVisibility();
}

// Стиль значков закладок: color — обычные цветные, mono — обесцвеченные,
// Режимы рисуются CSS по классам на body, разметка значков не меняется.
function applyIconStyle() {
  const mode = settings.iconStyle === "mono" ? settings.iconStyle : "color";
  document.body.classList.toggle("icons-mono", mode === "mono");
}

// Появление страницы ждёт готовности фона. Пока класс assets-ready не стоит,
// CSS держит все анимации появления на паузе в нулевой точке (см. styles.css):
// вкладка остаётся тёмной, а потом фон и интерфейс проступают вместе —
// картинка не догружается уже поверх «появившейся» страницы и не выскакивает
// куском. Страховочный таймер в начале файла гарантирует, что волна стартует
// даже если эта функция почему-то не выполнится.
async function revealWhenWallpaperReady() {
  if (document.body.classList.contains("assets-ready")) return;
  if (reducedMotion.matches) return revealPage();
  // The preload and CSS use the same local resource. Avoid a synchronous
  // computed-style read while the widgets are still being populated.
  const pending = [];
  if (settings.customWallpaper && wallpaperLoadingPromise) {
    pending.push(wallpaperLoadingPromise);
  } else {
    const image = new Image();
    image.src = "Image.webp";
    if (!image.complete) pending.push(new Promise(resolve => {
      image.onload = image.onerror = resolve;
    }));
  }
  if (settings.foregroundEnabled && foregroundLoadingPromise) pending.push(foregroundLoadingPromise);
  if (pending.length) await Promise.allSettled(pending);
  revealPage();
}

const WIDGET_LAYOUT_DEFAULTS = {
  weather: { x: 1, y: 1, w: 2, h: 0 },
  bookmarks: { x: 1, y: 3, w: 1, h: 0 },
  date: { x: 23, y: 1, w: 2, h: 0 },
  clock: { x: 23, y: 3, w: 2, h: 0 },
  search: { x: 8, y: 10, w: 10, h: 0 },
  tools: { x: 9.5, y: 12, w: 7, h: 0 }
};
// Subdivide the existing coordinates so saved layouts keep their positions.
const LAYOUT_GRID_STEP = 0.25;

// Размеры закладок — должны совпадать с CSS (.bookmarks-card, .bookmark-grid):
// колонка не уже 48px, отступ 15+15 и бордюр 1+1, колоночный gap 8px.
// Три колонки дают ровно 192px — как у погоды, даты и часов.
const BOOKMARK_COL = 48;
const BOOKMARK_GAP = 8;
const BOOKMARK_PAD = 32;
// Небольшой допуск, чтобы карточка могла чуть вылезти за ячейку сетки,
// вместо того чтобы сжиматься из-за пары пикселей.
const BOOKMARK_COL_TOLERANCE = 8;

function renderWidgetLayout() {
  const mode = ["free", "stack", "custom"].includes(settings.layoutMode) ? settings.layoutMode : "free";
  document.body.dataset.layoutMode = mode;
  const bookmarkWidth = Number(settings.widgetLayout?.bookmarks?.w) || 3;
  const widgetScale = (key) => Math.max(0.75, Math.min(1.4, (Number(settings.widgetSizes?.[key]) || 100) / 100));
  const canvas = $(".canvas");
  const padding = getComputedStyle(canvas);
  const padLeft = parseFloat(padding.paddingLeft) || 0;
  const padRight = parseFloat(padding.paddingRight) || 0;
  const padTop = parseFloat(padding.paddingTop) || 0;
  const padBottom = parseFloat(padding.paddingBottom) || 0;
  const canvasWidth = canvas.clientWidth - padLeft - padRight;
  const canvasHeight = canvas.clientHeight - padTop - padBottom;
  const bookmarkCount = Math.min(24, Array.isArray(settings.bookmarks) ? settings.bookmarks.length : 0);
  const bookmarkScale = widgetScale("bookmarks");
  const columnsFor = (px) => Math.max(1, Math.floor((px + BOOKMARK_COL_TOLERANCE - (BOOKMARK_PAD - BOOKMARK_GAP)) / (BOOKMARK_COL + BOOKMARK_GAP)));
  const widthFor = (cols) => cols * BOOKMARK_COL + (cols - 1) * BOOKMARK_GAP + BOOKMARK_PAD;
  // Справа всегда стоит столбец с календарём и часами — широкой карточке
  // оставляем под него место, иначе на узких окнах виджеты налезут друг на друга.
  const bookmarkWidthLimit = Math.max(widthFor(1), canvasWidth - (Math.max(...["date", "clock"].map((key) => settings.hiddenWidgets?.includes(key) ? 0 : 192 * widgetScale(key)))) - 16);
  const bookmarkMaxCols = Math.max(1, Math.min(6, columnsFor(bookmarkWidthLimit / bookmarkScale)));
  // Форму блока задаёт пользователь в редакторе раскладки: ширина ячейки (w) — это
  // и есть ширина карточки, а колонки просто влезают в неё. Хочешь список на 6 в
  // высоту — тяни w до одной ячейки; хочешь широкий блок — тяни вправо. Высота
  // по содержимому до края холста; длинный список прокручивается внутри карточки.
  const bookmarkCellWidth = bookmarkWidth === 1
    ? widthFor(1)
    : Math.min(bookmarkWidthLimit, Math.max(widthFor(1), (bookmarkWidth / 24) * canvasWidth));
  const bookmarkColumns = mode === "stack"
    ? 3
    : Math.max(1, Math.min(bookmarkMaxCols, columnsFor(bookmarkCellWidth / bookmarkScale), Math.max(1, bookmarkCount)));
  document.documentElement.style.setProperty("--bookmark-columns", String(bookmarkColumns));
  const bookmarkNaturalWidth = Math.max(widthFor(bookmarkColumns), bookmarkCellWidth);
  const positionedItems = [];
  $$('[data-layout-item]').forEach((item) => {
    const key = item.dataset.layoutItem;
    item.hidden = Array.isArray(settings.hiddenWidgets) && settings.hiddenWidgets.includes(key);
    if (item.hidden) return;
    if (key === "tools" && mode !== "custom") return;
    const layout = settings.widgetLayout?.[key] || WIDGET_LAYOUT_DEFAULTS[key];
    if (!layout) return;
    item.classList.toggle("is-single-column", key === "bookmarks" && bookmarkColumns === 1);
    const scale = key === "search" || key === "tools" ? 1 : widgetScale(key);
    // Погода, дата и часы живут в одной сеточной ячейке — одинаковая ширина
    // (192px совпадает с карточкой закладок из трёх колонок) даёт ровные колонки
    // вместо лесенки по краям.
    const naturalWidth = key === "weather" || key === "date" || key === "clock" ? 192 : 84;
    const minimumWidth = key === "tools" ? Math.min(240, canvasWidth) : key === "search" ? Math.min(260, canvasWidth) : key === "bookmarks" ? bookmarkNaturalWidth * scale : naturalWidth * scale;
    const width = key === "search" && mode === "free"
      ? Math.min(540, canvasWidth)
      : key === "bookmarks" && mode !== "stack"
        // Ширина закладок — ровно та, что задана ячейкой (w): меньше закладок —
        // колонки становятся уже, но ширину пользователь контролирует сам.
        ? Math.min(canvasWidth, bookmarkWidthLimit, bookmarkNaturalWidth * scale)
        : Math.min(canvasWidth, Math.max((layout.w / 24) * canvasWidth, minimumWidth));
    const height = layout.h ? (layout.h / 12) * canvasHeight : 0;
    item.style.setProperty("--layout-scale", String(scale));
    item.style.width = `${width / scale}px`;
    // Закладки растут по содержимому, а maxHeight ниже ограничивает их холстом.
    const fixedHeight = key === "bookmarks" || key === "tools" ? "" : height ? `${height / scale}px` : "";
    item.style.height = fixedHeight;
    // Toolbars wrap to their contents; old saved heights must not add empty space.
    item.style.minHeight = "";
    const desiredTop = padTop + ((layout.y - 1) / 12) * canvasHeight;
    if (key === "bookmarks") item.style.maxHeight = mode === "stack"
      ? "" : `${Math.max(64, padTop + canvasHeight - desiredTop) / scale}px`;
    const cellLeft = padLeft + ((layout.x - 1) / 24) * canvasWidth;
    const cellRight = padLeft + ((layout.x - 1 + layout.w) / 24) * canvasWidth;
    // Если карточка шире своей ячейки, прижимаем её к тому краю сетки, рядом с которым она стоит:
    // правый столбец тогда выравнивается по правому краю, а не уходит лесенкой.
    const anchorRight = width > cellRight - cellLeft && (cellLeft + cellRight) / 2 >= padLeft + canvasWidth / 2;
    const rawLeft = key === "search" && mode === "free"
      ? padLeft + (canvasWidth - width) / 2
      : anchorRight ? cellRight - width : cellLeft;
    const left = Math.min(Math.max(rawLeft, padLeft), padLeft + canvasWidth - width);
    item.style.left = `${left}px`;
    positionedItems.push({ item, desiredTop, padTop, canvasHeight, key, layout });
  });
  // Apply all size writes before reading dimensions, so layout is calculated only once.
  // Берём фактическую высоту из layout: у закладок она может быть больше заданной
  // (высота задана как минимум, сверху — ограничение по низу холста).
  const finalPositions = positionedItems.map(({ item, desiredTop, padTop: top, canvasHeight: availableHeight, key, layout }) => {
    const visibleHeight = item.getBoundingClientRect().height;
    const maxTop = Math.max(top, top + availableHeight - visibleHeight);
    if (key === "tools") desiredTop = top + (layout.y - 1) / 11 * (maxTop - top);
    return { item, top: Math.max(top, Math.min(desiredTop, maxTop)) };
  });
  for (const { item, top } of finalPositions) item.style.top = `${top}px`;
  const leftStack = $("#leftStack");
  if (mode === "stack" && document.body.classList.contains("foreground-active")) {
    canvas.style.setProperty("--depth-stack-top", `${Math.max(padTop, (canvas.clientHeight - leftStack.offsetHeight) / 2)}px`);
  }
  updateLayoutGuides();
  $("#leftStack").dataset.layoutMode = mode;
  $("#layoutEditBar")?.setAttribute("aria-hidden", String(!document.body.classList.contains("layout-editing")));
  $("#toggleLayoutEdit")?.classList.toggle("is-active", document.body.classList.contains("layout-editing"));
}

// Free mode uses a fixed search width; transfer its actual geometry to the grid.
function preserveSearchGeometry() {
  if (settings.layoutMode !== "free") return;
  const search = $('[data-layout-item="search"]');
  const canvas = $(".canvas");
  if (!search || search.hidden || !canvas) return;
  // Layout dimensions exclude the temporary scale/translate of the entrance animation.
  const rect = { left: search.offsetLeft, top: search.offsetTop, width: search.offsetWidth };
  const style = getComputedStyle(canvas);
  const left = parseFloat(style.paddingLeft) || 0;
  const right = parseFloat(style.paddingRight) || 0;
  const top = parseFloat(style.paddingTop) || 0;
  const bottom = parseFloat(style.paddingBottom) || 0;
  const width = canvas.clientWidth - left - right;
  const height = canvas.clientHeight - top - bottom;
  if (width <= 0 || height <= 0 || rect.width <= 0) return;
  settings.widgetLayout.search = {
    ...settings.widgetLayout.search,
    x: 1 + (rect.left - left) / width * 24,
    y: 1 + (rect.top - top) / height * 12,
    w: rect.width / width * 24
  };
}

function setLayoutMode(mode) {
  globalThis.YunagiLayouts?.setPreview(false);
  if (mode === "custom") { preserveSearchGeometry(); preserveToolsGeometry(); }
  settings.layoutMode = mode;
  if (mode === "stack") {
    settings.widgetLayout.weather = { ...settings.widgetLayout.weather, x: 2, y: 3, h: 0 };
    settings.widgetLayout.bookmarks = { ...settings.widgetLayout.bookmarks, x: 2, y: 5, h: 0 };
  }
  document.body.classList.remove("layout-editing");
  renderWidgetLayout();
  saveSettings();
}

let layoutEditorSnapshot = null;
let layoutHistory = [];
function rememberLayout() {
  layoutHistory.push(structuredClone(settings.widgetLayout));
  if (layoutHistory.length > 40) layoutHistory.shift();
  const undo = $("#undoLayoutEdit"); if (undo) undo.disabled = false;
}
function undoLayout() {
  const previous = layoutHistory.pop();
  if (!previous) return;
  settings.widgetLayout = previous;
  $("#undoLayoutEdit").disabled = !layoutHistory.length;
  renderWidgetLayout(); saveSettings();
}
function updateLayoutGuides() {
  const active = $(".is-layout-selected");
  const vertical = $("#layoutGuideX"), horizontal = $("#layoutGuideY");
  if (!vertical || !horizontal) return;
  vertical.hidden = horizontal.hidden = true;
  if (!active || !document.body.classList.contains("layout-editing")) return;
  const cell = settings.widgetLayout[active.dataset.layoutItem];
  if (cell) $("#editorSelection").textContent = layoutDescription(active.dataset.layoutItem);
  const rect = active.getBoundingClientRect();
  for (const other of document.querySelectorAll('[data-layout-item]:not([hidden])')) {
    if (other === active) continue;
    const r = other.getBoundingClientRect();
    for (const x of [rect.left, rect.left + rect.width / 2, rect.right]) {
      if ([r.left, r.left + r.width / 2, r.right].some(v => Math.abs(x-v) < 3)) { vertical.hidden = false; vertical.style.left = x + "px"; }
    }
    for (const y of [rect.top, rect.top + rect.height / 2, rect.bottom]) {
      if ([r.top, r.top + r.height / 2, r.bottom].some(v => Math.abs(y-v) < 3)) { horizontal.hidden = false; horizontal.style.top = y + "px"; }
    }
  }
}
const LAYOUT_LABELS = { weather: "Погода", bookmarks: "Избранное", date: "Дата", clock: "Часы", search: "Поиск", tools: "Инструменты" };
function layoutDescription(key) {
  const cell = settings.widgetLayout[key], number = value => Math.round(value * 100) / 100;
  const autoHeight = key === "bookmarks" || key === "tools" || !cell.h;
  return `${LAYOUT_LABELS[key]} · ${number(cell.w)} × ${autoHeight ? "авто" : number(cell.h)} · колонка ${number(cell.x)}, ряд ${number(cell.y)}`;
}

function preserveToolsGeometry() {
  if (settings.layoutMode === "custom") return;
  const tools = $('[data-layout-item="tools"]'), canvas = $(".canvas");
  if (!tools || tools.hidden || !canvas) return;
  const rect = tools.getBoundingClientRect(), style = getComputedStyle(canvas);
  const left = parseFloat(style.paddingLeft) || 0, top = parseFloat(style.paddingTop) || 0;
  const width = canvas.clientWidth - left - (parseFloat(style.paddingRight) || 0);
  const travel = canvas.clientHeight - top - (parseFloat(style.paddingBottom) || 0) - rect.height;
  if (width <= 0 || travel <= 0) return;
  const w = Math.min(24, rect.width / width * 24);
  settings.widgetLayout.tools = { x: Math.max(1, Math.min(25 - w, 1 + (rect.left - left) / width * 24)), y: Math.max(1, Math.min(12, 1 + (rect.top - top) / travel * 11)), w, h: 0 };
}

function toggleLayoutEditor(enabled = !document.body.classList.contains("layout-editing"), options = {}) {
  const wasEditing = document.body.classList.contains("layout-editing");
  if (enabled && !wasEditing) {
    layoutHistory = [];
    $("#undoLayoutEdit").disabled = true;
    const help = $("#editorHelp"); if (help) help.open = false;
    layoutEditorSnapshot = { layoutMode: settings.layoutMode, widgetLayout: structuredClone(settings.widgetLayout), widgetSizes: structuredClone(settings.widgetSizes), hiddenWidgets: structuredClone(settings.hiddenWidgets), layoutWorkspace: structuredClone(settings.layoutWorkspace) };
    globalThis.YunagiLayouts?.beginEdit();
    preserveSearchGeometry();
    preserveToolsGeometry();
    toggleWeatherPanel(false);
    hideIdleClock();
    clearTimeout(idleTimer);
  }
  if (!enabled && wasEditing) globalThis.YunagiLayouts?.endEdit(Boolean(options.cancel));
  document.body.classList.toggle("layout-editing", enabled);
  const toolsControls = $(".workspace-tool-controls"); if (toolsControls) toolsControls.inert = enabled;
  $("#layoutEditBar").inert = !enabled;
  if (enabled) settings.layoutMode = "custom";
  else {
    $$(".is-layout-selected").forEach((item) => item.classList.remove("is-layout-selected"));
    $("#editorSelection").textContent = "Выбери блок и перетащи на новое место";
    resetIdleTimer(true);
  }
  for (const handle of document.querySelectorAll(".layout-drag-handle")) handle.tabIndex = enabled ? 0 : -1;
  renderWidgetLayout();
  saveSettings();
}

function setupWidgetEditor() {
  const canvas = $(".canvas");
  canvas.style.setProperty("--editor-grid-columns", String(24 / LAYOUT_GRID_STEP));
  canvas.style.setProperty("--editor-grid-rows", String(12 / LAYOUT_GRID_STEP));
  $$('[data-layout-item]').forEach((item) => {
    const label = LAYOUT_LABELS[item.dataset.layoutItem];
    const drag = el(item.dataset.layoutItem === "tools" ? "button" : "span", "layout-drag-handle");
    if (item.dataset.layoutItem === "tools") drag.type = "button";
    drag.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h.01M16 5h.01M8 12h.01M16 12h.01M8 19h.01M16 19h.01"/></svg>';
    drag.append(el("span", "", label));
    const resize = el("span", "layout-resize-handle");
    resize.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 17 10-10M7 11v6h6M11 7h6v6"/></svg>';
    drag.title = "Переместить: " + label;
    resize.title = "Изменить размер: " + label;
    drag.setAttribute("aria-label", "Переместить " + label + ". Стрелки — движение, Shift и стрелки — размер");
    drag.setAttribute("role", "button");
    drag.tabIndex = -1;
    resize.setAttribute("aria-label", "Изменить размер блока");
    item.append(drag, resize);
    const start = (event, resizeMode) => {
      if (!document.body.classList.contains("layout-editing") || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const key = item.dataset.layoutItem;
      const rect = item.getBoundingClientRect();
      const initial = { ...settings.widgetLayout[key] };
      rememberLayout();
      const pointerX = event.clientX;
      const pointerY = event.clientY;
      const canvas = $(".canvas");
      const canvasStyle = getComputedStyle(canvas);
      const contentWidth = canvas.clientWidth - parseFloat(canvasStyle.paddingLeft) - parseFloat(canvasStyle.paddingRight);
      const contentHeight = canvas.clientHeight - parseFloat(canvasStyle.paddingTop) - parseFloat(canvasStyle.paddingBottom);
      const col = contentWidth / 24;
      const row = contentHeight / 12;
      $$(".is-layout-selected").forEach((other) => other.classList.remove("is-layout-selected"));
      item.classList.add("is-layout-active", "is-layout-selected");
      document.body.classList.add("layout-dragging");
      const describe = () => { $("#editorSelection").textContent = layoutDescription(key); };
      describe();
      const move = (pointer) => {
        const dx = Math.round((pointer.clientX - pointerX) / (col * LAYOUT_GRID_STEP)) * LAYOUT_GRID_STEP;
        const dy = Math.round((pointer.clientY - pointerY) / (row * LAYOUT_GRID_STEP)) * LAYOUT_GRID_STEP;
        const layout = settings.widgetLayout[key];
        const before = `${layout.x}:${layout.y}:${layout.w}:${layout.h}`;
        if (resizeMode) {
          layout.w = Math.max(1, Math.min(25 - initial.x, initial.w + dx));
          if (key !== "bookmarks" && key !== "tools") {
            layout.h = dy ? Math.max(LAYOUT_GRID_STEP, Math.min(13 - initial.y, (initial.h || rect.height / row) + dy)) : initial.h;
          }
        } else {
          layout.x = Math.max(1, Math.min(25 - initial.w, initial.x + dx));
          layout.y = Math.max(1, Math.min(13 - (initial.h || 1), initial.y + dy));
        }
        if (`${layout.x}:${layout.y}:${layout.w}:${layout.h}` !== before) { scheduleWidgetLayout(); describe(); }
      };
      const finish = () => {
        item.classList.remove("is-layout-active");
        document.body.classList.remove("layout-dragging");
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", finish);
        document.removeEventListener("pointercancel", finish);
        saveSettings();
      };
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", finish, { once: true });
      document.addEventListener("pointercancel", finish, { once: true });
    };
    drag.addEventListener("focus", () => {
      for (const other of document.querySelectorAll(".is-layout-selected")) other.classList.remove("is-layout-selected");
      item.classList.add("is-layout-selected"); updateLayoutGuides();
    });
    item.addEventListener("click", (event) => {
      if (!document.body.classList.contains("layout-editing")) return;
      event.preventDefault(); drag.focus();
    });
    drag.addEventListener("pointerdown", (event) => start(event, false));
    resize.addEventListener("pointerdown", (event) => start(event, true));
  });
}

// Что последний раз реально записано в стиль обоев — чтобы renderAppearance
// на каждый тик слайдера не перезаписывала backgroundImage всего экрана.
let appliedWallpaperImage = "";
let appliedWallpaperPosition = "";

async function optimizeWallpaper(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const ratio = Math.min(1, 2560 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const optimized = canvas.toDataURL("image/webp", .88);
  return optimized.length < source.length || ratio < 1 ? optimized : source;
}

function applyWallpaperImage(wallpaper, value) {
  if (appliedWallpaperImage === value) return;
  appliedWallpaperImage = value;
  wallpaper.style.backgroundImage = value;
  globalThis.YunagiAtmosphere?.sampleImage(wallpaperObjectUrl || "Image.webp");
}

function updateWallpaperImage() {
  const wallpaper = $(".wallpaper");
  const position = settings.position || "center";
  if (appliedWallpaperPosition !== position) {
    appliedWallpaperPosition = position;
    wallpaper.style.backgroundPosition = position;
  }
  const source = settings.customWallpaper;
  if (!source) {
    wallpaperLoadGeneration++;
    wallpaperLoadingSource = "";
    wallpaperLoadingPromise = null;
    if (wallpaperObjectUrl) URL.revokeObjectURL(wallpaperObjectUrl);
    wallpaperObjectUrl = "";
    wallpaperObjectSource = "";
  applyWallpaperImage(wallpaper, "url(\"Image.webp\")");
    return;
  }
  if (wallpaperObjectSource === source) {
    applyWallpaperImage(wallpaper, `url("${wallpaperObjectUrl}")`);
    return;
  }
  if (wallpaperLoadingSource === source && wallpaperLoadingPromise) return;
  const generation = ++wallpaperLoadGeneration;
  wallpaperLoadingSource = source;
  const loadPromise = (async () => {
    const response = await fetch(source);
    if (!response.ok) throw new Error("Не удалось открыть обои");
    const objectUrl = URL.createObjectURL(await response.blob());
    if (generation !== wallpaperLoadGeneration || settings.customWallpaper !== source) {
      URL.revokeObjectURL(objectUrl);
      return;
    }
    if (wallpaperObjectUrl) URL.revokeObjectURL(wallpaperObjectUrl);
    wallpaperObjectUrl = objectUrl;
    wallpaperObjectSource = source;
    applyWallpaperImage(wallpaper, `url("${objectUrl}")`);
  })();
  wallpaperLoadingPromise = loadPromise.catch((error) => showToast(error.message || "Не удалось открыть обои")).finally(() => {
    if (generation === wallpaperLoadGeneration) { wallpaperLoadingSource = ""; wallpaperLoadingPromise = null; }
  });
}

// Keep the full transparent canvas: cropping transparent borders would move the
// cutout away from the matching wallpaper when the viewport changes.
async function prepareForeground(file) {
  if (!file || file.size > 8 * 1024 * 1024) throw new Error("Выбери PNG до 8 МБ");
  if (file.type && file.type !== "image/png") throw new Error("Для переднего плана нужен прозрачный PNG");
  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (![137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => signature[index] === byte)) {
    throw new Error("Для переднего плана нужен прозрачный PNG");
  }
  const source = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Не удалось прочитать PNG"));
    reader.readAsDataURL(new Blob([file], { type: "image/png" }));
  });
  const image = new Image();
  image.src = source;
  try { await image.decode(); } catch { throw new Error("Не удалось открыть PNG"); }
  const width = image.naturalWidth, height = image.naturalHeight;
  if (!width || !height || width > 8192 || height > 8192 || width * height > 24_000_000) {
    throw new Error("Уменьши PNG: до 8192 пикселей по стороне и 24 Мп");
  }
  // Read alpha in bounded strips instead of allocating another full-size image.
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = Math.min(256, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  let transparent = false, visible = false;
  for (let top = 0; top < height && !(transparent && visible); top += canvas.height) {
    const rows = Math.min(canvas.height, height - top);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, top, width, rows, 0, 0, width, rows);
    const pixels = context.getImageData(0, 0, width, rows).data;
    for (let index = 3; index < pixels.length && !(transparent && visible); index += 4) {
      transparent ||= pixels[index] < 255;
      visible ||= pixels[index] > 0;
    }
  }
  canvas.width = canvas.height = 0;
  if (!visible) throw new Error("PNG полностью прозрачный — добавь видимый передний план");
  if (!transparent) throw new Error("В PNG нет прозрачности. Удали фон у переднего плана.");
  return source;
}

function renderForeground() {
  const layer = $("#wallpaperForeground");
  if (!layer) return;
  const shadeLayer = $(".wallpaper-foreground-shade", layer);
  const source = settings.foregroundEnabled && /^data:image\/png;base64,/i.test(settings.customForeground || "")
    ? settings.customForeground : "";
  layer.style.backgroundPosition = settings.position || "center";
  if (shadeLayer) {
    shadeLayer.style.webkitMaskPosition = settings.position || "center";
    shadeLayer.style.maskPosition = settings.position || "center";
  }
  for (const item of $$("[data-layout-item]")) {
    item.dataset.depthBehind = String(Boolean(settings.foregroundBehindWidgets?.includes(item.dataset.layoutItem)));
  }
  const show = (active) => {
    layer.hidden = !active;
    document.body.classList.toggle("foreground-active", active);
    scheduleWidgetLayout();
  };
  if (!source) {
    foregroundLoadGeneration++;
    foregroundLoadingSource = "";
    foregroundLoadingPromise = null;
    layer.style.backgroundImage = "";
    if (shadeLayer) { shadeLayer.style.webkitMaskImage = ""; shadeLayer.style.maskImage = ""; }
    if (foregroundObjectUrl) URL.revokeObjectURL(foregroundObjectUrl);
    foregroundObjectUrl = foregroundObjectSource = "";
    show(false);
    return;
  }
  if (foregroundObjectSource === source) { show(true); return; }
  if (foregroundLoadingSource === source && foregroundLoadingPromise) return;
  // Hide the old profile's cutout while a replacement is decoding.
  show(false);
  const generation = ++foregroundLoadGeneration;
  foregroundLoadingSource = source;
  foregroundLoadingPromise = (async () => {
    let objectUrl = "";
    try {
      const response = await fetch(source);
      if (!response.ok) throw new Error("Не удалось открыть передний план");
      objectUrl = URL.createObjectURL(await response.blob());
      const image = new Image(); image.src = objectUrl;
      await image.decode();
      if (generation !== foregroundLoadGeneration || !settings.foregroundEnabled || settings.customForeground !== source) return;
      if (foregroundObjectUrl) URL.revokeObjectURL(foregroundObjectUrl);
      foregroundObjectUrl = objectUrl;
      foregroundObjectSource = source;
      objectUrl = "";
      layer.style.backgroundImage = `url("${foregroundObjectUrl}")`;
      if (shadeLayer) {
        shadeLayer.style.webkitMaskImage = `url("${foregroundObjectUrl}")`;
        shadeLayer.style.maskImage = `url("${foregroundObjectUrl}")`;
      }
      show(true);
    } catch {
      if (generation === foregroundLoadGeneration) showToast("Не удалось открыть передний план. Выбери PNG ещё раз.");
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (generation === foregroundLoadGeneration) { foregroundLoadingSource = ""; foregroundLoadingPromise = null; }
    }
  })();
}

function wallpaperDaylight(now) {
  const hours = now.getHours() + now.getMinutes() / 60;
  return 0.98 + 0.10 * Math.cos((hours - 10) * Math.PI / 12);
}

function updateTheme() {
  const now = new Date();
  const daylight = settings.daylightWallpaper ? wallpaperDaylight(now).toFixed(4) : "1";
  const style = document.documentElement.style;
  if (style.getPropertyValue("--wallpaper-daylight") !== daylight) {
    style.setProperty("--wallpaper-daylight", daylight);
  }
  let theme = Object.hasOwn(ACCENT_PALETTES, settings.accent) ? settings.accent : "snow";
  if (settings.themeMode === "time") {
    const hour = now.getHours();
    theme = hour < 6 || hour >= 21 ? "lavender" : hour < 10 ? "rose" : hour < 17 ? "ice" : "moss";
  } else if (settings.themeMode === "season") {
    const month = now.getMonth();
    theme = month === 11 || month <= 1 ? "ice" : month <= 4 ? "moss" : month <= 7 ? "snow" : "rose";
  }
  const palette = ACCENT_PALETTES[theme];
  document.documentElement.dataset.theme = settings.themeMode === "manual" ? theme : settings.themeMode;
  document.documentElement.style.setProperty("--accent", globalThis.YunagiAtmosphere?.palette(palette.color) || palette.color);
  document.documentElement.style.setProperty("--glass-edge", palette.edge);
}

let wallpaperVideoScheduled = false;
let firstPaintDone = false;

// Тяжёлое видеофои не грузим в первый кадр — иначе вкладка подлагивает при открытии.
function scheduleWallpaperVideo() {
  if (firstPaintDone) { updateWallpaperVideo(); return; }
  if (wallpaperVideoScheduled) return;
  wallpaperVideoScheduled = true;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    wallpaperVideoScheduled = false;
    firstPaintDone = true;
    updateWallpaperVideo();
  }));
}

async function updateWallpaperVideo() {
  const video = $("#wallpaperVideo");
  if (!video) return;
  const shouldPlay = Boolean(settings.videoEnabled && settings.customVideo);
  if (!shouldPlay) {
    videoLoadGeneration++;
    videoLoadingSource = "";
    videoLoadingPromise = null;
    video.pause();
    if (video.getAttribute("src")) { video.removeAttribute("src"); video.load(); }
    if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
    videoObjectUrl = "";
    videoObjectSource = "";
    video.classList.remove("is-active");
    return;
  }
  const source = settings.customVideo;
  if (document.hidden) return;
  const current = generation => generation === videoLoadGeneration && !document.hidden &&
    settings.videoEnabled && settings.customVideo === source;
  async function play(generation) {
    try { await video.play(); }
    catch (error) {
      if (!current(generation) || error?.name === "AbortError") return;
      video.classList.remove("is-active");
      showToast("Не удалось запустить видеообои");
    }
  }
  if (videoObjectSource === source) {
    video.classList.add("is-active");
    if (video.paused) await play(videoLoadGeneration);
    return;
  }
  if (videoLoadingSource === source && videoLoadingPromise) {
    try { await videoLoadingPromise; } catch { /* the first loader reports the error */ }
    return;
  }
  const generation = ++videoLoadGeneration;
  videoLoadingSource = source;
  if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
  videoObjectUrl = "";
  videoObjectSource = "";
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.classList.remove("is-active");
  videoLoadingPromise = (async () => {
    const response = await fetch(source);
    if (!response.ok) throw new Error("Не удалось прочитать видеообои");
    const objectUrl = URL.createObjectURL(await response.blob());
    if (!current(generation)) {
      URL.revokeObjectURL(objectUrl);
      return;
    }
    videoObjectUrl = objectUrl;
    videoObjectSource = source;
    video.src = objectUrl;
    video.load();
    video.classList.add("is-active");
    await play(generation);
  })();
  try { await videoLoadingPromise; }
  catch (error) { if (!current(generation)) return; video.classList.remove("is-active"); showToast(error.message || "Не удалось загрузить видеообои"); }
  finally {
    if (generation === videoLoadGeneration) { videoLoadingSource = ""; videoLoadingPromise = null; }
  }
}

function isWinterSeason() {
  const month = new Date().getMonth();
  return month === 11 || month <= 1;
}

function isSnowEffectActive() {
  return !settings.liteMode && Boolean(settings.snowEnabled || (settings.snowSchedule && isWinterSeason()));
}

// Фавикон сайта по домену. Адреса бывают без протокола и с путём — вытаскиваем
// только хост, остальное сервису не нужно.
function bookmarkFavicon(url) {
  try {
    const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "");
    return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` : "";
  } catch {
    return "";
  }
}

function editBookmark(index) {
  openDrawer("bookmarks", () => {
    const items = $("#drawerContent").querySelectorAll(".bookmark-edit-item");
    const field = items[index]?.querySelector("input");
    field?.focus(); field?.select();
  });
}
function addBookmark() {
  if (settings.bookmarks.length >= 24) { showToast("Можно добавить до 24 сайтов"); return; }
  settings.bookmarks.push({ id: newItemId(), name: "Новый сайт", url: "", color: "#667a82" });
  saveSettings(); renderBookmarks(); editBookmark(settings.bookmarks.length - 1);
}
function removeBookmark(index) {
  if (index < 0 || index >= settings.bookmarks.length) return;
  const removed = settings.bookmarks.splice(index, 1)[0];
  if (!removed) return;
  renderBookmarks(); saveSettings();
  if (document.body.classList.contains("drawer-open")) renderDrawer();
  const toast = $("#toast");
  toast.inert = false;
  clearTimeout(toastTimer); toast.replaceChildren(el("span", "", "Сайт удалён"));
  const undo = el("button", "toast-undo", "Вернуть"); undo.type = "button";
  undo.addEventListener("click", () => {
    if (settings.bookmarks.length >= 24) { showToast("Нет места: уже 24 сайта"); return; }
    settings.bookmarks.splice(Math.min(index, settings.bookmarks.length), 0, removed);
    renderBookmarks(); saveSettings();
    if (document.body.classList.contains("drawer-open")) renderDrawer();
    showToast("Сайт восстановлен");
  }, { once: true });
  toast.append(undo); toast.classList.add("visible");
  toastTimer = setTimeout(hideToast, 8000);
}
function closeBookmarkMenu() { $("#bookmarkMenu")?.remove(); }
function openBookmarkMenu(event, index) {
  event.preventDefault(); closeBookmarkMenu();
  const bookmarkId = settings.bookmarks[index]?.id;
  const targetIndex = () => settings.bookmarks.findIndex(bookmark => bookmark.id === bookmarkId);
  const menu = el("div", "bookmark-context-menu glass glass-panel"); menu.id = "bookmarkMenu";
  menu.setAttribute("role", "menu");
  for (const [label, action] of [["Редактировать", () => { if (targetIndex() >= 0) editBookmark(targetIndex()); }], ["Добавить сайт", addBookmark], ["Удалить", () => removeBookmark(targetIndex())]]) {
    const button = el("button", "", label); button.type = "button"; button.setAttribute("role", "menuitem");
    button.addEventListener("click", () => { closeBookmarkMenu(); action(); }); menu.append(button);
  }
  document.body.append(menu);
  const target = event.target.getBoundingClientRect();
  const x = event.clientX || target.left, y = event.clientY || target.bottom;
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - menu.offsetWidth - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - menu.offsetHeight - 8)) + "px";
  menu.querySelector("button").focus();
  menu.addEventListener("keydown", e => {
    const buttons = Array.from(menu.querySelectorAll("button"));
    const index = buttons.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); buttons[(index + (e.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length].focus(); }
    if (e.key === "Escape") { e.stopPropagation(); closeBookmarkMenu(); event.target.focus(); }
  });
}

function renderBookmarks() {
  const grid = $("#bookmarkGrid");
  const heading = $(".bookmarks-card .card-heading");
  if (heading && !heading.querySelector("button")) {
    const add = el("button", "bookmark-add-shortcut", "+"); add.type = "button"; add.title = "Добавить сайт"; add.setAttribute("aria-label", "Добавить сайт");
    add.addEventListener("click", event => { event.stopPropagation(); if (!document.body.classList.contains("layout-editing")) addBookmark(); }); heading.append(add);
  }
  grid.replaceChildren();
  const bookmarks = Array.isArray(settings.bookmarks) ? settings.bookmarks : [];
  if (!bookmarks.length) {
    const empty = document.createElement("p");
    empty.className = "empty-bookmarks";
    empty.textContent = "Здесь будут твои сайты";
    const add = el("button", "drawer-button bookmark-empty-add", "Добавить сайт"); add.type = "button"; add.addEventListener("click", addBookmark); grid.append(add);
    grid.append(empty);
    scheduleWidgetLayout();
    return;
  }
  bookmarks.slice(0, 24).forEach((bookmark, index) => {
    const button = document.createElement(bookmark.url ? "a" : "button");
    if (bookmark.url) {
      try {
        const url = new URL(/^https?:\/\//i.test(bookmark.url) ? bookmark.url : "https://" + bookmark.url);
        if (["https:", "http:"].includes(url.protocol)) button.href = url.href;
      } catch { /* An invalid bookmark opens its settings. */ }
    } else button.type = "button";
    button.className = "bookmark-item";
    button.draggable = true;
    button.dataset.bookmarkIndex = String(index);
    button.setAttribute("aria-label", `${bookmark.name}: ${bookmark.url}`);
    const icon = document.createElement("span");
    icon.className = "bookmark-icon";
    icon.style.setProperty("--bookmark-color", bookmark.color || "#667a82");
    if (typeof bookmark.icon === "string" && bookmark.icon.startsWith("data:image/")) {
      const image = document.createElement("img");
      image.src = bookmark.icon;
      image.alt = "";
      image.className = "bookmark-custom-image";
      icon.append(image);
    } else {
      const fallback = bookmark.icon || (bookmark.name || "?").trim().charAt(0).toUpperCase();
      // Свой символ или эмодзи пользователя всегда важнее фавикона.
      const faviconUrl = bookmark.icon ? "" : settings.faviconEnabled === false ? "" : bookmarkFavicon(bookmark.url);
      if (faviconUrl) {
        // Фавикон подтягиваем с сервиса Google по домену. Если картинка не
        // загрузилась (сайт без фавикона, нет сети) — возвращаем букву.
        const image = document.createElement("img");
        image.src = faviconUrl;
        image.alt = "";
        image.loading = "lazy";
        image.className = "bookmark-favicon";
        image.addEventListener("error", () => {
          icon.replaceChildren();
          icon.textContent = fallback;
        }, { once: true });
        icon.append(image);
      } else {
        icon.textContent = fallback;
      }
    }
    const name = document.createElement("span");
    name.className = "bookmark-name";
    name.textContent = bookmark.name || "Сайт";
    button.append(icon, name);
    button.addEventListener("contextmenu", event => { if (!document.body.classList.contains("layout-editing")) openBookmarkMenu(event, index); });
    grid.append(button);
  });
  // Блок подстраивается под количество закладок — пересчитываем размер после отрисовки.
  scheduleWidgetLayout();
}

// Drag-and-drop перестановки слушаются один раз на гриде: renderBookmarks()
// перестраивает карточки, и вешать 6 обработчиков на каждую из 24 — лишняя
// работа на каждую перерисовку.
function setupBookmarkDragAndDrop() {
  const grid = $("#bookmarkGrid");
  const itemFrom = (target) => target instanceof Element ? target.closest(".bookmark-item") : null;
  grid.addEventListener("dragstart", (event) => {
    const item = itemFrom(event.target);
    if (!item) return;
    draggedBookmarkIndex = Number(item.dataset.bookmarkIndex);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(draggedBookmarkIndex));
    item.classList.add("is-dragging");
  });
  grid.addEventListener("dragover", (event) => {
    const item = itemFrom(event.target);
    if (!item) return;
    event.preventDefault();
    if (draggedBookmarkIndex !== Number(item.dataset.bookmarkIndex)) item.classList.add("is-drop-target");
  });
  grid.addEventListener("dragleave", (event) => {
    const item = itemFrom(event.target);
    // relatedTarget пуст при уходе за окно — в этом случае тоже гасим подсветку.
    if (item && !item.contains(event.relatedTarget)) item.classList.remove("is-drop-target");
  });
  grid.addEventListener("drop", async (event) => {
    const item = itemFrom(event.target);
    if (!item) return;
    event.preventDefault();
    const from = Number(event.dataTransfer.getData("text/plain"));
    const to = Number(item.dataset.bookmarkIndex);
    if (Number.isInteger(from) && from !== to && settings.bookmarks[from]) {
      const [moved] = settings.bookmarks.splice(from, 1);
      settings.bookmarks.splice(to, 0, moved);
      await saveSettings();
      renderBookmarks();
    }
  });
  grid.addEventListener("dragend", () => {
    draggedBookmarkIndex = null;
    $$(".bookmark-item").forEach((item) => item.classList.remove("is-dragging", "is-drop-target"));
  });
}

let clockDateFormatter;
let clockTimeFormatter;
let clockTickTimer = 0;

// Часы показывают только часы и минуты, поэтому пересчитываем их ровно на границе минуты,
// а не каждую секунду.
function scheduleClockTick() {
  clearTimeout(clockTickTimer);
  if (document.hidden) return;
  const now = new Date();
  const delay = 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 25;
  clockTickTimer = setTimeout(() => { updateClock(); scheduleClockTick(); }, delay);
}

function setText(selector, value) {
  const node = $(selector);
  if (node && node.textContent !== value) node.textContent = value;
}
function updateClock() {
  const now = new Date();
  const is12 = settings.timeFormat !== "24";
  if (!clockDateFormatter) clockDateFormatter = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "2-digit", month: "short", year: "numeric" });
  if (!clockTimeFormatter || clockTimeFormatter.__is12 !== is12) {
    clockTimeFormatter = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", hour12: is12 });
    clockTimeFormatter.__is12 = is12;
  }
  const dateParts = clockDateFormatter.formatToParts(now);
  const part = (type) => dateParts.find((item) => item.type === type)?.value || "";
  setText("#weekday", part("weekday").replace(/\.$/, "").toLocaleUpperCase("ru-RU"));
  setText("#day", part("day"));
  setText("#month", part("month").replace(/\.$/, "").toLocaleUpperCase("ru-RU"));
  setText("#year", part("year"));
  const time = clockTimeFormatter.format(now);
  setText("#digitalTime", time);
  setText("#idleTime", time);
}

const WEATHER_CACHE_KEY = "yunagi-weather-cache-v1";
const WEATHER_TTL = 10 * 60 * 1000;

function readWeatherCache() {
  try { return JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || "null"); }
  catch { return null; }
}

function upcomingWeatherLine(timeseries, currentTemp, now = Date.now()) {
  const precipitation = symbol => {
    if (!symbol) return null;
    if (symbol.includes("sleet")) return "Мокрый снег";
    if (symbol.includes("snow")) return "Снег";
    if (symbol.includes("rain")) return "Дождь";
    return "";
  };
  const symbol = entry => entry?.data?.next_1_hours?.summary?.symbol_code;
  const currentPrecipitation = precipitation(symbol(timeseries[0]));
  const upcoming = timeseries.slice(1).map(entry => ({
    hours: (Date.parse(entry.time) - now) / 3600000,
    precipitation: precipitation(symbol(entry)),
    temp: entry.data?.instant?.details?.air_temperature
  })).filter(entry => entry.hours > 0 && entry.hours <= 6);
  const after = hours => {
    if (hours < .75) return `через ${Math.max(5, Math.round(hours * 12) * 5)} мин`;
    const rounded = Math.round(hours);
    return rounded === 1 ? "через час" : `через ${rounded} ч`;
  };
  const start = currentPrecipitation !== null && upcoming.find(entry =>
    entry.precipitation && entry.precipitation !== currentPrecipitation
  );
  if (start) return `${start.precipitation} ${after(start.hours)}`;

  const temperature = upcoming.findLast(entry =>
    entry.hours >= 2 && Number.isFinite(entry.temp) && Math.abs(entry.temp - currentTemp) >= 3
  );
  if (!temperature) return "";
  const when = after(temperature.hours);
  return `${when[0].toUpperCase()}${when.slice(1)} · ${displayTemperature(temperature.temp)}`;
}

function paintWeather(data, stale = false) {
  const current = data.timeseries[0]?.data;
  const temp = current?.instant?.details?.air_temperature;
  if (typeof temp !== "number") throw new Error("В ответе сервиса нет температуры");
  const symbol = current.next_1_hours?.summary?.symbol_code || current.next_6_hours?.summary?.symbol_code || current.next_12_hours?.summary?.symbol_code;
  const [icon, description] = weatherPresentation(symbol);
  globalThis.YunagiAtmosphere?.weather(stale ? "" : symbol);
  const upcoming = stale ? "" : upcomingWeatherLine(data.timeseries, temp);
  $("#weatherIcon").innerHTML = weatherSvg(icon);
  $("#weatherTemp").textContent = displayTemperature(temp);
  $("#weatherCity").textContent = data.place.name;
  $("#weatherDescription").textContent = upcoming || description;
  const age = new Date(data.at).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const status = (stale ? "Последний прогноз: " : "Обновлено: ") + age;
  $(".weather-card").title = status;
  $(".weather-card").setAttribute("aria-label", description + ", " + displayTemperature(temp) + ", " + data.place.name + (upcoming ? ". " + upcoming : "") + (stale ? ". " + status : ""));
  updateIdleWeather(icon, displayTemperature(temp) + " · " + data.place.name, status);
  storeWeatherDetails({ place: data.place.name, tempCelsius: temp, current, timeseries: data.timeseries });
  Object.assign(weatherDetails, { icon, description, status });
  if (weatherPanelOpen) renderWeatherPanel();
}

let weatherLoading = false;

async function updateWeather(force = false) {
  force = force === true;
  const request = ++weatherRequest;
  const city = (settings.city || "Tokyo").trim();
  const cache = readWeatherCache();
  const matching = cache?.city === city && Array.isArray(cache.timeseries) && cache.timeseries.length && cache.place && (!settings.cityLocation || (cache.place.latitude === settings.cityLocation.latitude && cache.place.longitude === settings.cityLocation.longitude));
  let cached = false;
  if (matching) {
    try { paintWeather(cache, Date.now() - cache.at >= WEATHER_TTL); cached = true; } catch { /* Refetch invalid cache. */ }
    if (cached && !force && Date.now() - cache.at < WEATHER_TTL) {
      weatherLoading = false; if (weatherPanelOpen) renderWeatherPanel(); return;
    }
  }
  weatherLoading = true;
  if (weatherPanelOpen) renderWeatherPanel();
  if (!cached) {
    globalThis.YunagiAtmosphere?.weather("");
    weatherDetails = null;
    $("#weatherDescription").textContent = "Обновляем прогноз";
    $("#weatherCity").textContent = city;
    $("#weatherTemp").textContent = "—°";
    $("#weatherIcon").innerHTML = weatherSvg("☁");
    updateIdleWeather("☁", "Загружаем погоду…", city);
    if (weatherPanelOpen) renderWeatherPanel();
  }
  try {
    let place = settings.cityLocation || (matching ? cache.place : null);
    if (!place) {
      const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
      url.search = new URLSearchParams({ name: city, count: "1", language: "ru", format: "json" });
      place = (await fetchWeatherJson(url)).results?.[0];
      if (!place) throw new Error("Город не найден");
    }
    const url = new URL("https://api.met.no/weatherapi/locationforecast/2.0/compact");
    url.search = new URLSearchParams({ lat: place.latitude, lon: place.longitude });
    const forecast = await fetchWeatherJson(url);
    if (request !== weatherRequest || city !== settings.city.trim()) return;
    const data = { city, place, at: Date.now(), timeseries: (forecast.properties?.timeseries || []).slice(0, 8) };
    paintWeather(data);
    try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(data)); } catch { /* Cache is optional. */ }
  } catch (error) {
    if (request !== weatherRequest) return;
    if (cached) paintWeather(cache, true);
    else {
      $("#weatherDescription").textContent = "Нет подключения";
      $(".weather-card").title = "Погода недоступна. Проверь город и подключение.";
      updateIdleWeather("☁", "Погода недоступна · " + city, "Погода недоступна");
    }
    console.info("yunagi weather:", error.message);
  } finally {
    if (request === weatherRequest) { weatherLoading = false; if (weatherPanelOpen) renderWeatherPanel(); }
  }
}

let weatherDetails = null;
let weatherPanelOpen = false;

// Ощущаемая температура (Steadman): учитывает ветер и влажность — то, что человек
// реально чувствует на улице, а не сухое число из сервиса.
function apparentTemperature(tempCelsius, humidity, windSpeed) {
  if (typeof tempCelsius !== "number") return null;
  const humidityPct = typeof humidity === "number" ? humidity : 60;
  const windMs = typeof windSpeed === "number" ? windSpeed : 0;
  const vapor = (humidityPct / 100) * 6.105 * Math.exp((17.27 * tempCelsius) / (237.7 + tempCelsius));
  return tempCelsius + 0.33 * vapor - 0.7 * windMs - 4;
}

function displayTemperature(celsius) {
  if (typeof celsius !== "number") return "—";
  const value = settings.units === "fahrenheit" ? celsius * 9 / 5 + 32 : celsius;
  return `${Math.round(value)}°`;
}

// met.no отдаёт почасовой ряд: берём ближайшие шесть часов, плюс ветер, влажность
// и ощущаемую температуру из текущего среза. Всё, что сервис реально позволяет.
function storeWeatherDetails({ place, tempCelsius, current, timeseries }) {
  const details = current?.instant?.details || {};
  const hours = timeseries.slice(1, 7).map((entry) => {
    const hourData = entry?.data || {};
    const hourDetails = hourData.instant?.details || {};
    const symbol = hourData.next_1_hours?.summary?.symbol_code || hourData.next_6_hours?.summary?.symbol_code;
    const [hourIcon, hourDescription] = weatherPresentation(symbol);
    const time = new Date(entry.time);
    return {
      label: `${String(time.getHours()).padStart(2, "0")}:00`,
      icon: hourIcon,
      description: hourDescription,
      temp: displayTemperature(hourDetails.air_temperature)
    };
  }).filter((hour) => hour.temp !== "—");
  weatherDetails = {
    place,
    temp: displayTemperature(tempCelsius),
    feelsLike: displayTemperature(apparentTemperature(tempCelsius, details.relative_humidity, details.wind_speed)),
    wind: typeof details.wind_speed === "number" ? `${Math.round(details.wind_speed * 3.6)} км/ч` : "—",
    humidity: typeof details.relative_humidity === "number" ? `${Math.round(details.relative_humidity)}%` : "—",
    hours
  };
}

function renderWeatherPanel() {
  const panel = $("#weatherPanel");
  const focusedId = panel.contains(document.activeElement) ? document.activeElement.id : "";
  panel.replaceChildren();
  const head = el("div", "weather-dialog-header");
  const title = el("h2", "weather-dialog-title", "Погода"); title.id = "weatherDialogTitle";
  const actions = el("div", "weather-dialog-actions");
  for (const [id, label, path, action] of [
    ["refreshWeather", "Обновить прогноз", '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>', () => updateWeather(true)],
    ["weatherSettings", "Настройки погоды", '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>', () => { toggleWeatherPanel(false); openDrawer("weather"); }],
    ["closeWeather", "Закрыть прогноз", '<path d="m6 6 12 12M18 6 6 18"/>', () => toggleWeatherPanel(false)]
  ]) {
    const button = el("button", "weather-dialog-button");
    button.id = id; button.type = "button";
    if (id === "refreshWeather") { button.disabled = weatherLoading; button.classList.toggle("is-refreshing", weatherLoading); } button.title = label; button.setAttribute("aria-label", label);
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + path + '</svg>';
    button.addEventListener("click", action); actions.append(button);
  }
  head.append(title, actions); panel.append(head);
  if (!weatherDetails) panel.append(el("p", "weather-panel-empty", weatherLoading ? "Загружаем прогноз…" : "Прогноз пока недоступен. Попробуй обновить или проверь город в настройках."));
  else {
    const hero = el("div", "weather-dialog-hero");
    const copy = el("div", "weather-dialog-copy");
    copy.append(el("span", "weather-panel-place", weatherDetails.place), el("span", "weather-dialog-temp", weatherDetails.temp), el("span", "weather-dialog-description", weatherDetails.description || ""));
    const icon = el("span", "weather-dialog-icon"); icon.innerHTML = weatherSvg(weatherDetails.icon);
    hero.append(copy, icon); panel.append(hero);
    if (weatherDetails.hours.length) {
      panel.append(el("h3", "weather-section-title", "В ближайшие часы"));
      const hours = el("div", "weather-panel-hours");
      weatherDetails.hours.forEach((hour) => {
        const row = el("div", "weather-panel-hour");
        const icon = el("span", "weather-panel-hour-icon"); icon.innerHTML = weatherSvg(hour.icon);
        row.append(el("span", "weather-panel-hour-time", hour.label), icon, el("span", "weather-panel-hour-temp", hour.temp));
        row.title = hour.description; hours.append(row);
      });
      panel.append(hours);
    }
    const stats = el("div", "weather-panel-stats");
    for (const [label, value] of [["Ощущается", weatherDetails.feelsLike], ["Ветер", weatherDetails.wind], ["Влажность", weatherDetails.humidity]]) {
      const stat = el("div", "weather-panel-stat");
      stat.append(el("span", "weather-panel-stat-label", label), el("span", "weather-panel-stat-value", value)); stats.append(stat);
    }
    panel.append(stats, el("p", "weather-dialog-status", weatherLoading ? "Обновляем прогноз…" : weatherDetails.status || ""));
  }
  if (focusedId) panel.querySelector('#' + focusedId)?.focus();
}

// The native modal stays centered and manages keyboard focus and its backdrop.
function positionWeatherPanel() {}

function toggleWeatherPanel(force) {
  const panel = $("#weatherPanel");
  const next = typeof force === "boolean" ? force : !weatherPanelOpen;
  if (next === weatherPanelOpen) return;
  weatherPanelOpen = next;
  if (next) {
    hideIdleClock(); clearTimeout(idleTimer);
    renderWeatherPanel();
    panel.setAttribute("aria-hidden", "false");
    panel.showModal();
    panel.classList.add("is-open");
    $("#closeWeather").focus();
  } else {
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
    panel.close();
    resetIdleTimer(true);
  }
}

function showToast(message) {
  const toast = $("#toast");
  toast.inert = false;
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 2300);
}

function hideToast() {
  const toast = $("#toast");
  if (toast.contains?.(document.activeElement)) {
    $(document.body.classList.contains("drawer-open") ? "#closeDrawer" : "#openGeneralSettings")?.focus();
  }
  toast.inert = true;
  toast.classList.remove("visible");
}

function updateIdleWeather(icon, text, description) {
  $("#idleWeatherIcon").innerHTML = weatherSvg(icon);
  $("#idleWeatherText").textContent = text;
  $("#idleWeather").title = description;
}

function hideIdleClock() {
  document.body.classList.remove("idle-mode");
  $("#idleOverlay").setAttribute("aria-hidden", "true");
}

function resetIdleTimer(force = false) {
  const now = Date.now();
  if (document.body.classList.contains("idle-mode")) { hideIdleClock(); force = true; }
  if (!force && now - lastIdleResetAt < 300) return;
  clearTimeout(idleTimer);
  idleTimer = 0;
  if (weatherPanelOpen || document.querySelector(".workspace-dialog[open]") || document.body.classList.contains("layout-editing") || !settings.idleClockDelay || document.hidden || document.body.classList.contains("focus-mode") || document.body.classList.contains("drawer-open")) return;
  lastIdleResetAt = now;
  idleTimer = setTimeout(() => {
    if (document.hidden || document.querySelector(".workspace-dialog[open]") || document.body.classList.contains("focus-mode") || document.body.classList.contains("drawer-open")) return;
    document.body.classList.add("idle-mode");
    $("#idleOverlay").setAttribute("aria-hidden", "false");
  }, Number(settings.idleClockDelay) * 1000);
}

let focusReturnElement = null;

function toggleFocusMode(force) {
  const enabled = force ?? !document.body.classList.contains("focus-mode");
  if (enabled) {
    focusReturnElement = document.activeElement;
    if (document.body.classList.contains("layout-editing")) toggleLayoutEditor(false);
    toggleWeatherPanel(false);
  }
  document.body.classList.toggle("focus-mode", enabled);
  for (const item of document.querySelectorAll("[data-layout-item], .brand-mark")) item.inert = enabled;
  if (enabled) $("#focusNote").focus({ preventScroll: true });
  else if (focusReturnElement?.isConnected) focusReturnElement.focus({ preventScroll: true });
  $("#focusPanel").setAttribute("aria-hidden", String(!enabled));
  $("#toggleFocusMode").setAttribute("aria-label", enabled ? "Выйти из режима фокуса" : "Включить режим фокуса");
  $("#toggleFocusMode").title = enabled ? "Выйти из фокуса · F" : "Режим фокуса · F";
  $("#toggleFocusMode").classList.toggle("is-active", enabled);
  resetIdleTimer(true);
}

function renderFocusTasks() {
  const list = $("#taskList");
  const activeTask = document.activeElement?.closest?.("[data-task-id]");
  const activeId = activeTask?.dataset.taskId;
  const activeIndex = activeTask ? [...list.children].indexOf(activeTask) : -1;
  const activeControl = document.activeElement?.type === "checkbox" ? "input" : "button";
  list.replaceChildren();
  const tasks = settings.focusTasks = identifyList(settings.focusTasks, "focusTasks", true);
  tasks.forEach((task) => {
    const item = el("li", `focus-task${task.done ? " is-done" : ""}`);
    item.dataset.taskId = task.id;
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(task.done);
    checkbox.setAttribute("aria-label", `Отметить задачу «${task.text}» выполненной`);
    checkbox.addEventListener("change", async () => {
      const current = settings.focusTasks.find(candidate => candidate.id === task.id);
      if (!current) { renderFocusTasks(); return; }
      current.done = checkbox.checked;
      renderFocusTasks();
      await saveSettings();
    });
    const text = el("span", "focus-task-text", task.text);
    const remove = el("button", "focus-task-remove", "×");
    remove.type = "button";
    remove.setAttribute("aria-label", `Удалить задачу «${task.text}»`);
    remove.addEventListener("click", async () => {
      settings.focusTasks = settings.focusTasks.filter(candidate => candidate.id !== task.id);
      renderFocusTasks();
      await saveSettings();
    });
    item.append(checkbox, text, remove);
    list.append(item);
  });
  const completed = tasks.filter((task) => task.done).length;
  $("#taskCount").textContent = tasks.length ? `${completed}/${tasks.length}` : "0";
  if (activeId) {
    const replacement = [...list.children].find(item => item.dataset.taskId === activeId)
      || list.children[Math.min(activeIndex, list.children.length - 1)];
    (replacement?.querySelector(activeControl) || $("#taskInput"))?.focus({ preventScroll: true });
  }
}

function addFocusTask(event) {
  event.preventDefault();
  const input = $("#taskInput");
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  if (settings.focusTasks.length >= 12) { showToast("В фокусе удобно держать до 12 задач"); return; }
  settings.focusTasks.push({ id: newItemId(), text, done: false });
  input.value = "";
  renderFocusTasks();
  saveSettings();
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function drawerHeading(title, description) {
  const heading = el("h1", "drawer-title", title);
  heading.id = "drawerTitle";
  const paragraph = el("p", "drawer-description", description);
  return [heading, paragraph];
}

function makeSection(label) {
  const section = el("section", "setting-section");
  section.append(el("h2", "section-label", label));
  return section;
}

function makeRow(label, help, control) {
  const row = el("div", "setting-row");
  const copy = el("span", "setting-label");
  copy.append(el("span", "", label));
  if (help) copy.append(el("span", "setting-help", help));
  if (["INPUT", "SELECT", "TEXTAREA"].includes(control.tagName) && !control.getAttribute("aria-label")) control.setAttribute("aria-label", label);
  const controlWrap = el("span", "setting-control");
  controlWrap.append(control);
  row.append(copy, controlWrap);
  if (control.matches("select, .setting-range")) row.classList.add("setting-row-wide");
  return row;
}

function makeRangeRow(label, help, { min, max, step = 1, value, onInput }) {
  const range = document.createElement("input");
  range.type = "range";
  range.min = min;
  range.max = max;
  range.step = step;
  range.setAttribute("aria-label", label);
  const output = el("output", "setting-value");
  output.setAttribute("aria-hidden", "true");
  const updateValue = () => {
    output.textContent = range.value + "%";
    range.setAttribute("aria-valuetext", output.textContent);
  };
  const setValue = value => { range.value = value; updateValue(); };
  setValue(value);
  range.addEventListener("input", () => { updateValue(); onInput(range.valueAsNumber); });
  const control = el("span", "setting-range");
  control.append(range, output);
  return { row: makeRow(label, help, control), range, setValue };
}

function makeSelect(options, value) {
  const select = document.createElement("select");
  for (const [key, label] of options) {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = label;
    select.append(option);
  }
  select.value = value;
  return select;
}

function makeToggle(checked, ariaLabel) {
  const label = document.createElement("label");
  label.className = "toggle-switch";
  label.setAttribute("aria-label", ariaLabel);
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = Boolean(checked);
  input.setAttribute("aria-label", ariaLabel);
  const track = el("span", "toggle-track");
  track.setAttribute("aria-hidden", "true");
  label.append(input, track);
  return { label, input };
}

let drawerReturnFocus = null;

function openDrawer(kind = drawerKind, focusTarget) {
  if (!document.body.classList.contains("drawer-open")) drawerReturnFocus = document.activeElement;
  snowDrifts?.forgetPointer();
  $(".canvas").inert = true;
  $("#settingsDrawer").inert = false;
  clearTimeout(idleTimer);
  idleTimer = 0;
  hideIdleClock();
  const switched = kind !== drawerKind;
  drawerKind = kind;
  renderDrawer(switched);
  document.body.classList.add("drawer-open");
  $("#settingsDrawer").setAttribute("aria-hidden", "false");
  if (document.body.classList.contains("drawer-open")) {
    if (focusTarget) focusTarget();
    else $("#closeDrawer").focus();
  }
}

function closeDrawer() {
  const wasOpen = document.body.classList.contains("drawer-open");
  $(".canvas").inert = false;
  $("#settingsDrawer").inert = true;
  if (wasOpen && drawerReturnFocus?.isConnected) drawerReturnFocus.focus();
  document.body.classList.remove("drawer-open");
  $("#settingsDrawer").setAttribute("aria-hidden", "true");
  resetIdleTimer(true);
}

const DRAWER_PAGES = [
  {
    kind: "general",
    label: "Вкладка",
    render: renderTabSettings,
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 3-.6 2.2-2 .9-2-.6-2 3.5 1.5 1.6v2.8L2.4 15l2 3.5 2-.6 2 .9L9 21h4l.6-2.2 2-.9 2 .6 2-3.5-1.5-1.6v-2.8L19.6 9l-2-3.5-2 .6-2-.9L13 3Z" transform="translate(1 0)"/><circle cx="12" cy="12" r="3.2"/></svg>'
  },
  { kind: "appearance", label: "Оформление", render: renderAppearanceSettings, icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-12 0v9"/></svg>' },
  { kind: "background", label: "Фон", render: renderBackgroundSettings, icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.3"/><path d="m3 16 4-4 3 3 4-5 7 7"/></svg>' },
  { kind: "snow", label: "Снег", render: renderSnowSettings, icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9m0-9-15.6 9M9 5l3 3 3-3m-6 14 3-3 3 3"/></svg>' },
  { kind: "weather", label: "Погода", render: renderWeatherSettings, icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17.5h9.3a3.7 3.7 0 0 0 .6-7.35A5.4 5.4 0 0 0 6.3 11.6 3.4 3.4 0 0 0 7 17.5Z"></path></svg>' },
  { kind: "clock", label: "Часы и дата", render: renderClockSettings, icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"></circle><path d="M12 7.4V12l3.2 1.9"></path></svg>' },
  { kind: "bookmarks", label: "Избранное", render: renderBookmarkSettings, icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4.6 2.2 4.7 5.1.65-3.75 3.55.95 5.05L12 16.1l-4.5 2.45.95-5.05L4.7 9.95l5.1-.65L12 4.6Z"></path></svg>' },
  { kind: "data", label: "Данные", render: renderDataSettings, icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16v11H4zM3 4h18v4H3zm7 8h4"/></svg>' }
];

function renderDrawer(resetScroll = false) {
  const nav = $("#drawerNav");
  if (!nav.childElementCount) {
    for (const page of DRAWER_PAGES) {
      const button = el("button", "drawer-nav-item");
      button.type = "button";
      button.dataset.section = page.kind;
      button.setAttribute("aria-controls", "drawerContent");
      const icon = el("span", "drawer-nav-icon");
      icon.innerHTML = page.icon;
      button.append(icon, el("span", "", page.label));
      button.addEventListener("click", () => {
        if (drawerKind === page.kind) return;
        drawerKind = page.kind;
        renderDrawer(true);
      });
      nav.append(button);
    }
  }
  for (const button of nav.children) {
    const active = drawerKind === button.dataset.section;
    button.classList.toggle("is-active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  const content = $("#drawerContent");
  const scroll = content.scrollTop;
  content.replaceChildren();
  DRAWER_PAGES.find(page => page.kind === drawerKind).render(content);
  content.scrollTop = resetScroll ? 0 : scroll;
}

function renderTabSettings(content) {
  content.append(...drawerHeading("Вкладка", "Управляй блоками на странице и настрой поиск."));
  const presets = makeSection("Готовые варианты");
  presets.append(el("p", "setting-help", "Готовые варианты меняют видимость и оформление виджетов. Свои сайты и обои сохраняются."));
  const presetButtons = el("div", "button-row");
  const choices = [
    ["Минимализм", { hiddenWidgets: ["weather", "bookmarks", "date"], showCaption: false, iconStyle: "mono" }],
    ["Рабочий стол", { hiddenWidgets: [], showCaption: true, iconStyle: "color" }],
    ["Только часы", { hiddenWidgets: ["weather", "bookmarks", "date", "search"], showCaption: false, iconStyle: "mono" }]
  ];
  for (const [label, patch] of choices) {
    const button = el("button", "drawer-button", label);
    button.type = "button";
    button.addEventListener("click", () => {
      Object.assign(settings, structuredClone(patch));
      refreshSettingsView();
      saveSettings();
      renderDrawer();
      showToast("Пресет «" + label + "» применён");
    });
    presetButtons.append(button);
  }
  presets.append(presetButtons);
  const widgets = makeSection("Виджеты на вкладке");
  for (const [key, label] of [["weather", "Погода"], ["bookmarks", "Избранное"], ["date", "Дата"], ["clock", "Часы"], ["search", "Поиск"], ["tools", "Профили и трекер"]]) {
    const toggle = makeToggle(!settings.hiddenWidgets?.includes(key), "Показывать: " + label);
    toggle.input.addEventListener("change", () => {
      const hidden = new Set(Array.isArray(settings.hiddenWidgets) ? settings.hiddenWidgets : []);
      if (toggle.input.checked) hidden.delete(key);
      else hidden.add(key);
      settings.hiddenWidgets = [...hidden];
      if (key === "weather" && !toggle.input.checked) toggleWeatherPanel(false);
      renderWidgetLayout();
      saveSettings();
    });
    widgets.append(makeRow(label, "", toggle.label));
  }
  const arrangement = makeSection("Расположение");
  const layoutMode = makeSelect([["free", "Блоки независимо"], ["stack", "Одна вертикальная колонка слева"], ["custom", "Мой макет по сетке"]], settings.layoutMode || "free");
  layoutMode.addEventListener("change", () => setLayoutMode(layoutMode.value));
  arrangement.append(makeRow("Макет", "Выбери расположение виджетов на вкладке.", layoutMode));
  const editLayout = el("button", "drawer-button", "Открыть конструктор");
  editLayout.type = "button";
  editLayout.addEventListener("click", () => { closeDrawer(); toggleLayoutEditor(true); });
  arrangement.append(makeRow("Ручная настройка", "Перемещай и меняй размеры блоков.", editLayout));
  if (globalThis.YunagiLayouts) {
    const history = el("button", "drawer-button", "История раскладок"); history.type = "button";
    history.addEventListener("click", () => { closeDrawer(); YunagiLayouts.openHistory(); });
    arrangement.append(makeRow("Варианты и восстановление", "Отдельные раскладки для широкого, среднего, узкого и невысокого окна. До 24 точек восстановления в профиле.", history));
  }
  const behavior = makeSection("Поиск");
  const engine = makeSelect(Object.entries(ENGINES).map(([key, item]) => [key, item.label]), settings.engine);
  engine.addEventListener("change", () => { settings.engine = engine.value; updateEngineButton(); saveSettings(); });
  behavior.append(makeRow("Поисковая система", "Используется для поиска из строки на странице.", engine));
  const captionToggle = makeToggle(settings.showCaption !== false, "Показывать подпись под строкой поиска");
  captionToggle.input.addEventListener("change", async () => {
    settings.showCaption = captionToggle.input.checked;
    renderAppearance();
    await saveSettings();
  });
  behavior.append(makeRow("Подпись под поиском", "Показывать сменную фразу под полем поиска.", captionToggle.label));
  content.append(arrangement, widgets, behavior, presets);
}

function renderAppearanceSettings(content) {
  content.append(...drawerHeading("Оформление", "Настрой поверхности виджетов и цвет интерфейса."));

  globalThis.YunagiAtmosphere?.controls(content);
  const visual = makeSection("Поверхности виджетов");
  const surfaces = el("div", "surface-options");
  surfaces.setAttribute("role", "group"); surfaces.setAttribute("aria-label", "Оформление виджетов");
  for (const [value, label, description] of [
    ["metal", "Жидкий металл", "Почти чёрная поверхность с преломлением по краям"],
    ["frosted", "Прозрачное стекло", "Лёгкое размытие и преломление обоев по краям"],
    ["clear", "Матовое стекло", "Более мягкое размытие и преломление по краям"]
  ]) {
    const button = el("button", "surface-option"); button.type = "button"; button.dataset.surfaceChoice = value;
    const sample = el("span", "surface-sample"); sample.setAttribute("aria-hidden", "true");
    const sampleClock = el("span", "surface-sample-clock glass", "09:41");
    sampleClock.setAttribute("data-glass-lens", "");
    sample.append(sampleClock);
    button.append(sample, el("strong", "", label), el("span", "surface-option-description", description));
    button.setAttribute("aria-pressed", String((settings.surfaceStyle || DEFAULTS.surfaceStyle) === value));
    button.addEventListener("click", () => {
      settings.surfaceStyle = value; applyAppearanceVars(); saveSettings();
      for (const choice of surfaces.children) choice.setAttribute("aria-pressed", String(choice === button));
    });
    surfaces.append(button);
  }
  visual.append(surfaces);
  content.append(visual);

  const theme = makeSection("Цвет интерфейса");
  const accent = makeSelect([["snow", "Базовый для пресета"], ["ice", "Ледяной"], ["lavender", "Лавандовый"], ["rose", "Розовый рассвет"], ["moss", "Мох" ]], settings.accent);
  accent.disabled = settings.themeMode !== "manual";
  accent.addEventListener("change", () => { settings.accent = accent.value; renderAppearance(); saveSettings(); });
  const themeMode = makeSelect([["manual", "Вручную"], ["wallpaper", "По обоям"], ["time", "По времени суток"], ["season", "По сезону"]], settings.themeMode);
  themeMode.addEventListener("change", () => {
    settings.themeMode = themeMode.value;
    accent.disabled = settings.themeMode !== "manual";
    updateTheme();
    saveSettings();
  });
  theme.append(
    makeRow("Смена оттенка", "", themeMode),
    makeRow("Оттенок интерфейса", "Доступно при ручном выборе оттенка.", accent)
  );
  content.append(theme);

}

async function commitMediaSettings(patch, message) {
  const sourceProfile = settings.activeProfileId;
  const previous = Object.fromEntries(Object.keys(patch).map(key => [key, settings[key]]));
  Object.assign(settings, patch);
  // Avoid decoding a replacement or tearing down the current video until
  // storage confirms the change. A rejected write leaves playback intact.
  const videoChange = Object.hasOwn(patch, "customVideo");
  if (!videoChange) renderAppearance();
  const saved = await saveSettings({ includeMedia: true });
  if (settings.activeProfileId !== sourceProfile) return saved;
  if (!saved) {
    for (const [key, value] of Object.entries(previous)) {
      if (sameValue(settings[key], patch[key])) settings[key] = value;
    }
    renderAppearance();
    renderDrawer();
    return false;
  }
  if (videoChange) renderAppearance();
  renderDrawer();
  showToast(message);
  return true;
}

function renderBackgroundSettings(content) {
  content.append(...drawerHeading("Фон", "Выбери обои и настрой кадрирование."));

  const wallpaperSection = makeSection("Изображение");
  const fileInput = document.createElement("input");
  fileInput.type = "file"; fileInput.accept = "image/jpeg,image/png,image/webp"; fileInput.hidden = true;
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { showToast("Выбери изображение до 8 МБ"); fileInput.value = ""; return; }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { showToast("Поддерживаются JPG, PNG и WebP"); fileInput.value = ""; return; }
    const sourceProfile = settings.activeProfileId;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const customWallpaper = await optimizeWallpaper(String(reader.result));
        if (settings.activeProfileId !== sourceProfile) { showToast("Профиль изменился. Выбери изображение ещё раз."); return; }
        await commitMediaSettings({ customWallpaper }, "Новые обои установлены");
      } catch { showToast("Не удалось открыть изображение"); }
    };
    reader.onerror = () => showToast("Не удалось прочитать изображение");
    reader.readAsDataURL(file);
  });
  const upload = el("button", "drawer-button", "＋  Выбрать изображение");
  upload.type = "button"; upload.addEventListener("click", () => fileInput.click());
  const reset = el("button", "drawer-button", "Вернуть исходные обои");
  reset.type = "button";
  reset.disabled = !settings.customWallpaper;
  reset.addEventListener("click", async () => {
    await commitMediaSettings({ customWallpaper: "" }, "Исходные обои восстановлены");
  });
  const wallpaperButtons = el("div", "button-row"); wallpaperButtons.append(upload, reset, fileInput);
  wallpaperSection.append(el("p", "setting-help", "Изображение хранится только в настройках расширения. Поддерживаются JPG, PNG и WebP."), wallpaperButtons);
  const preview = el("div", "wallpaper-preview");
  preview.setAttribute("role", "group");
  preview.setAttribute("aria-label", "Предпросмотр кадрирования обоев");
  preview.style.backgroundImage = settings.customWallpaper ? 'url("' + settings.customWallpaper + '")' : 'url("Image.webp")';
  preview.style.backgroundPosition = settings.position;
  const positions = [["center", "По центру"], ["center 35%", "Выше"], ["center 65%", "Ниже"], ["left center", "Слева"], ["right center", "Справа"], ["custom", "Вручную"]];
  const selectPosition = makeSelect(positions, "center");
  const verticalPosition = () => Number(/(\d+)%$/.exec(settings.position)?.[1] ?? 50);
  const setPosition = (value) => {
    settings.position = "50% " + value + "%";
    selectPosition.value = "custom";
    crop.setValue(value);
    preview.style.backgroundPosition = settings.position;
    renderAppearance();
    scheduleSaveSettings();
  };
  const crop = makeRangeRow("Вертикальное положение", "Можно перетащить изображение в предпросмотре.", {
    min: 0, max: 100, value: verticalPosition(), onInput: setPosition
  });
  selectPosition.value = positions.some(([value]) => value === settings.position) ? settings.position : "custom";
  selectPosition.addEventListener("change", () => {
    if (selectPosition.value === "custom") { setPosition(verticalPosition()); return; }
    settings.position = selectPosition.value;
    crop.setValue(verticalPosition());
    preview.style.backgroundPosition = settings.position;
    renderAppearance();
    saveSettings();
  });
  preview.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    preview.setPointerCapture(event.pointerId);
    const move = (e) => { const rect = preview.getBoundingClientRect(); setPosition(Math.round(Math.max(0, Math.min(100, (e.clientY - rect.top) / rect.height * 100)))); };
    move(event);
    preview.onpointermove = move;
    preview.onpointerup = preview.onpointercancel = () => { preview.onpointermove = null; };
  });
  wallpaperSection.append(preview, makeRow("Кадрирование", "", selectPosition), crop.row);
  for (const [key, label, min, max] of [
    ["brightness", "Яркость", 35, 120], ["shade", "Затемнение", 0, 60], ["scale", "Масштаб", 85, 130],
  ]) {
    wallpaperSection.append(makeRangeRow(label, "", {
      min, max, value: settings[key], onInput: value => {
        settings[key] = value;
        applyAppearanceVars();
        scheduleSaveSettings();
      }
    }).row);
  }
  const daylight = makeToggle(settings.daylightWallpaper, "Освещение по времени суток");
  daylight.input.addEventListener("change", () => {
    settings.daylightWallpaper = daylight.input.checked;
    updateTheme();
    saveSettings();
  });
  wallpaperSection.append(makeRow("Освещение по времени суток", "Утром фон светлее, вечером мягче.", daylight.label));
  content.append(wallpaperSection);

  const depth = makeSection("Глубина обоев");
  depth.append(el("p", "setting-help", "Загрузи прозрачный PNG с персонажем, веткой или другим передним планом. Для точного совмещения сохрани размер холста исходных обоев: кадрирование, масштаб и параллакс у слоёв общие."));
  const foregroundFile = document.createElement("input");
  foregroundFile.type = "file"; foregroundFile.accept = "image/png"; foregroundFile.hidden = true;
  foregroundFile.id = "foregroundFile";
  const foregroundUpload = el("button", "drawer-button", settings.customForeground ? "Заменить PNG" : "Выбрать прозрачный PNG");
  foregroundUpload.type = "button"; foregroundUpload.id = "uploadForeground";
  foregroundUpload.addEventListener("click", () => foregroundFile.click());
  foregroundFile.addEventListener("change", async () => {
    const file = foregroundFile.files?.[0];
    if (!file) return;
    const sourceProfile = settings.activeProfileId;
    foregroundUpload.disabled = true;
    foregroundUpload.textContent = "Проверяем PNG…";
    try {
      const customForeground = await prepareForeground(file);
      if (settings.activeProfileId !== sourceProfile) { showToast("Профиль изменился. Выбери PNG ещё раз."); return; }
      await commitMediaSettings({ customForeground, foregroundEnabled: true }, "Передний план установлен");
    } catch (error) { showToast(error.message || "Не удалось открыть PNG"); }
    finally {
      foregroundFile.value = "";
      foregroundUpload.disabled = false;
      foregroundUpload.textContent = settings.customForeground ? "Заменить PNG" : "Выбрать прозрачный PNG";
    }
  });
  const foregroundClear = el("button", "drawer-button", "Удалить передний план");
  foregroundClear.type = "button"; foregroundClear.id = "clearForeground";
  foregroundClear.disabled = !settings.customForeground;
  foregroundClear.addEventListener("click", () => commitMediaSettings({ customForeground: "", foregroundEnabled: false }, "Передний план удалён"));
  const foregroundButtons = el("div", "button-row");
  foregroundButtons.append(foregroundUpload, foregroundClear, foregroundFile);
  depth.append(el("p", "setting-help", "PNG до 8 МБ. Хранится локально в текущем профиле; выключение сохраняет файл."), foregroundButtons);
  if (settings.customForeground) {
    const foregroundPreview = el("div", "foreground-preview");
    const image = document.createElement("img");
    image.src = settings.customForeground; image.alt = "";
    foregroundPreview.setAttribute("aria-label", "Прозрачный передний план");
    foregroundPreview.append(image); depth.append(foregroundPreview);
  }
  const foregroundToggle = makeToggle(settings.foregroundEnabled, "Глубина обоев");
  foregroundToggle.input.id = "foregroundEnabled";
  foregroundToggle.input.disabled = !settings.customForeground;
  foregroundToggle.input.addEventListener("change", () => commitMediaSettings({ foregroundEnabled: foregroundToggle.input.checked }, "Глубина обоев обновлена"));
  depth.append(makeRow("Включить передний план", "Можно временно выключить, сохранив PNG и порядок виджетов.", foregroundToggle.label));
  const layers = el("details", "foreground-layers");
  layers.open = Boolean(settings.customForeground);
  layers.append(el("summary", "", "Порядок виджетов"));
  layers.append(el("p", "setting-help", "За передним планом — PNG частично перекрывает виджет. При наведении, вводе и в конструкторе виджет поднимается выше. Пробел в конструкторе показывает итоговую глубину."));
  for (const [key, name] of [["weather", "Погода"], ["bookmarks", "Закладки"], ["date", "Дата"], ["clock", "Часы"], ["search", "Поиск"], ["tools", "Профили и инструменты"]]) {
    const select = makeSelect([["front", "Поверх переднего плана"], ["behind", "За передним планом"]], settings.foregroundBehindWidgets.includes(key) ? "behind" : "front");
    select.id = `foregroundLayer-${key}`;
    select.disabled = !settings.customForeground;
    select.setAttribute("aria-label", `${name}: положение относительно переднего плана`);
    select.addEventListener("change", () => {
      const behind = settings.foregroundBehindWidgets.filter(item => item !== key);
      if (select.value === "behind") behind.push(key);
      commitMediaSettings({ foregroundBehindWidgets: behind }, "Порядок виджетов сохранён");
    });
    layers.append(makeRow(name, "", select));
  }
  depth.append(layers); content.append(depth);

  const motionSection = makeSection("Видео и движение");
  const parallax = makeToggle(settings.parallaxEnabled, "Включить лёгкий параллакс");
  parallax.input.addEventListener("change", async () => {
    settings.parallaxEnabled = parallax.input.checked;
    renderAppearance();
    await saveSettings();
  });
  motionSection.append(makeRow("Лёгкий параллакс", "Фон едва следует за курсором. Выключен по умолчанию.", parallax.label));

  const videoInput = document.createElement("input");
  videoInput.type = "file";
  videoInput.accept = "video/mp4,video/webm";
  videoInput.hidden = true;
  videoInput.addEventListener("change", () => {
    const file = videoInput.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { showToast("Выбери видео до 15 МБ"); videoInput.value = ""; return; }
    const videoType = file.type || (/\.webm$/i.test(file.name) ? "video/webm" : /\.mp4$/i.test(file.name) ? "video/mp4" : "");
    if (!["video/mp4", "video/webm"].includes(videoType)) {
      showToast("Поддерживаются только MP4 и WebM"); videoInput.value = ""; return;
    }
    const sourceProfile = settings.activeProfileId;
    const reader = new FileReader();
    reader.onload = async () => {
      if (settings.activeProfileId !== sourceProfile) { showToast("Профиль изменился. Выбери видео ещё раз."); return; }
      await commitMediaSettings({ customVideo: String(reader.result), hasCustomVideo: true, videoEnabled: true }, "Видеообои готовы");
    };
    reader.onerror = () => showToast("Не удалось прочитать видео");
    reader.readAsDataURL(file.type ? file : new Blob([file], { type: videoType }));
  });
  const videoToggle = makeToggle(settings.videoEnabled && Boolean(settings.hasCustomVideo), "Использовать видеообои");
  videoToggle.input.disabled = !settings.hasCustomVideo;
  videoToggle.input.addEventListener("change", async () => {
    if (videoToggle.input.checked && !settings.customVideo && settings.hasCustomVideo && globalThis.chrome?.storage?.local) {
      const media = await chrome.storage.local.get("customVideo");
      settings.customVideo = media.customVideo || "";
    }
    if (videoToggle.input.checked && !settings.customVideo) {
      videoToggle.input.checked = false;
      showToast("Сначала выбери видеофайл");
      return;
    }
    settings.videoEnabled = videoToggle.input.checked;
    renderAppearance();
    await saveSettings();
  });
  motionSection.append(makeRow("Видеообои", "Фоновое видео без звука, до 15 МБ.", videoToggle.label));
  const chooseVideo = el("button", "drawer-button", "＋  Выбрать MP4 / WebM");
  chooseVideo.type = "button";
  chooseVideo.addEventListener("click", () => videoInput.click());
  const clearVideo = el("button", "drawer-button", "Удалить видео");
  clearVideo.type = "button";
  clearVideo.disabled = !settings.hasCustomVideo;
  clearVideo.addEventListener("click", async () => {
    await commitMediaSettings({ customVideo: "", hasCustomVideo: false, videoEnabled: false }, "Видеообои удалены");
  });
  const videoActions = el("div", "button-row");
  videoActions.append(chooseVideo, clearVideo, videoInput);
  motionSection.append(videoActions);
  content.append(motionSection);
}

function renderSnowSettings(content) {
  content.append(...drawerHeading("Снег", "Настрой снегопад и накопление снега на виджетах."));
  const activation = makeSection("Когда идёт снег");
  const seasonal = makeSection("Эффект");
  const snow = makeToggle(settings.snowEnabled, "Включить эффект снегопада");
  activation.append(makeRow("Включить снегопад", "", snow.label));
  const accumulation = makeToggle(settings.snowAccumulation !== false, "Снег на виджетах");
  accumulation.input.addEventListener("change", () => {
    settings.snowAccumulation = accumulation.input.checked;
    if (!settings.snowAccumulation) snowDrifts?.clear();
    saveSettings();
  });
  const accumulationRow = makeRow("Снег на виджетах", "Снег можно смахивать курсором.", accumulation.label);

  const snowSliders = [];
  for (const [key, label, help] of [
    ["snowDensity", "Плотность снега", "От нескольких снежинок до густого снегопада."],
    ["snowWind", "Сила ветра", "От штиля до сильных боковых порывов."],
  ]) {
    const { row, range } = makeRangeRow(label, help, {
      min: 0, max: 100, value: settings[key], onInput: value => {
        settings[key] = value;
        if (key === "snowDensity" && isSnowEffectActive()) {
          createSnowflakes(true);
          if (reducedMotion.matches) drawSnowflakes(0, true);
        }
        scheduleSaveSettings();
      }
    });
    snowSliders.push(range);
    seasonal.append(row);
  }
  const syncSnowControls = () => {
    const enabled = isSnowEffectActive();
    for (const control of [...snowSliders, accumulation.input]) control.disabled = !enabled;
  };
  snow.input.addEventListener("change", () => {
    settings.snowEnabled = snow.input.checked;
    syncSnowControls();
    setSnowEffect(isSnowEffectActive());
    saveSettings();
  });
  const snowSchedule = makeToggle(settings.snowSchedule, "Автоматически включать снег зимой");
  snowSchedule.input.addEventListener("change", () => {
    settings.snowSchedule = snowSchedule.input.checked;
    syncSnowControls();
    setSnowEffect(isSnowEffectActive());
    saveSettings();
  });
  syncSnowControls();
  activation.append(makeRow("Снег зимой автоматически", "С декабря по февраль.", snowSchedule.label));
  seasonal.append(accumulationRow);
  seasonal.append(el("p", "setting-help", "При включённом уменьшении анимации снежинки остаются неподвижными."));
  content.append(activation, seasonal);
}

function renderDataSettings(content) {
  content.append(...drawerHeading("Данные", "Переноси настройки между устройствами и проверяй, какие сервисы использует вкладка."));
  const backup = makeSection("Резервная копия");
  backup.append(el("p", "setting-help", "Экспортируй настройки, закладки и фон в JSON или восстанови их из резервной копии."));
  const exportButton = el("button", "drawer-button", "↓  Экспортировать настройки");
  exportButton.type = "button";
  exportButton.addEventListener("click", exportSettingsBackup);
  const importInput = document.createElement("input");
  importInput.type = "file";
  importInput.accept = ".json,application/json";
  importInput.hidden = true;
  importInput.addEventListener("change", () => importSettingsBackup(importInput));
  const importButton = el("button", "drawer-button", "↑  Импортировать настройки");
  importButton.type = "button";
  importButton.addEventListener("click", () => importInput.click());
  const backupActions = el("div", "button-row");
  backupActions.append(exportButton, importButton, importInput);
  backup.append(backupActions);
  content.append(backup);

  const privacy = makeSection("Приватность");
  privacy.append(el("p", "setting-help", "Настройки, закладки и свои обои хранятся в Chrome. Расширение работает без аналитики и геолокации."));
  const services = el("dl", "settings-services");
  for (const [service, purpose] of [
    ["Open-Meteo и MET Norway", "Поиск города и прогноз погоды."],
    ["Google", "Иконки сайтов по их доменам. Можно отключить в разделе «Избранное»."],
    ["GitHub", "Проверка версии расширения."],
  ]) services.append(el("dt", "", service), el("dd", "setting-help", purpose));
  privacy.append(services);
  content.append(privacy);
}

async function exportSettingsBackup() {
  try { await performExportSettingsBackup(); }
  catch (error) { console.error("yunagi: export failed", error); showToast("Не удалось создать копию. Попробуй ещё раз."); }
}

async function performExportSettingsBackup() {
  flushPendingSave();
  if (!await saveSettings()) throw Error("Не удалось сохранить текущие изменения.");
  const workspace = await globalThis.YunagiProfiles?.exportWorkspace();
  const backupSettings = workspace?.settings || { ...settings };
  if (!workspace && settings.hasCustomVideo && !backupSettings.customVideo && globalThis.chrome?.storage?.local) {
    const media = await chrome.storage.local.get("customVideo");
    backupSettings.customVideo = media.customVideo || "";
  }
  const backup = {
    format: "yunagi-backup",
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: backupSettings,
    profileArchives: workspace?.profileArchives || [],
    tracker: await globalThis.YunagiFeatures?.request() || null
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `yunagi-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Резервная копия сохранена");
}

function normalizeBookmarkUrl(value) {
  let url = String(value || "").trim();
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^[^/:]+:\d+(?:\/|$)/.test(url)) return null;
    url = `https://${url}`;
  }
  try { return /^https?:$/.test(new URL(url).protocol) ? url : null; }
  catch { return null; }
}

function normalizeImportedSettings(source) {
  const input = source && typeof source === "object" ? source : {};
  const profiles = globalThis.YunagiProfiles?.normalize(input.profiles) || structuredClone(DEFAULTS.profiles);
  const bookmarks = identifyList((Array.isArray(input.bookmarks) ? input.bookmarks : DEFAULTS.bookmarks).slice(0, 24).map((bookmark) => {
    const url = normalizeBookmarkUrl(bookmark?.url) || "";
    const possibleIcon = typeof bookmark?.icon === "string" ? bookmark.icon : "";
    const icon = /^data:image\/(png|jpeg|webp);base64,/i.test(possibleIcon) && possibleIcon.length <= 400_000
      ? possibleIcon
      : possibleIcon.length <= 6 && !possibleIcon.startsWith("data:") ? possibleIcon : "";
    return {
      id: bookmark?.id,
      name: String(bookmark?.name || "Сайт").trim().slice(0, 24) || "Сайт",
      url,
      color: /^#[\da-f]{6}$/i.test(bookmark?.color || "") ? bookmark.color : "#667a82",
      icon
    };
  }), "bookmarks");
  const image = typeof input.customWallpaper === "string" && /^data:image\/(png|jpeg|webp);base64,/i.test(input.customWallpaper) && input.customWallpaper.length <= 12_000_000
    ? input.customWallpaper : "";
  const foreground = typeof input.customForeground === "string" && /^data:image\/png;base64,/i.test(input.customForeground) && input.customForeground.length <= 12_000_000
    ? input.customForeground : "";
  const video = typeof input.customVideo === "string" && /^data:video\/(mp4|webm);base64,/i.test(input.customVideo) && input.customVideo.length <= 22_000_000
    ? input.customVideo : "";
  const clamp = (value, min, max, fallback) => {
    const number = typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
    return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
  };
  const sizes = input.widgetSizes && typeof input.widgetSizes === "object" ? input.widgetSizes : {};
  const positionOptions = ["center", "center 35%", "center 65%", "left center", "right center"];
  const themes = ["wallpaper", "manual", "time", "season"];
  const accents = Object.keys(ACCENT_PALETTES);
  const taskList = Array.isArray(input.focusTasks) ? input.focusTasks : [];
  return {
    ...DEFAULTS,
    profiles,
    activeProfileId: profiles.some(p => p.id === input.activeProfileId) ? input.activeProfileId : profiles[0].id,
    ambientSound: ["rain", "forest", "cafe", "wind"].includes(input.ambientSound) ? input.ambientSound : "rain",
    ambientVolume: clamp(input.ambientVolume, 0, 100, 35),
    ambientSleepMinutes: [0, 15, 30, 60, 120].includes(Number(input.ambientSleepMinutes)) ? Number(input.ambientSleepMinutes) : 0,
    game2048: globalThis.Yunagi2048Core?.normalize(input.game2048) || structuredClone(DEFAULTS.game2048),
    bookmarks,
    engine: Object.hasOwn(ENGINES, input.engine) ? input.engine : DEFAULTS.engine,
    city: String(input.city || DEFAULTS.city).trim().slice(0, 70) || DEFAULTS.city,
    cityLocation: validCityLocation(input.cityLocation),
    units: input.units === "fahrenheit" ? "fahrenheit" : "celsius",
    timeFormat: input.timeFormat === "12" ? "12" : "24",
    showCaption: input.showCaption !== false,
    layoutMode: ["free", "stack", "custom"].includes(input.layoutMode) ? input.layoutMode : DEFAULTS.layoutMode,
    widgetLayout: Object.fromEntries(Object.entries(WIDGET_LAYOUT_DEFAULTS).map(([key, fallback]) => {
      const saved = input.widgetLayout?.[key] || {};
      const x = clamp(saved.x, 1, 24, fallback.x);
      const y = clamp(saved.y, 1, 12, fallback.y);
      const w = clamp(saved.w, 1, 25 - x, fallback.w);
      const h = key === "tools" ? 0 : clamp(saved.h, 0, 13 - y, fallback.h);
      return [key, { x, y, w, h }];
    })),
    layoutWorkspace: globalThis.YunagiLayouts?.normalize(input.layoutWorkspace, DEFAULTS) || structuredClone(DEFAULTS.layoutWorkspace),
    brightness: clamp(input.brightness, 35, 120, DEFAULTS.brightness),
    shade: clamp(input.shade, 0, 60, DEFAULTS.shade),
    scale: clamp(input.scale, 85, 130, DEFAULTS.scale),
    position: positionOptions.includes(input.position) || /^50% (100|[1-9]?\d)%$/.test(input.position) ? input.position : DEFAULTS.position,
    scene: ["yoru","sakura","yuki","kuro","yunagi"].includes(input.scene) ? input.scene : "classic",
    atmosphereEffect: ["weather","rain","petals","leaves","fog","snow","off"].includes(input.atmosphereEffect) ? input.atmosphereEffect : "preset",
    clockFace: ["normal","tall","light","serif"].includes(input.clockFace) ? input.clockFace : "preset",
    posterPosition: input.posterPosition === "center" ? "center" : "right",
    poster: input.poster === true,
    cinema: input.cinema === true,
    liteMode: input.liteMode === true,
    accent: accents.includes(input.accent) ? input.accent : DEFAULTS.accent,
    surfaceStyle: ["metal", "frosted", "clear"].includes(input.surfaceStyle) ? input.surfaceStyle : DEFAULTS.surfaceStyle,
    themeMode: themes.includes(input.themeMode) ? input.themeMode : "manual",
    daylightWallpaper: input.daylightWallpaper !== false,
    idleClockDelay: [0, 30, 60, 120, 300, 600].includes(Number(input.idleClockDelay)) ? Number(input.idleClockDelay) : DEFAULTS.idleClockDelay,
    customWallpaper: image,
    customForeground: foreground,
    foregroundEnabled: Boolean(input.foregroundEnabled && foreground),
    foregroundBehindWidgets: Array.isArray(input.foregroundBehindWidgets)
      ? [...new Set(input.foregroundBehindWidgets.filter(key => Object.hasOwn(WIDGET_LAYOUT_DEFAULTS, key)))]
      : [...DEFAULTS.foregroundBehindWidgets],
    customVideo: video,
    hasCustomVideo: Boolean(video),
    videoEnabled: Boolean(input.videoEnabled && video),
    parallaxEnabled: Boolean(input.parallaxEnabled),
    hiddenWidgets: Array.isArray(input.hiddenWidgets) ? [...new Set(input.hiddenWidgets.filter((key) => Object.hasOwn(WIDGET_LAYOUT_DEFAULTS, key)))] : [],
    faviconEnabled: input.faviconEnabled !== false,
    iconStyle: ["color", "mono"].includes(input.iconStyle) ? input.iconStyle : DEFAULTS.iconStyle,
    widgetSizes: {
      weather: clamp(sizes.weather, 75, 140, 100),
      bookmarks: clamp(sizes.bookmarks, 75, 140, 100),
      date: clamp(sizes.date, 75, 140, clamp(sizes.clock, 75, 140, 100)),
      clock: clamp(sizes.clock, 75, 140, 100)
    },
    snowEnabled: Boolean(input.snowEnabled),
    snowAccumulation: input.snowAccumulation !== false,
    snowSchedule: Boolean(input.snowSchedule),
    snowDensity: Math.round(clamp(input.snowDensity, 0, 100,
      input.snowIntensity === "soft" ? 15 : input.snowIntensity === "dense" ? 82 : DEFAULTS.snowDensity)),
    snowWind: Math.round(clamp(input.snowWind, 0, 100, DEFAULTS.snowWind)),
    focusNote: String(input.focusNote || "").slice(0, 240),
    focusTasks: identifyList(taskList.slice(0, 12).map((task) => ({ id: task?.id, text: String(task?.text || "").trim().slice(0, 100), done: Boolean(task?.done) })).filter((task) => task.text), "focusTasks")
  };
}

async function importSettingsBackup(input) {
  const file = input.files?.[0];
  if (!file) return;
  if (file.size > 320 * 1024 * 1024) { showToast("Резервная копия слишком большая"); input.value = ""; return; }
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!["yunagi-backup", "yukinagi-backup"].includes(parsed.format) || !parsed.settings) throw new Error("Это не резервная копия yunagi");
      if (![1, 2].includes(parsed.version)) throw new Error("Версия резервной копии не поддерживается");
      flushPendingSave();
      await saveQueue;
      const previous = settings;
      if (globalThis.YunagiProfiles) {
        await YunagiProfiles.restore(parsed.settings, parsed.profileArchives, parsed.version === 1);
        await loadSettings();
      } else {
        settings = normalizeImportedSettings(parsed.settings);
        if (!await saveSettings({ includeMedia: true, replaceLists: true })) { settings = previous; throw new Error("Не удалось сохранить резервную копию. Проверь свободное место и повтори импорт."); }
      }
      if (parsed.tracker && globalThis.YunagiFeatures) await YunagiFeatures.request({ type: "import", state: parsed.tracker });
      globalThis.YunagiLayouts?.load();
      renderAppearance();
      renderBookmarks();
      updateEngineButton();
      updateClock();
      updateWeather();
      $("#focusNote").value = settings.focusNote;
      renderFocusTasks();
      setSnowEffect(isSnowEffectActive());
      renderDrawer();
      globalThis.YunagiFeatures?.profileChanged();
      showToast("Настройки восстановлены");
    } catch (error) {
      showToast(error instanceof SyntaxError ? "Файл резервной копии повреждён" : error.message || "Не удалось импортировать файл");
    }
    input.value = "";
  };
  reader.onerror = () => { showToast("Не удалось прочитать файл"); input.value = ""; };
  reader.readAsText(file);
}

function validCityLocation(place) {
  if (!place || typeof place.latitude !== "number" || typeof place.longitude !== "number" || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude) || Math.abs(place.latitude) > 90 || Math.abs(place.longitude) > 180) return null;
  return { name: String(place.name || "").slice(0,70), latitude: place.latitude, longitude: place.longitude, admin1: String(place.admin1 || "").slice(0,100), country: String(place.country || "").slice(0,100) };
}

function renderWeatherSettings(content) {
  content.append(...drawerHeading("Погода", "Выбери город и единицы измерения."));
  const section = makeSection("Город и температура");
  const cityControl = el("div", "city-control");
  const city = document.createElement("input"); city.type = "search"; city.value = settings.city; city.placeholder = "Начни вводить город…"; city.maxLength = 70; city.autocomplete = "off"; city.setAttribute("aria-label", "Найти город");
  const results = el("div", "city-results"); results.hidden = true;
  const status = el("span", "city-status", settings.cityLocation ? [settings.cityLocation.name, settings.cityLocation.admin1, settings.cityLocation.country].filter(Boolean).join(", ") : "Выбери город из результатов, чтобы не перепутать одноимённые места.");
  status.setAttribute("role", "status");
  let timer, generation = 0;
  city.addEventListener("input", () => {
    clearTimeout(timer); const request = ++generation; results.replaceChildren(); results.hidden = true;
    const query = city.value.trim();
    if (query.length < 2) { status.textContent = "Введи хотя бы две буквы."; return; }
    status.textContent = "Ищем города…";
    timer = setTimeout(async () => {
      try {
        const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
        url.search = new URLSearchParams({ name: query, count: "6", language: "ru", format: "json" });
        const data = await fetchWeatherJson(url);
        if (request !== generation || !city.isConnected) return;
        const places = data.results || [];
        status.textContent = places.length ? "Выбери нужный город" : "Ничего не найдено. Попробуй другое название.";
        results.hidden = !places.length;
        places.forEach(place => {
          const button = el("button", "city-result"); button.type = "button";
          button.append(el("strong", "", place.name), el("span", "", [place.admin1, place.country].filter(Boolean).join(", ")));
          button.addEventListener("click", () => {
            generation++; settings.city = place.name; settings.cityLocation = validCityLocation(place);
            city.value = place.name; results.hidden = true;
            status.textContent = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
            saveSettings(); updateWeather(true); city.focus();
          }); results.append(button);
        });
      } catch { if (request === generation && city.isConnected) status.textContent = "Поиск недоступен. Проверь подключение и попробуй ещё раз."; }
    }, 300);
  });
  city.addEventListener("keydown", event => {
    if (event.key === "ArrowDown" && !results.hidden) { event.preventDefault(); results.querySelector("button")?.focus(); }
    if (event.key === "Escape" && !results.hidden) { event.stopPropagation(); results.hidden = true; }
  });
  results.addEventListener("keydown", event => {
    const buttons = Array.from(results.querySelectorAll("button")); const index = buttons.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); buttons[(index + (event.key === "ArrowDown" ? 1 : buttons.length-1)) % buttons.length]?.focus(); }
    if (event.key === "Escape") { event.stopPropagation(); results.hidden = true; city.focus(); }
  });
  cityControl.append(city, status, results);
  section.append(cityControl);
  const units = makeSelect([["celsius", "Цельсий · °C"], ["fahrenheit", "Фаренгейт · °F"]], settings.units);
  units.addEventListener("change", async () => { settings.units = units.value; await saveSettings(); updateWeather(); });
  section.append(makeRow("Единицы", "Температура в виджете.", units));
  const refresh = el("button", "drawer-button", "↻  Обновить погоду"); refresh.type = "button"; refresh.addEventListener("click", () => updateWeather(true));
  const actions = el("div", "button-row"); actions.append(refresh); section.append(actions);
  content.append(section);
  const size = makeSection("Размер виджета");
  size.append(widgetSizeRow("weather", "Погода"));
  content.append(size);
}

function renderClockSettings(content) {
  content.append(...drawerHeading("Часы и дата", "Настрой формат времени и размеры виджетов."));
  const section = makeSection("Отображение");
  const format = makeSelect([["24", "24 часа"], ["12", "12 часов"]], settings.timeFormat);
  format.addEventListener("change", async () => { settings.timeFormat = format.value; updateTheme(); updateClock(); await saveSettings(); });
  section.append(makeRow("Формат времени", "Для цифровых часов и режима бездействия.", format));
  content.append(section);
  const idle = makeSection("Режим бездействия");
  const idleDelay = makeSelect([["0", "Выключено"], ["30", "30 секунд"], ["60", "1 минута"], ["120", "2 минуты"], ["300", "5 минут"], ["600", "10 минут"]], String(settings.idleClockDelay));
  idleDelay.addEventListener("change", async () => {
    settings.idleClockDelay = Number(idleDelay.value);
    await saveSettings();
    resetIdleTimer(true);
  });
  idle.append(makeRow("Часы при бездействии", "По центру появятся время и погода.", idleDelay));
  content.append(idle);
  const sizes = makeSection("Размер виджетов");
  sizes.append(widgetSizeRow("date", "Дата"), widgetSizeRow("clock", "Часы"));
  content.append(sizes);
}

function renderBookmarkSettings(content) {
  content.append(...drawerHeading("Избранное", "Управляй сайтами, порядком и значками."));
  const appearance = makeSection("Оформление избранного");
  const favicons = makeToggle(settings.faviconEnabled !== false, "Показывать иконки сайтов");
  favicons.input.addEventListener("change", async () => {
    settings.faviconEnabled = favicons.input.checked;
    renderBookmarks();
    await saveSettings();
  });
  appearance.append(makeRow("Иконки сайтов", "Фавикон с сайта вместо буквы. Свой символ или картинка всегда важнее.", favicons.label));
  const iconStyle = makeSelect([["color", "Обычные цветные"], ["mono", "Монохромные"]], settings.iconStyle || "color");
  iconStyle.addEventListener("change", async () => {
    settings.iconStyle = iconStyle.value;
    applyIconStyle();
    await saveSettings();
  });
  appearance.append(makeRow("Стиль значков", "Цветные значки сайтов или спокойный монохром.", iconStyle));
  appearance.append(widgetSizeRow("bookmarks", "Размер виджета"));
  const section = makeSection("Сайты");
  const list = el("div", "bookmark-edit-list");
  const listHeading = el("div", "bookmark-list-heading");
  listHeading.append(el("span", "setting-help", `${settings.bookmarks.length} из 24 сайтов`));
  const bookmarks = Array.isArray(settings.bookmarks) ? settings.bookmarks : [];
  if (!bookmarks.length) list.append(el("p", "empty-bookmarks", "Добавь первый сайт."));
  bookmarks.forEach((bookmark, index) => {
    const editItem = el("div", "bookmark-edit-item");
    const currentIndex = () => settings.bookmarks.findIndex(item => item.id === bookmark.id);
    const rebuildList = (focusIndex = index) => {
      renderDrawer();
      const items = Array.from($("#drawerContent").querySelectorAll(".bookmark-edit-item"));
      items[Math.min(focusIndex, items.length - 1)]?.querySelector("input")?.focus({ preventScroll: true });
    };
    const row = el("div", "bookmark-edit-row");
    const preview = el("span", "bookmark-editor-preview");
    const refreshPreview = () => {
      const current = settings.bookmarks[currentIndex()];
      if (!current) return;
      preview.replaceChildren();
      preview.style.setProperty("--bookmark-color", current.color || "#667a82");
      if (current.icon?.startsWith("data:image/")) {
        const image = el("img", "bookmark-custom-image"); image.src = current.icon; image.alt = ""; preview.append(image);
      } else if (current.icon) preview.textContent = current.icon;
      else {
        const favicon = settings.faviconEnabled === false ? "" : bookmarkFavicon(current.url);
        const fallback = (current.name || "?").trim().charAt(0).toUpperCase();
        if (favicon) {
          const image = el("img", "bookmark-favicon"); image.src = favicon; image.alt = "";
          image.addEventListener("error", () => { preview.textContent = fallback; }, { once: true }); preview.append(image);
        } else preview.textContent = fallback;
      }
    };
    refreshPreview();
    const name = document.createElement("input"); name.type = "text"; name.value = bookmark.name || ""; name.placeholder = "Название"; name.maxLength = 24; name.setAttribute("aria-label", "Название закладки");
    const url = document.createElement("input"); url.type = "url"; url.value = bookmark.url || ""; url.placeholder = "https://…"; url.setAttribute("aria-label", "Адрес закладки");
    const remove = el("button", "remove-bookmark", "×"); remove.type = "button"; remove.setAttribute("aria-label", `Удалить ${bookmark.name || "закладку"}`);
    const customize = el("div", "bookmark-edit-tools");
    const details = el("details", "bookmark-icon-details");
    const summary = el("summary", "", "Настроить значок");
    summary.append(el("span", "bookmark-details-hint", "Символ, цвет или изображение"));
    details.append(summary, customize);
    const icon = document.createElement("input"); icon.type = "text"; icon.value = bookmark.icon?.startsWith("data:image/") ? "" : bookmark.icon || ""; icon.placeholder = "❄"; icon.maxLength = 6; icon.setAttribute("aria-label", "Символ или эмодзи значка");
    const color = document.createElement("input"); color.type = "color"; color.value = /^#[\da-f]{6}$/i.test(bookmark.color || "") ? bookmark.color : "#667a82"; color.title = "Цвет значка"; color.setAttribute("aria-label", "Цвет значка закладки");
    const uploadIcon = document.createElement("input"); uploadIcon.type = "file"; uploadIcon.accept = "image/png,image/jpeg,image/webp"; uploadIcon.hidden = true;
    const uploadButton = el("button", "bookmark-tool-button", "Иконка"); uploadButton.type = "button"; uploadButton.title = "Загрузить изображение до 256 КБ"; uploadButton.addEventListener("click", () => uploadIcon.click());
    const resetIcon = el("button", "bookmark-tool-button", "Сброс"); resetIcon.type = "button"; resetIcon.title = "Сбросить значок";
    const lastValues = { ...bookmark, icon: bookmark.icon || "" };
    const commit = async (replaceIcon = false) => {
      const nextUrl = normalizeBookmarkUrl(url.value);
      if (nextUrl === null) { url.setCustomValidity("Поддерживаются адреса HTTP и HTTPS. Проверь адрес сайта."); url.reportValidity(); return; }
      url.setCustomValidity("");
      const target = currentIndex();
      if (target < 0) return;
      const current = settings.bookmarks[target];
      const oldIcon = current.icon || "";
      const nextIcon = replaceIcon ? icon.value.trim() : oldIcon.startsWith("data:image/") ? oldIcon : icon.value.trim();
      const values = { name: name.value.trim() || "Сайт", url: nextUrl, color: color.value, icon: nextIcon };
      const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => !sameValue(value, lastValues[key])));
      settings.bookmarks[target] = { ...current, ...changes };
      Object.assign(lastValues, values);
      url.value = nextUrl;
      refreshPreview();
      renderBookmarks(); await saveSettings();
    };
    name.addEventListener("change", () => commit()); url.addEventListener("change", () => commit());
    url.addEventListener("input", () => url.setCustomValidity(""));
    icon.addEventListener("change", () => commit(true)); color.addEventListener("change", () => commit());
    uploadIcon.addEventListener("change", () => {
      const file = uploadIcon.files?.[0];
      if (!file) return;
      if (file.size > 256 * 1024) { showToast("Иконка должна быть меньше 256 КБ"); uploadIcon.value = ""; return; }
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { showToast("Поддерживаются PNG, JPG и WebP"); uploadIcon.value = ""; return; }
      const uploadTarget = bookmark.id;
      const sourceProfile = settings.activeProfileId;
      const reader = new FileReader();
      reader.onload = async () => {
        if (settings.activeProfileId !== sourceProfile) { showToast("Профиль изменился. Выбери значок ещё раз."); return; }
        const target = settings.bookmarks.findIndex(item => item.id === uploadTarget);
        if (target === -1) { showToast("Сайт удалён. Выбери изображение ещё раз."); return; }
        const previousIcon = settings.bookmarks[target].icon || "";
        const nextIcon = String(reader.result);
        settings.bookmarks[target].icon = nextIcon;
        icon.value = "";
        renderBookmarks();
        if (!await saveSettings()) {
          const current = settings.bookmarks.find(item => item.id === uploadTarget);
          if (current?.icon === nextIcon) current.icon = previousIcon;
          icon.value = previousIcon.startsWith("data:image/") ? "" : previousIcon;
          renderBookmarks(); refreshPreview(); return;
        }
        lastValues.icon = nextIcon;
        refreshPreview();
        showToast("Иконка обновлена");
      };
      reader.onerror = () => showToast("Не удалось прочитать значок");
      reader.readAsDataURL(file);
    });
    resetIcon.addEventListener("click", async () => {
      const target = currentIndex();
      if (target < 0) return;
      settings.bookmarks[target].icon = "";
      lastValues.icon = "";
      icon.value = "";
      refreshPreview();
      renderBookmarks();
      await saveSettings();
    });
    remove.addEventListener("click", () => removeBookmark(currentIndex()));
    const moveUp = el("button", "bookmark-tool-button", "↑"); moveUp.type = "button"; moveUp.title = "Переместить выше"; moveUp.setAttribute("aria-label", "Переместить выше: " + bookmark.name); moveUp.disabled = index === 0;
    const moveDown = el("button", "bookmark-tool-button", "↓"); moveDown.type = "button"; moveDown.title = "Переместить ниже"; moveDown.setAttribute("aria-label", "Переместить ниже: " + bookmark.name); moveDown.disabled = index === bookmarks.length - 1;
    const move = async (direction) => {
      const index = currentIndex();
      if (index < 0) return;
      const target = index + direction;
      if (target < 0 || target >= settings.bookmarks.length) return;
      [settings.bookmarks[index], settings.bookmarks[target]] = [settings.bookmarks[target], settings.bookmarks[index]];
      await saveSettings(); renderBookmarks(); rebuildList(target);
    };
    moveUp.addEventListener("click", () => move(-1)); moveDown.addEventListener("click", () => move(1));
    const symbolField = el("label", "bookmark-icon-field"); symbolField.append(el("span", "", "Символ"), icon);
    const colorField = el("label", "bookmark-icon-field"); colorField.append(el("span", "", "Цвет"), color);
    customize.append(symbolField, colorField, uploadButton, resetIcon, uploadIcon);
    const fields = el("div", "bookmark-editor-fields");
    const nameField = el("label", "bookmark-editor-field"); nameField.append(el("span", "", "Название"), name);
    const urlField = el("label", "bookmark-editor-field"); urlField.append(el("span", "", "Адрес сайта"), url);
    fields.append(nameField, urlField);
    const controls = el("div", "bookmark-editor-controls"); controls.append(moveUp, moveDown, remove);
    row.append(preview, fields, controls);
    editItem.append(row, details);
    list.append(editItem);
  });
  section.append(list);
  const add = el("button", "drawer-button", "＋  Добавить сайт"); add.type = "button";
  add.disabled = bookmarks.length >= 24;
  add.addEventListener("click", async () => {
    if (settings.bookmarks.length >= 24) return;
    settings.bookmarks.push({ id: newItemId(), name: "Новый сайт", url: "", color: "#667a82" });
    await saveSettings(); renderBookmarks(); renderDrawer();
    const inputs = $$(".bookmark-edit-row input", $("#drawerContent")); inputs.at(-2)?.focus(); inputs.at(-2)?.select();
  });
  listHeading.append(add);
  section.insertBefore(listHeading, list);
  content.append(appearance, section);
}

function widgetSizeRow(widget, label) {
  return makeRangeRow(label, "", {
    min: 75, max: 140, step: 5, value: settings.widgetSizes?.[widget] ?? 100,
    onInput: value => {
      settings.widgetSizes[widget] = value;
      document.documentElement.style.setProperty(`--widget-${widget}-scale`, String(value / 100));
      scheduleWidgetLayout();
      scheduleSaveSettings();
    }
  }).row;
}

function updateEngineButton() {
  const engine = ENGINES[settings.engine] || ENGINES.google;
  $("#engineButton").textContent = engine.mark;
  $("#engineButton").title = `Поиск: ${engine.label}`;
}

// ---------- Проверка обновлений ----------
// Наведение на метку GitHub внизу слева показывает, отстала ли установленная
// версия от репозитория: сравниваем manifest.version локально и на GitHub.
// Проверяем только стабильную ветку main; результат кэшируем.
const UPDATE_BRANCHES = ["main"];
const UPDATE_CHECK_TTL_MS = 6 * 60 * 60 * 1000;
const UPDATE_CHECK_KEY = "yunagi-update-check";
let updateState = { state: "unknown", local: "", remote: "" };

// "1.2.10" свежее "1.2.9" — сравниваем по числовым частям, не строкой.
function compareVersions(a, b) {
  const left = String(a || "").split(".");
  const right = String(b || "").split(".");
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const difference = (Number(left[i]) || 0) - (Number(right[i]) || 0);
    if (difference) return difference > 0 ? 1 : -1;
  }
  return 0;
}

async function readLocalVersion() {
  if (globalThis.chrome?.runtime?.getManifest) return chrome.runtime.getManifest().version || "";
  try {
    const response = await fetch("manifest.json", { cache: "no-cache" });
    if (response.ok) return (await response.json()).version || "";
  } catch { /* файла может не быть — тогда просто не показываем статус */ }
  return "";
}

async function fetchRemoteVersion(branch) {
  try {
    const response = await fetch(`https://raw.githubusercontent.com/ahu1e/yunagi/${branch}/manifest.json`, { cache: "no-cache", signal: AbortSignal.timeout(8000) });
    if (!response.ok) return "";
    return (await response.json()).version || "";
  } catch { /* офлайн — ветка просто пропадёт из сравнения */ }
  return "";
}

function readUpdateCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(UPDATE_CHECK_KEY) || "null");
    return cached && cached.state ? cached : null;
  } catch { return null; }
}

// Статус в нижней левой метке: «yunagi» — пока не проверили, иначе вердикт.
function renderBrandStatus() {
  const mark = $(".brand-mark");
  const latin = $(".brand-name-latin");
  if (!mark || !latin) return;
  const hasUpdate = updateState.state === "update";
  latin.textContent = hasUpdate
    ? "new update available"
    : updateState.state === "actual" ? "up to date" : "yunagi";
  mark.classList.toggle("is-outdated", hasUpdate);
  let hint = "";
  if (hasUpdate && updateState.remote) hint = ` · есть обновление ${updateState.remote} (у тебя ${updateState.local || "?"})`;
  else if (updateState.state === "actual" && updateState.local) hint = ` · версия ${updateState.local} актуальна`;
  mark.title = `Открыть GitHub${hint}`;
  mark.setAttribute("aria-label", `夕凪 — открыть репозиторий yunagi на GitHub${hint}`);
}

async function checkForUpdates() {
  const cached = readUpdateCache();
  if (cached) {
    updateState = { state: cached.state, local: cached.local || "", remote: cached.remote || "" };
    renderBrandStatus();
    if (Date.now() - (cached.at || 0) < UPDATE_CHECK_TTL_MS) return; // проверили недавно
  }
  const local = await readLocalVersion();
  let remote = "";
  for (const version of await Promise.all(UPDATE_BRANCHES.map(fetchRemoteVersion))) {
    if (version && (!remote || compareVersions(version, remote) > 0)) remote = version;
  }
  if (!local || !remote) { renderBrandStatus(); return; } // нет сети — остаёмся на кэше
  updateState = { state: compareVersions(remote, local) > 0 ? "update" : "actual", local, remote };
  try {
    localStorage.setItem(UPDATE_CHECK_KEY, JSON.stringify({ ...updateState, at: Date.now() }));
  } catch { /* приватный режим — просто не кэшируем */ }
  renderBrandStatus();
}

// Подпись под строкой поиска включается-выключается в настройках.
// Пока она скрыта — нечего ловить фокусом и крутить смену фраз.
function applyCaptionVisibility() {
  const caption = $("#searchCaption");
  const visible = settings.showCaption !== false;
  document.body.classList.toggle("hide-caption", !visible);
  if (!caption) return;
  caption.setAttribute("aria-hidden", String(!visible));
  caption.tabIndex = visible ? 0 : -1;
}

function setCaptionText(nextIndex) {
  const caption = $("#searchCaption");
  if (!caption) return;
  captionIndex = nextIndex;
  caption.classList.add("is-changing");
  window.setTimeout(() => {
    caption.textContent = SEARCH_CAPTIONS[captionIndex];
    caption.classList.remove("is-changing");
  }, 360);
}

// Следующая фраза — случайная, но никогда не повторяет текущую.
function pickCaptionIndex() {
  if (SEARCH_CAPTIONS.length < 2) return 0;
  let next = captionIndex;
  while (next === captionIndex) next = Math.floor(Math.random() * SEARCH_CAPTIONS.length);
  return next;
}

function startCaptionRotation() {
  const caption = $("#searchCaption");
  if (!caption) return;
  // При открытии вкладки фраза тоже случайная — не первая из списка.
  captionIndex = Math.floor(Math.random() * SEARCH_CAPTIONS.length);
  caption.textContent = SEARCH_CAPTIONS[captionIndex];
  scheduleCaptionRotation();
}

function scheduleCaptionRotation() {
  clearInterval(captionTimer);
  if (document.hidden || SEARCH_CAPTIONS.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  captionTimer = window.setInterval(() => {
    if (document.hidden || document.body.classList.contains("focus-mode") || document.body.classList.contains("hide-caption")) return;
    setCaptionText(pickCaptionIndex());
  }, CAPTION_ROTATE_MS);
}

function snowSpriteSize(size) {
  return Math.max(3, Math.min(12, Math.round(size / 3) * 3));
}

function createSnowflakeSprite(size, kind, variant) {
  const spriteSize = snowSpriteSize(size);
  const cacheKey = kind + "-" + spriteSize + "-" + variant;
  if (snowSpriteCache.has(cacheKey)) return snowSpriteCache.get(cacheKey);
  const side = spriteSize + 6;
  const sprite = document.createElement("canvas"); sprite.width = sprite.height = side * 2;
  const context = sprite.getContext("2d");
  if (!context) return sprite;
  context.scale(2, 2);
  const center = side / 2, radius = spriteSize * .4;
  if (kind === "crystal") {
    context.strokeStyle = "rgba(245,252,255,.88)";
    context.lineWidth = .6;
    context.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3 + variant * .23;
      const length = radius * (1 + (i + variant) % 3 * .08);
      const x = Math.cos(angle), y = Math.sin(angle);
      context.moveTo(center, center);
      context.lineTo(center + x * length, center + y * length);
      for (const side of [-1, 1]) {
        context.moveTo(center + x * length * .57, center + y * length * .57);
        context.lineTo(center + (x * .82 - side * y * .24) * length,
          center + (y * .82 + side * x * .24) * length);
      }
    }
    context.stroke();
  } else {
    const lobes = kind === "tuft" ? 5 + variant % 4 : 2 + variant % 2;
    for (let i = 0; i < lobes; i++) {
      const angle = i * 2.39996 + variant * .73;
      const spread = kind === "tuft" ? .76 : .28;
      const offset = radius * (.12 + spread * ((i * 7 + variant * 3) % 11) / 10);
      const x = center + Math.cos(angle) * offset, y = center + Math.sin(angle) * offset;
      const grain = radius * (.43 + .18 * ((i + variant) % 3));
      const fade = context.createRadialGradient(x, y, 0, x, y, grain);
      fade.addColorStop(0, "rgba(253,255,255,.87)");
      fade.addColorStop(.5, "rgba(240,248,255,.47)");
      fade.addColorStop(1, "rgba(230,242,255,0)");
      context.fillStyle = fade;
      context.fillRect(x - grain, y - grain, grain * 2, grain * 2);
    }
  }
  snowSpriteCache.set(cacheKey, sprite);
  return sprite;
}

let snowDrifts = null;
let snowSurfaceTime = 0;
function syncSnowSurfaces(force = false) {
  if (!snowDrifts) return;
  const suspended = !settings.snowAccumulation || reducedMotion.matches || document.body.classList.contains("layout-editing") || document.body.classList.contains("idle-mode") || weatherPanelOpen;
  if (suspended) { snowDrifts.clear(); return; }
  const now = performance.now();
  if (!force && now - snowSurfaceTime < 200) return;
  snowSurfaceTime = now;
  const focus = document.body.classList.contains("focus-mode");
  const selectors = focus ? ["#focusPanel"] : ['[data-layout-item="weather"]', '[data-layout-item="bookmarks"]', '[data-layout-item="date"]', '[data-layout-item="clock"]', '.search-area .search-box', '[data-layout-item="tools"]'];
  const surfaces = [];
  for (const selector of selectors) {
    const item = $(selector);
    if (!item || item.closest("[hidden]") || !item.getClientRects().length) continue;
    const rect = item.getBoundingClientRect();
    surfaces.push({ key: selector, x: rect.left, y: rect.top, width: rect.width });
  }
  snowDrifts.sync(surfaces);
}

let snowWindTime = 0;
function createSnowflakes(preserve = false) {
  if (!snowContext) return;
  const width = window.innerWidth, height = window.innerHeight;
  const scale = Math.max(.55, Math.min(1, Math.sqrt(width * height / 1_024_000)));
  const count = Math.round((12 + 178 * (settings.snowDensity / 100) ** 1.15) * scale);
  if (preserve && snowflakes.length > count) {
    // Keep the existing depth mix while thinning the field.
    const previous = snowflakes;
    snowflakes = Array.from({ length: count }, (_, i) => previous[Math.floor(i * previous.length / count)]);
  } else if (!preserve) {
    snowflakes = [];
  }
  while (snowflakes.length < count) {
    const layer = Math.random();
    const depth = layer < .59 ? .12 + Math.random() * .28 : layer < .88 ? .42 + Math.random() * .3 : .8 + Math.random() * .2;
    const kind = depth < .42 ? "grain" : Math.random() < .28 ? "crystal" : "tuft";
    const size = kind === "crystal" ? 5 + Math.random() * 4 : depth < .42 ? 1.2 + Math.random() * 1.8
      : depth < .8 ? 3 + Math.random() * 3.5 : 7 + Math.random() * 5;
    const spriteSize = snowSpriteSize(size);
    snowflakes.push({
      x: Math.random() * width, y: Math.random() * height, depth, size, kind,
      sprite: createSnowflakeSprite(size, kind, Math.floor(Math.random() * 6)),
      spriteSide: (spriteSize + 6) * (size / spriteSize),
      speed: (.46 + depth ** 2 * 1.8 + Math.random() * .27) * (kind === "crystal" ? .73 : 1),
      drift: .11 + depth * .65,
      phase: Math.random() * Math.PI * 2,
      phaseRate: .008 + Math.random() * .031,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - .5) * (.008 + depth * .029),
      alpha: kind === "grain" ? .37 + Math.random() * .28 : .53 + Math.random() * .28
    });
  }
  snowflakes.sort((a, b) => a.depth - b.depth);
}

function resizeSnowCanvas() {
  const canvas = $("#snowCanvas");
  if (!canvas || !snowContext) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(window.innerWidth * ratio);
  canvas.height = Math.round(window.innerHeight * ratio);
  snowContext.setTransform(ratio, 0, 0, ratio, 0, 0);
  createSnowflakes();
  snowDrifts?.resize(window.innerWidth, window.innerHeight, ratio);
  syncSnowSurfaces(true);
  if (isSnowEffectActive() && reducedMotion.matches) drawSnowflakes(0, true);
}

function drawSnowflakes(delta, stationary = false) {
  if (!snowContext) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  snowContext.clearRect(0, 0, width, height);
  syncSnowSurfaces();
  if (!stationary) snowWindTime += delta * .01667;
  const gust = Math.max(0, Math.sin(snowWindTime * .52 + .7));
  const wind = (settings.snowWind / 100) ** 1.3 * (2.2 + Math.sin(snowWindTime * .21) * 1.1 + gust * gust * 2.6);
  const canDeposit = snowDrifts?.surfaces.size && !document.body.classList.contains("drawer-open");
  for (const flake of snowflakes) {
    let landed = false;
    if (!stationary) {
      const previousX = flake.x;
      const previousY = flake.y;
      flake.phase += flake.phaseRate * delta;
      flake.y += flake.speed * (1 + Math.sin(flake.phase * .8) * (.08 + flake.depth * .1)) * delta;
      flake.x += (Math.sin(flake.phase) * flake.drift + wind * (.25 + flake.depth * 1.3)) * delta;
      if (flake.depth >= .42) flake.rotation += flake.rotationSpeed * delta;
      if (canDeposit) landed = snowDrifts.deposit(previousX, previousY, flake.y, flake.size, flake.x, null, null, flake.size * .25);
      if (landed) {
        flake.y = -flake.spriteSide;
        flake.x = Math.random() * width;
        continue;
      }
      if (flake.y > height + flake.size) { flake.y = -flake.size; flake.x = Math.random() * width; }
      if (flake.x > width + flake.spriteSide) flake.x = -flake.spriteSide;
      if (flake.x < -flake.spriteSide) flake.x = width + flake.spriteSide;
    }

    const edgeFade = stationary ? 1 : Math.max(0, Math.min(1, (flake.y + flake.size) / 28, (height + flake.size - flake.y) / 36));
    const halfSide = flake.spriteSide / 2;
    snowContext.globalAlpha = flake.alpha * edgeFade;
    if (flake.depth < .42) {
      snowContext.drawImage(flake.sprite, flake.x - halfSide, flake.y - halfSide, flake.spriteSide, flake.spriteSide);
    } else {
      snowContext.save();
      snowContext.translate(flake.x, flake.y);
      snowContext.rotate(flake.rotation + Math.sin(flake.phase) * .18);
      snowContext.drawImage(flake.sprite, -halfSide, -halfSide, flake.spriteSide, flake.spriteSide);
      snowContext.restore();
    }
  }
  snowContext.globalAlpha = 1;
  snowDrifts?.draw(stationary || document.body?.classList.contains("drawer-open") ? 0 : delta, wind);
}

function animateSnow(timestamp) {
  if (!isSnowEffectActive() || reducedMotion.matches || document.hidden) { snowFrame = 0; snowLastFrame = 0; return; }
  if (snowLastFrame && timestamp - snowLastFrame < 1000 / 60 - 1) {
    snowFrame = requestAnimationFrame(animateSnow);
    return;
  }
  const delta = snowLastFrame ? Math.min((timestamp - snowLastFrame) / 16.67, 2.5) : 1;
  snowLastFrame = timestamp;
  drawSnowflakes(delta);
  snowFrame = requestAnimationFrame(animateSnow);
}

function setSnowEffect(enabled) {
  globalThis.YunagiAtmosphere?.syncEffect();
  const canvas = $("#snowCanvas");
  if (!canvas) return;
  if (snowFrame) cancelAnimationFrame(snowFrame);
  snowFrame = 0;
  snowLastFrame = 0;
  if (!enabled) {
    canvas.classList.remove("is-active");
    snowDrifts?.clear();
    snowContext?.clearRect(0, 0, window.innerWidth, window.innerHeight);
    return;
  }
  canvas.classList.add("is-active");
  if (document.hidden) return;
  resizeSnowCanvas();
  if (reducedMotion.matches) drawSnowflakes(0, true);
  else snowFrame = requestAnimationFrame(animateSnow);
}

function initializeSnowEffect() {
  const canvas = $("#snowCanvas");
  snowContext = canvas?.getContext("2d", { alpha: true });
  snowDrifts = new SnowDrifts($("#snowDriftCanvas"));
  document.addEventListener("pointermove", event => {
    if (isSnowEffectActive() && settings.snowAccumulation && !reducedMotion.matches && !document.hidden && !document.body.classList.contains("drawer-open")) snowDrifts.brush(event.clientX, event.clientY, event.timeStamp);
  }, { passive: true });
  document.addEventListener("pointerleave", () => snowDrifts.forgetPointer());
  if (!snowContext) return;
  window.addEventListener("resize", () => {
    if (!isSnowEffectActive() || snowResizeFrame) return;
    snowResizeFrame = requestAnimationFrame(() => {
      snowResizeFrame = 0;
      if (isSnowEffectActive()) resizeSnowCanvas();
    });
  }, { passive: true });
  const onMotionPreferenceChange = () => { renderAppearance(); setSnowEffect(isSnowEffectActive()); };
  if (reducedMotion.addEventListener) reducedMotion.addEventListener("change", onMotionPreferenceChange);
  else reducedMotion.addListener(onMotionPreferenceChange);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (isSnowEffectActive() && !document.hidden && !snowflakes.length) setSnowEffect(true);
  }));
}

function toggleEngineMenu() {
  const existing = $(".engine-menu");
  if (existing) { existing.remove(); return; }
  const menu = el("div", "engine-menu glass glass-panel");
  menu.setAttribute("role", "listbox");
  for (const [key, engine] of Object.entries(ENGINES)) {
    const option = el("button", "", "");
    option.type = "button"; option.setAttribute("role", "option"); option.setAttribute("aria-selected", String(settings.engine === key));
    option.append(el("span", "", engine.mark), el("span", "", engine.label));
    if (settings.engine === key) option.append(el("span", "engine-check", "✓"));
    option.addEventListener("click", async () => { settings.engine = key; updateEngineButton(); await saveSettings(); menu.remove(); $("#searchInput").focus(); });
    menu.append(option);
  }
  $(".search-area").append(menu);
}

function startSearch(event) {
  event.preventDefault();
  if (globalThis.YunagiSearch?.submit()) return;
  const query = $("#searchInput").value.trim();
  if (!query) { $("#searchInput").focus(); return; }
  const engine = ENGINES[settings.engine] || ENGINES.google;
  location.href = `${engine.url}${encodeURIComponent(query)}`;
}

function setupEvents() {
  document.addEventListener("pointerdown", event => { if (!event.target.closest("#bookmarkMenu")) closeBookmarkMenu(); });
  $("#searchForm").addEventListener("submit", startSearch);
  $("#engineButton").addEventListener("click", toggleEngineMenu);
  $("#openGeneralSettings").addEventListener("click", () => openDrawer());
  $("#toggleLayoutEdit").addEventListener("click", () => toggleLayoutEditor());
  $("#finishLayoutEdit").addEventListener("click", () => toggleLayoutEditor(false));
  $("#cancelLayoutEdit").addEventListener("click", () => {
    if (layoutEditorSnapshot) Object.assign(settings, structuredClone(layoutEditorSnapshot));
    toggleLayoutEditor(false, { cancel: true });
  });
  $("#toggleEditorGrid").addEventListener("click", () => {
    const hidden = document.body.classList.toggle("editor-grid-hidden");
    $("#toggleEditorGrid").setAttribute("aria-pressed", String(!hidden));
  });
  $("#undoLayoutEdit").addEventListener("click", undoLayout);
  $("#resetWidgetLayout").addEventListener("click", () => {
    rememberLayout();
    settings.widgetLayout = JSON.parse(JSON.stringify(WIDGET_LAYOUT_DEFAULTS));
    settings.layoutMode = document.body.classList.contains("layout-editing") ? "custom" : "free";
    renderWidgetLayout();
    saveSettings();
  });
  let resizeFrame = 0;
  window.addEventListener("resize", () => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; if (!globalThis.YunagiLayouts?.resize()) renderWidgetLayout(); });
  }, { passive: true });
  $("#toggleFocusMode").addEventListener("click", () => toggleFocusMode());
  $("#closeFocusMode").addEventListener("click", () => toggleFocusMode(false));
  $("#taskForm").addEventListener("submit", addFocusTask);
  $("#focusNote").addEventListener("input", (event) => {
    settings.focusNote = event.target.value.slice(0, 240);
    clearTimeout(focusNoteSaveTimer);
    focusNoteSaveTimer = setTimeout(() => { focusNoteSaveTimer = 0; saveSettings(); }, 250);
  });
  $("#closeDrawer").addEventListener("click", closeDrawer);
  $("#drawerScrim").addEventListener("click", closeDrawer);
  $("#weatherPanel").addEventListener("cancel", (event) => { event.preventDefault(); toggleWeatherPanel(false); });
  $("#weatherPanel").addEventListener("click", (event) => {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) toggleWeatherPanel(false);
  });
  $(".weather-card").addEventListener("click", (event) => {
    if (document.body.classList.contains("layout-editing") || document.body.classList.contains("drawer-open")) return;
    if (event.detail > 1) return;
    toggleWeatherPanel();
  });
  document.addEventListener("click", (event) => {
    if (weatherPanelOpen && !event.target.closest("#weatherPanel") && !event.target.closest(".weather-card")) toggleWeatherPanel(false);
  });
  $("#bookmarkGrid").addEventListener("click", (event) => {
    const link = event.target.closest("[data-bookmark-index]");
    if (!link) return;
    if (document.body.classList.contains("layout-editing")) { event.preventDefault(); return; }
    if (!link.getAttribute("href")) { event.preventDefault(); openDrawer("bookmarks"); }
  });
  $("#bookmarkGrid").addEventListener("auxclick", (event) => {
    if (document.body.classList.contains("layout-editing")) event.preventDefault();
  });
  // Клик по подписи под поиском сразу меняет фразу.
  const caption = $("#searchCaption");
  caption.addEventListener("click", () => setCaptionText(pickCaptionIndex()));
  caption.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setCaptionText(pickCaptionIndex()); }
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".search-area") && $(".engine-menu")) $(".engine-menu").remove();
  });
  setupWidgetEditor();
  document.addEventListener("pointerdown", () => resetIdleTimer(true), { passive: true });
  document.addEventListener("wheel", () => resetIdleTimer(true), { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      flushPendingSave();
      clearTimeout(clockTickTimer);
      clearInterval(captionTimer);
      clearTimeout(idleTimer);
      idleTimer = 0;
      hideIdleClock();
      $("#wallpaperVideo").pause();
      if (snowFrame) cancelAnimationFrame(snowFrame);
      snowFrame = 0;
      snowLastFrame = 0;
      snowDrifts?.forgetPointer();
    } else {
      resetIdleTimer(true);
      updateClock();
      scheduleClockTick();
      scheduleCaptionRotation();
      updateTheme();
      scheduleWallpaperVideo();
      updateWeather();
      if (isSnowEffectActive() && !reducedMotion.matches && !snowFrame) snowFrame = requestAnimationFrame(animateSnow);
    }
  });
  window.addEventListener("pagehide", flushPendingSave);
  document.addEventListener("pointermove", (event) => {
    resetIdleTimer();
    if (settings.liteMode || !settings.parallaxEnabled || reducedMotion.matches || event.pointerType !== "mouse" || document.body.classList.contains("drawer-open")) return;
    if (parallaxFrame) return;
    const x = event.clientX;
    const y = event.clientY;
    parallaxFrame = requestAnimationFrame(() => {
      const offsetX = ((x / window.innerWidth) - 0.5) * -13;
      const offsetY = ((y / window.innerHeight) - 0.5) * -13;
      document.documentElement.style.setProperty("--parallax-x", `${offsetX.toFixed(1)}px`);
      document.documentElement.style.setProperty("--parallax-y", `${offsetY.toFixed(1)}px`);
      parallaxFrame = 0;
    });
  }, { passive: true });
  window.addEventListener("pointerleave", () => {
    document.documentElement.style.setProperty("--parallax-x", "0px");
    document.documentElement.style.setProperty("--parallax-y", "0px");
  });
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || globalThis.YunagiLayouts?.handlePreview(event)) return;
    if (globalThis.YunagiFeatures?.handleKey(event)) return;
    resetIdleTimer(true);
    const editingText = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
    if (document.body.classList.contains("layout-editing") && !editingText) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); undoLayout(); return; }
      const selected = $(".is-layout-selected");
      if (selected && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault(); rememberLayout();
        const cell = settings.widgetLayout[selected.dataset.layoutItem];
        const dx = event.key === "ArrowRight" ? LAYOUT_GRID_STEP : event.key === "ArrowLeft" ? -LAYOUT_GRID_STEP : 0;
        const dy = event.key === "ArrowDown" ? LAYOUT_GRID_STEP : event.key === "ArrowUp" ? -LAYOUT_GRID_STEP : 0;
        if (event.shiftKey) {
          cell.w = Math.max(1, Math.min(25 - cell.x, cell.w + dx));
          if (dy && !["bookmarks", "tools"].includes(selected.dataset.layoutItem)) {
            const canvas = $(".canvas");
            const style = getComputedStyle(canvas);
            const row = (canvas.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) / 12;
            const height = cell.h || selected.getBoundingClientRect().height / row;
            cell.h = Math.max(LAYOUT_GRID_STEP, Math.min(13 - cell.y, height + dy));
          }
        } else {
          cell.x = Math.max(1, Math.min(25-cell.w, cell.x + dx));
          cell.y = Math.max(1, Math.min(13-(cell.h || 1), cell.y + dy));
        }
        $("#editorSelection").textContent = layoutDescription(selected.dataset.layoutItem);
        renderWidgetLayout(); saveSettings(); return;
      }
    }
    if (event.key === "Tab" && document.body.classList.contains("drawer-open")) {
      const controls = [...$("#settingsDrawer").querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]')].filter((item) => !item.disabled && item.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    if (event.key === "Escape") {
      closeBookmarkMenu();
      const hadDrawer = document.body.classList.contains("drawer-open");
      toggleWeatherPanel(false);
      closeDrawer(); $(".engine-menu")?.remove();
      if (document.body.classList.contains("layout-editing")) toggleLayoutEditor(false);
      else if (!hadDrawer && document.body.classList.contains("focus-mode")) toggleFocusMode(false);
    }
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
      if (settings.hiddenWidgets?.includes("search")) return;
      event.preventDefault(); $("#searchInput").focus();
    }
    if ((event.ctrlKey || event.metaKey) && event.key === ",") { event.preventDefault(); openDrawer(); }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "f" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      toggleFocusMode();
    }
  });
}

async function initializeApp() {
  checkForUpdates(); // статус версии для метки GitHub — не ждём, пусть летит фоном
  await loadSettings();
  renderAppearance();
  revealWhenWallpaperReady();
  setupBookmarkDragAndDrop();
  renderBookmarks();
  updateEngineButton();
  startCaptionRotation();
  updateClock();
  updateWeather();
  $("#focusNote").value = settings.focusNote || "";
  renderFocusTasks();
  setupEvents();
  setupSettingsSync();
  await globalThis.YunagiFeatures?.init();
  globalThis.YunagiLayouts?.init();
  globalThis.YunagiSearch?.init();
  globalThis.Yunagi2048?.init();
  initializeSnowEffect();
  resetIdleTimer(true);
  scheduleClockTick();
  setInterval(() => {
    updateTheme();
    const shouldSnow = isSnowEffectActive();
    if ($("#snowCanvas").classList.contains("is-active") !== shouldSnow) setSnowEffect(shouldSnow);
  }, 60 * 1000);
  setInterval(() => { if (!document.hidden) updateWeather(); }, 10 * 60 * 1000);
}

async function init() {
  try { await initializeApp(); } catch (error) { reportInitializationError(error); }
}

function reportInitializationError(error) {
  console.error("yunagi: initialization failed", error);
  revealPage();
  showToast("Не удалось загрузить часть интерфейса. Попробуй открыть новую вкладку.");
}

init();
