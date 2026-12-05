/* Profile archives are written only on switching or a late write to an old profile. */
(() => {
  const initial = [{ id: "personal", name: "Личное" }, { id: "work", name: "Работа" }, { id: "study", name: "Учёба" }, { id: "rest", name: "Отдых" }];
  const key = id => `yunagiProfile:${id}`;
  const videoKey = id => `${key(id)}:video`;
  const foregroundKey = id => `${key(id)}:foreground`;
  const normalize = value => {
    const seen = new Set();
    const items = (Array.isArray(value) ? value : initial).filter(p => p && /^[\w-]{1,100}$/.test(p.id) && !seen.has(p.id) && seen.add(p.id)).slice(0, 8).map(p => ({ id: p.id, name: String(p.name || "Профиль").trim().slice(0, 32) || "Профиль" }));
    return items.length ? items : structuredClone(initial);
  };
  async function read(keys) {
    if (globalThis.chrome?.storage?.local) return chrome.storage.local.get(keys);
    const data = JSON.parse(localStorage.getItem("yunagi-settings") || "{}");
    return Object.fromEntries((typeof keys === "string" ? [keys] : keys).filter(k => Object.hasOwn(data, k)).map(k => [k, data[k]]));
  }
  async function write(patch) {
    if (globalThis.chrome?.storage?.local) return chrome.storage.local.set(patch);
    const data = JSON.parse(localStorage.getItem("yunagi-settings") || "{}");
    localStorage.setItem("yunagi-settings", JSON.stringify({ ...data, ...patch }));
  }
  function normalPart(data) {
    return Object.fromEntries(Object.entries(data).filter(([k]) => Object.hasOwn(DEFAULTS, k) && !["profiles", "activeProfileId", "customVideo", "customForeground"].includes(k)));
  }
  async function snapshot(id, includeMedia = false) {
    const names = includeMedia ? [key(id), videoKey(id), foregroundKey(id)] : [key(id)];
    const data = await read(names);
    return { ...(data[key(id)] || {}), ...(includeMedia ? { customVideo: data[videoKey(id)] || "", customForeground: data[foregroundKey(id)] || "" } : {}) };
  }
  async function persist(patch, sourceId, inactive, previous) {
    if (!inactive) return write(patch);
    const update = { [key(sourceId)]: { ...normalPart(previous), ...normalPart(patch) } };
    if (Object.hasOwn(patch, "customVideo")) update[videoKey(sourceId)] = patch.customVideo;
    if (Object.hasOwn(patch, "customForeground")) update[foregroundKey(sourceId)] = patch.customForeground;
    return write(update);
  }
  async function reload() {
    await loadSettings(); failedListBases.clear();
    closeBookmarkMenu(); refreshSettingsView(); updateWeather();
    if (document.body.classList.contains("drawer-open")) renderDrawer();
    globalThis.YunagiFeatures?.profileChanged();
    globalThis.Yunagi2048?.profileChanged();
  }
  async function change(action, value = {}) {
    if (document.body.classList.contains("layout-editing")) toggleLayoutEditor(false);
    flushPendingSave();
    if (!await saveSettings()) throw Error("Сначала сохрани изменения текущего профиля.");
    await withSettingsLock(async () => {
      const stored = await read(Object.keys(DEFAULTS));
      const profiles = normalize(stored.profiles);
      const activeId = stored.activeProfileId || "personal";
      const current = profiles.find(p => p.id === activeId) || profiles[0];
      if (action === "switch") {
        const target = profiles.find(p => p.id === value.id);
        if (!target) throw Error("Профиль уже удалён.");
        if (target.id === current.id) return;
        const next = normalizeImportedSettings({ ...await snapshot(target.id, true), profiles, activeProfileId: target.id });
        await write({ [key(current.id)]: normalPart(normalizeImportedSettings(stored)), [videoKey(current.id)]: stored.customVideo || "", [foregroundKey(current.id)]: stored.customForeground || "", ...next, profiles, activeProfileId: target.id });
      } else if (action === "create") {
        if (profiles.length >= 8) throw Error("Можно сохранить до 8 профилей.");
        const name = String(value.name || "").trim().slice(0, 32);
        if (!name) throw Error("Введи название профиля.");
        const id = newItemId();
        await write({ profiles: [...profiles, { id, name }], [key(id)]: normalPart(normalizeImportedSettings(stored)), [videoKey(id)]: stored.customVideo || "", [foregroundKey(id)]: stored.customForeground || "" });
      } else if (action === "rename") {
        const name = String(value.name || "").trim().slice(0, 32);
        if (!name) throw Error("Введи название профиля.");
        if (!profiles.some(p => p.id === value.id)) throw Error("Профиль уже удалён.");
        await write({ profiles: profiles.map(p => p.id === value.id ? { ...p, name } : p) });
      } else if (action === "delete") {
        if (value.id === current.id) throw Error("Сначала переключись на другой профиль.");
        const next = profiles.filter(p => p.id !== value.id);
        if (!next.length) throw Error("Нужно оставить хотя бы один профиль.");
        await write({ profiles: next });
        if (globalThis.chrome?.storage?.local) await chrome.storage.local.remove([key(value.id), videoKey(value.id), foregroundKey(value.id)]);
        else { const data = JSON.parse(localStorage.getItem("yunagi-settings") || "{}"); delete data[key(value.id)]; delete data[videoKey(value.id)]; delete data[foregroundKey(value.id)]; localStorage.setItem("yunagi-settings", JSON.stringify(data)); }
      }
    });
    await reload();
  }
  async function exportArchives(items = settings.profiles, activeId = settings.activeProfileId) {
    const profiles = normalize(items), result = [];
    for (const profile of profiles) if (profile.id !== activeId) result.push({ id: profile.id, settings: await snapshot(profile.id, true) });
    return result;
  }
  async function exportWorkspace() {
    return withSettingsLock(async () => {
      const current = normalizeImportedSettings(await read(Object.keys(DEFAULTS)));
      return { settings: current, profileArchives: await exportArchives(current.profiles, current.activeProfileId) };
    });
  }
  async function restore(source, archives, legacy = false) {
    await withSettingsLock(async () => {
      const stored = legacy ? await read(["profiles", "activeProfileId"]) : {};
      const next = normalizeImportedSettings(legacy ? { ...source, profiles: normalize(stored.profiles), activeProfileId: stored.activeProfileId } : source);
      const patch = { ...next };
      // Old single-profile files restore into the current profile and preserve every other archive.
      if (!legacy) for (const profile of next.profiles) {
        if (profile.id === next.activeProfileId) continue;
        const archive = (Array.isArray(archives) ? archives : []).find(a => a?.id === profile.id);
        const value = normalizeImportedSettings(archive?.settings);
        patch[key(profile.id)] = normalPart(value); patch[videoKey(profile.id)] = value.customVideo; patch[foregroundKey(profile.id)] = value.customForeground;
      }
      // Store all profile data together; a quota failure must not restore only half a backup.
      await write(patch);
    });
  }
  globalThis.YunagiProfiles = { initial, normalize, read, write, snapshot, persist, reload, change, exportArchives, exportWorkspace, restore };
})();
