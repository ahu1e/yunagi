/* Layout variants and recovery points contain geometry only, never media. */
(() => {
  const BUCKETS = { wide: "Широкое окно", medium: "Среднее окно", compact: "Узкое окно", short: "Невысокое окно" };
  const FIELDS = ["layoutMode", "widgetLayout", "widgetSizes", "hiddenWidgets"];
  const clone = value => structuredClone(value);
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const bounded = (value, min, max, fallback) => typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
  const bucketFor = (width, height) => width <= 700 ? "compact" : height <= 560 ? "short" : width <= 1200 ? "medium" : "wide";
  const capture = source => Object.fromEntries(FIELDS.map(key => [key, clone(source[key])]));

  function normalizeState(value, defaults) {
    const input = value && typeof value === "object" ? value : {};
    const widgetLayout = Object.fromEntries(Object.entries(defaults.widgetLayout).map(([key, fallback]) => {
      const saved = input.widgetLayout?.[key] || {};
      const x = bounded(saved.x, 1, 24, fallback.x), y = bounded(saved.y, 1, 12, fallback.y);
      return [key, { x, y, w: bounded(saved.w, 1, 25 - x, Math.min(fallback.w, 25 - x)), h: ["bookmarks", "tools"].includes(key) ? 0 : bounded(saved.h, 0, 13 - y, fallback.h) }];
    }));
    return {
      layoutMode: ["free", "stack", "custom"].includes(input.layoutMode) ? input.layoutMode : defaults.layoutMode,
      widgetLayout,
      widgetSizes: Object.fromEntries(Object.entries(defaults.widgetSizes).map(([key, fallback]) => [key, bounded(input.widgetSizes?.[key], 75, 140, fallback)])),
      hiddenWidgets: [...new Set((Array.isArray(input.hiddenWidgets) ? input.hiddenWidgets : defaults.hiddenWidgets).filter(key => Object.hasOwn(widgetLayout, key)))]
    };
  }
  function trimHistory(items) {
    const unique = new Map(items.map(item => [item.id, item]));
    return [...unique.values()].sort((a, b) => b.at - a.at || a.id.localeCompare(b.id)).slice(0, 24);
  }
  function normalize(value, defaults) {
    const input = value && typeof value === "object" ? value : {};
    const variants = {};
    for (const bucket of Object.keys(BUCKETS)) if (Object.hasOwn(input.variants || {}, bucket) && input.variants[bucket]?.widgetLayout) variants[bucket] = normalizeState(input.variants[bucket], defaults);
    const history = (Array.isArray(input.history) ? input.history : []).slice(0, 100).filter(item => item && /^[\w-]{1,100}$/.test(item.id) && Object.hasOwn(BUCKETS, item.bucket) && Number.isFinite(item.at) && item.at > 0 && item.at <= 8640000000000000 && item.state?.widgetLayout).map(item => ({
      id: item.id, at: item.at, bucket: item.bucket, label: String(item.label || "Сохранённый вариант").trim().slice(0, 48),
      viewport: { width: bounded(item.viewport?.width, 320, 16384, 1440), height: bounded(item.viewport?.height, 240, 16384, 900) },
      state: normalizeState(item.state, defaults)
    }));
    return { version: 1, base: input.base?.widgetLayout ? normalizeState(input.base, defaults) : null, variants, history: trimHistory(history) };
  }
  // Different window sizes can save concurrently without replacing one another.
  function merge(base, local, remote, defaults) {
    const before = normalize(base, defaults), ours = normalize(local, defaults), theirs = normalize(remote, defaults);
    const variants = {};
    for (const bucket of Object.keys(BUCKETS)) {
      const state = equal(ours.variants[bucket], before.variants[bucket]) ? theirs.variants[bucket] : ours.variants[bucket];
      if (state) variants[bucket] = clone(state);
    }
    return { version: 1, base: clone(theirs.base || ours.base), variants, history: trimHistory([...theirs.history, ...ours.history]) };
  }
  function addPoint(workspace, state, bucket, label, id, at, viewport, force = false) {
    const last = workspace.history.find(point => point.bucket === bucket);
    if (!force && last && equal(last.state, state)) return false;
    workspace.history = trimHistory([{ id, at: Math.max(at, (workspace.history[0]?.at || 0) + 1), bucket, label: label.slice(0, 48), viewport: clone(viewport), state: clone(state) }, ...workspace.history]);
    return true;
  }
  const core = { BUCKETS, FIELDS, bucketFor, capture, normalizeState, normalize, merge, addPoint };
  if (typeof module !== "undefined" && module.exports) { module.exports = core; return; }

  let activeBucket = null, activeProfile = null, ready = false, busy = false;
  let previewOrigin = null;
  const q = selector => document.querySelector(selector);
  const viewport = () => ({ width: innerWidth, height: innerHeight });
  const apply = state => { for (const key of FIELDS) settings[key] = clone(state[key]); };
  const rebase = () => { for (const key of FIELDS) savedSettings[key] = clone(settings[key]); };
  const workspace = () => settings.layoutWorkspace;
  function ensureWorkspace(base = capture(settings)) {
    if (!workspace().base) workspace().base = clone(base);
  }
  function updateLabel() {
    const label = `${BUCKETS[activeBucket]} · ${innerWidth} × ${innerHeight}`;
    if (q("#layoutWindowLabel")) q("#layoutWindowLabel").textContent = label;
    if (q("#openLayoutHistory")) q("#openLayoutHistory").title = `История раскладок · ${BUCKETS[activeBucket]}`;
  }
  function load() {
    if (activeProfile && activeProfile !== settings.activeProfileId) {
      if (document.body.classList.contains("layout-editing")) toggleLayoutEditor(false, { cancel: true });
      if (q("#layoutHistoryDialog")?.open) q("#layoutHistoryDialog").close();
    }
    activeBucket = bucketFor(innerWidth, innerHeight); activeProfile = settings.activeProfileId;
    settings.layoutWorkspace = normalize(settings.layoutWorkspace, DEFAULTS);
    const state = workspace().variants[activeBucket] || workspace().base;
    if (state) { apply(state); rebase(); }
    updateLabel();
  }
  function beforeSave() {
    if (!ready || activeProfile !== settings.activeProfileId) return;
    const changed = FIELDS.some(key => !equal(settings[key], savedSettings[key]));
    if (!workspace().base && !changed) return;
    ensureWorkspace(capture(savedSettings));
    workspace().variants[activeBucket] = capture(settings);
  }
  function settingsChanged(keys, preservePresentation = false) {
    if (!keys.some(key => key === "layoutWorkspace" || FIELDS.includes(key))) return;
    if (keys.includes("layoutWorkspace")) settings.layoutWorkspace = normalize(settings.layoutWorkspace, DEFAULTS);
    const state = workspace().variants[activeBucket] || workspace().base;
    if (state && !preservePresentation) { apply(state); rebase(); }
    if (q("#layoutHistoryDialog")?.open) renderHistory();
  }
  function checkpoint(label, force = false) {
    ensureWorkspace();
    const state = capture(settings);
    workspace().variants[activeBucket] = state;
    return addPoint(workspace(), state, activeBucket, label, newItemId(), Date.now(), viewport(), force);
  }
  function beginEdit() { checkpoint("До изменений"); globalThis.YunagiSearch?.close(); }
  function endEdit(cancelled) {
    setPreview(false);
    if (activeProfile !== settings.activeProfileId) return;
    if (cancelled) ensureWorkspace();
    else checkpoint("После изменений");
  }
  function resize() {
    if (!ready) return false;
    const next = bucketFor(innerWidth, innerHeight);
    updateLabel();
    if (next === activeBucket) return false;
    const editing = document.body.classList.contains("layout-editing");
    if (editing) toggleLayoutEditor(false);
    else if (workspace().base) saveSettings();
    activeBucket = next;
    const state = workspace().variants[next] || workspace().base;
    if (state) { apply(state); rebase(); }
    updateLabel();
    if (editing) toggleLayoutEditor(true);
    renderAppearance(); renderBookmarks();
    globalThis.YunagiSearch?.close();
    if (q("#layoutHistoryDialog")?.open) renderHistory();
    return true;
  }

  function setPreview(enabled) {
    const was = document.body.classList.contains("layout-preview");
    if (enabled === was) return;
    if (enabled) previewOrigin = document.activeElement;
    document.body.classList.toggle("layout-preview", enabled);
    q("#layoutEditBar").inert = enabled || !document.body.classList.contains("layout-editing");
    if (!enabled) {
      const origin = previewOrigin; previewOrigin = null;
      if (origin?.isConnected && document.body.classList.contains("layout-editing") && document.activeElement === document.body) origin.focus();
    }
  }
  function handlePreview(event) {
    if (event.code !== "Space" || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || !document.body.classList.contains("layout-editing") || document.body.classList.contains("layout-dragging") || q("dialog[open]")) return false;
    const target = event.target;
    if (target !== document.body && !target.closest?.(".layout-drag-handle")) return false;
    event.preventDefault(); setPreview(true); return true;
  }
  function renderHistory() {
    updateLabel();
    const list = q("#layoutHistoryList"); list.replaceChildren();
    const points = workspace().history.filter(point => point.bucket === activeBucket);
    q("#layoutHistoryEmpty").hidden = points.length > 0;
    for (const point of points) {
      const item = document.createElement("li"); item.className = "layout-history-item";
      const copy = document.createElement("div"), name = document.createElement("strong"), detail = document.createElement("span");
      name.textContent = point.label;
      detail.textContent = `${new Date(point.at).toLocaleString("ru", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${point.viewport.width} × ${point.viewport.height}`;
      copy.append(name, detail);
      const restore = document.createElement("button"); restore.type = "button"; restore.className = "drawer-button"; restore.textContent = "Вернуть"; restore.disabled = busy;
      restore.setAttribute("aria-label", `Вернуть раскладку ${point.label}`);
      restore.addEventListener("click", () => restorePoint(point.id));
      item.append(copy, restore); list.append(item);
    }
    q("#saveLayoutPoint").disabled = busy;
  }
  function openHistory() {
    renderHistory();
    const dialog = q("#layoutHistoryDialog");
    if (!dialog.open) dialog.showModal();
    q("#layoutHistoryTitle").focus();
  }
  function refreshLayout() { renderAppearance(); renderBookmarks(); }
  async function savePoint(event) {
    event.preventDefault(); if (busy) return;
    busy = true;
    const previous = clone(workspace()), profileId = settings.activeProfileId;
    checkpoint(q("#layoutPointName").value.trim() || "Мой вариант", true); renderHistory();
    try {
      if (!await saveSettings()) { if (settings.activeProfileId === profileId) settings.layoutWorkspace = previous; return; }
      if (settings.activeProfileId !== profileId) return;
      q("#layoutPointName").value = ""; showToast("Раскладка сохранена в истории");
    } finally { busy = false; renderHistory(); if (q("#layoutHistoryDialog").open) q("#layoutPointName").focus(); }
  }
  async function restorePoint(id) {
    if (busy) return;
    const point = workspace().history.find(item => item.id === id && item.bucket === activeBucket);
    if (!point) return;
    if (document.body.classList.contains("layout-editing")) toggleLayoutEditor(false);
    busy = true;
    const previous = { state: capture(settings), workspace: clone(workspace()) }, profileId = settings.activeProfileId;
    checkpoint("Перед восстановлением");
    apply(point.state); checkpoint(`Восстановлено: ${point.label}`); refreshLayout(); renderHistory();
    try {
      if (!await saveSettings()) {
        if (settings.activeProfileId === profileId) { apply(previous.state); settings.layoutWorkspace = previous.workspace; refreshLayout(); }
        return;
      }
      if (settings.activeProfileId !== profileId) return;
      q("#layoutHistoryDialog").close(); q("#toggleLayoutEdit").focus(); showToast("Раскладка восстановлена");
    } finally { busy = false; renderHistory(); }
  }
  function init() {
    ready = true; updateLabel();
    q("#openLayoutHistory").addEventListener("click", openHistory);
    q("#closeLayoutHistory").addEventListener("click", () => q("#layoutHistoryDialog").close());
    q("#saveLayoutPointForm").addEventListener("submit", savePoint);
    document.addEventListener("keyup", event => { if (event.code === "Space") setPreview(false); });
    window.addEventListener("blur", () => setPreview(false));
    document.addEventListener("visibilitychange", () => { if (document.hidden) setPreview(false); });
  }
  globalThis.YunagiLayouts = { ...core, init, load, beforeSave, settingsChanged, beginEdit, endEdit, resize, handlePreview, setPreview, openHistory };
})();
