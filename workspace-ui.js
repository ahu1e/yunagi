/* Profiles, command palette, tracker and sound controls; loaded before newtab.js. */
(() => {
  const q = selector => document.querySelector(selector);
  const qa = selector => [...document.querySelectorAll(selector)];
  const phaseNames = { work: "Работа", shortBreak: "Короткий перерыв", longBreak: "Длинный перерыв" };
  const modeNames = { pomodoro: "Помодоро", stopwatch: "Секундомер", countdown: "Обратный отсчёт", manual: "Вручную" };
  let ready = false, state = null, mode = "pomodoro", view = "timer", busy = false, pageNumber = 0, fallbackStore, trackerClient, ambient, paletteItems = [], connection = "preview";
  let lastCompletion = "", lastTimer = "";
  let notificationPermission = false;
  let profileMenuIndex = -1, profileTypeahead = "", profileTypeaheadAt = 0;
  const clock = ms => { const seconds = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(seconds / 3600); return (h ? String(h).padStart(2, "0") + ":" : "") + String(Math.floor(seconds / 60) % 60).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0"); };
  const duration = ms => { const minutes = Math.floor(ms / 60000); return minutes >= 60 ? `${Math.floor(minutes / 60)} ч ${minutes % 60} мин` : `${minutes} мин`; };
  const profile = () => settings.profiles.find(p => p.id === settings.activeProfileId) || settings.profiles[0];
  const node = (tag, className = "", text = "") => { const item = document.createElement(tag); item.className = className; item.textContent = text; return item; };
  const guarded = fn => async event => { try { await fn(event); } catch (error) { console.error("yunagi workspace:", error); showToast(error.message || "Не удалось выполнить действие."); } };
  const on = (id, name, fn) => q(id).addEventListener(name, guarded(fn));
  function option(value, text) { const item = node("option", "", text); item.value = value; return item; }
  function show(id) {
    if (!ready) return;
    for (const dialog of qa(".workspace-dialog[open]")) if (dialog.id !== id) dialog.close();
    if (document.body.classList.contains("drawer-open")) closeDrawer();
    toggleWeatherPanel(false);
    if (document.body.classList.contains("layout-editing")) toggleLayoutEditor(false);
    clearTimeout(idleTimer); idleTimer = 0; hideIdleClock();
    const dialog = q("#" + id);
    if (!dialog.open) dialog.showModal();
  }
  function accept(next, initial = false) {
    if (state && next.revision < state.revision) return;
    const old = state; state = YunagiTracker.normalize(next);
    if (!initial && state.lastCompletion?.id && state.lastCompletion.id !== lastCompletion && old?.timer) {
      showToast(state.lastCompletion.completed ? (state.lastCompletion.phase === "work" ? "Сессия завершена. Время отдохнуть." : "Перерыв завершён. Можно возвращаться к работе.") : "Сессия записана в историю.");
    }
    lastCompletion = state.lastCompletion?.id || "";
    if (state.timer) mode = state.timer.mode;
    if (lastTimer && !state.timer) q("#trackerPhaseChoice").value = state.nextPhase;
    lastTimer = state.timer?.id || "";
    if (ready) renderTracker();
  }
  async function request(command = { type: "sync" }) {
    const next = await trackerClient.request(command);
    accept(next); return next;
  }
  function connectionChanged(value) {
    connection = value;
    q("#trackerConnectionNotice").hidden = value !== "unavailable";
    q("#trackerReloadExtension").hidden = !globalThis.chrome?.tabs?.create;
    if (value === "unavailable") q("#trackerNotifyHelp").textContent = "Для фоновых уведомлений сначала перезапусти расширение.";
    else if (value === "connected") q("#trackerNotifyHelp").textContent = "Разрешение запрашивается только при включении. Chrome может задержать фоновое уведомление; во время сна компьютера оно придёт после пробуждения.";
    if (ready) renderTimerControls();
  }
  async function act(command) {
    if (busy) return;
    busy = true; renderTimerControls();
    try { return await request(command); }
    finally { busy = false; renderTimerControls(); }
  }
  function renderProfileSwitcher() {
    const select = q("#profileSwitcher"), value = settings.activeProfileId;
    select.replaceChildren(...settings.profiles.map(p => option(p.id, p.name)));
    select.value = value;
    const current = profile();
    q("#profileSwitcherName").textContent = current.name;
    q("#profileSwitcherButton").setAttribute("aria-label", `Активный профиль: ${current.name}`);
    closeProfileMenu();
    const menu = q("#profileMenu"); menu.replaceChildren();
    settings.profiles.forEach((p, index) => {
      const item = node("button", "profile-menu-option"); item.type = "button"; item.tabIndex = -1;
      item.id = `profile-option-${p.id}`; item.dataset.profileId = p.id;
      item.setAttribute("role", "option"); item.setAttribute("aria-selected", String(p.id === value));
      const check = node("span", "profile-menu-check", "✓"); check.setAttribute("aria-hidden", "true");
      item.append(node("span", "", p.name), check);
      item.addEventListener("pointerdown", event => event.preventDefault());
      item.addEventListener("pointermove", () => setProfileMenuIndex(index));
      item.addEventListener("click", guarded(() => switchProfile(p.id)));
      menu.append(item);
    });
  }
  function closeProfileMenu() {
    q("#profileMenu").hidden = true;
    const button = q("#profileSwitcherButton");
    button.setAttribute("aria-expanded", "false"); button.removeAttribute("aria-activedescendant");
    profileMenuIndex = -1; profileTypeahead = "";
  }
  function setProfileMenuIndex(index) {
    const items = qa("#profileMenu [role='option']");
    profileMenuIndex = Math.max(0, Math.min(items.length - 1, index));
    items.forEach((item, i) => item.classList.toggle("is-active", i === profileMenuIndex));
    const active = items[profileMenuIndex];
    if (active) {
      q("#profileSwitcherButton").setAttribute("aria-activedescendant", active.id);
      const menu = q("#profileMenu"), top = active.offsetTop, bottom = top + active.offsetHeight;
      if (top < menu.scrollTop) menu.scrollTop = top;
      else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
    }
  }
  function openProfileMenu(index = settings.profiles.findIndex(p => p.id === settings.activeProfileId)) {
    if (q("#profileSwitcher").disabled || q(".workspace-tool-controls").inert || document.body.classList.contains("layout-editing")) return;
    const menu = q("#profileMenu"), button = q("#profileSwitcherButton"), rect = button.getBoundingClientRect();
    const width = Math.min(Math.max(188, rect.width), innerWidth - 24);
    menu.style.setProperty("--profile-menu-width", `${width}px`);
    const above = rect.top - 20, below = innerHeight - rect.bottom - 20;
    const upwards = above > below;
    const available = Math.max(42, Math.min(360, upwards ? above : below));
    menu.style.setProperty("--profile-menu-height", `${available}px`);
    menu.hidden = false;
    const height = Math.min(menu.scrollHeight + 2, available);
    menu.style.left = `${Math.max(12, Math.min(rect.left, innerWidth - width - 12))}px`;
    menu.style.top = `${Math.max(12, upwards ? rect.top - 8 - height : rect.bottom + 8)}px`;
    button.setAttribute("aria-expanded", "true");
    setProfileMenuIndex(index);
  }
  async function switchProfile(id) {
    const select = q("#profileSwitcher"), button = q("#profileSwitcherButton");
    if (select.disabled) return;
    if (id === settings.activeProfileId) { closeProfileMenu(); return; }
    closeProfileMenu(); select.disabled = true;
    button.setAttribute("aria-disabled", "true"); button.setAttribute("aria-busy", "true");
    try { await YunagiProfiles.change("switch", { id }); }
    finally {
      select.disabled = false; button.removeAttribute("aria-disabled"); button.removeAttribute("aria-busy");
      renderProfileSwitcher();
    }
  }
  function profileMenuKey(event) {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const open = !q("#profileMenu").hidden;
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault(); event.stopPropagation();
      if (!open) openProfileMenu();
      const next = event.key === "Home" ? 0 : event.key === "End" ? settings.profiles.length - 1 : profileMenuIndex + (event.key === "ArrowDown" ? 1 : -1);
      setProfileMenuIndex(next); return;
    }
    if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); closeProfileMenu(); return; }
    if (event.key === "Tab") { closeProfileMenu(); return; }
    if (event.key === "Enter" || event.key === " ") {
      // Native button activation opens the menu; accepting an option is custom.
      if (open) { event.preventDefault(); event.stopPropagation(); qa("#profileMenu [role='option']")[profileMenuIndex]?.click(); }
      return;
    }
    if (event.key.length === 1 && /\S/u.test(event.key)) {
      event.preventDefault(); event.stopPropagation();
      const now = Date.now(); profileTypeahead = now - profileTypeaheadAt > 700 ? event.key : profileTypeahead + event.key; profileTypeaheadAt = now;
      if (!open) openProfileMenu();
      const index = settings.profiles.findIndex(p => p.name.toLocaleLowerCase("ru").startsWith(profileTypeahead.toLocaleLowerCase("ru")));
      if (index >= 0) setProfileMenuIndex(index);
    }
  }
  function renderProfiles() {
    const list = q("#profileList"); list.replaceChildren();
    for (const p of settings.profiles) {
      const current = p.id === settings.activeProfileId;
      const card = node("section", "profile-card" + (current ? " is-current" : ""));
      const top = node("div", "profile-card-top");
      const choose = node("button", "drawer-button", current ? "Активен" : "Открыть"); choose.type = "button"; choose.disabled = current;
      choose.setAttribute("aria-label", current ? `Активен профиль ${p.name}` : `Открыть профиль ${p.name}`);
      choose.addEventListener("click", guarded(async () => { choose.disabled = true; try { await YunagiProfiles.change("switch", { id: p.id }); } finally { choose.disabled = false; } }));
      top.append(node("strong", "", p.name), choose);
      const details = node("details"), summary = node("summary", "", "Название и удаление"), form = node("form", "workspace-form-row");
      const label = node("label", "workspace-field", "Название профиля"), input = document.createElement("input"); input.id = `profile-name-${p.id}`; input.value = p.name; input.maxLength = 32; input.required = true; label.htmlFor = input.id; label.append(input);
      const save = node("button", "drawer-button", "Сохранить название"); save.type = "submit";
      const remove = node("button", "workspace-link", "Удалить профиль"); remove.type = "button"; remove.disabled = current;
      form.addEventListener("submit", guarded(async event => { event.preventDefault(); await YunagiProfiles.change("rename", { id: p.id, name: input.value }); showToast("Название сохранено"); }));
      remove.addEventListener("click", guarded(async () => { if (confirm(`Удалить профиль «${p.name}» с его настройками и задачами? Записанные сессии останутся в истории.`)) { await YunagiProfiles.change("delete", { id: p.id }); showToast("Профиль удалён"); } }));
      form.append(label, save, remove); details.append(summary, form); card.append(top, details); list.append(card);
    }
    q("#createProfileForm button").disabled = settings.profiles.length >= 8;
  }
  function paletteCommands() {
    const commands = [
      { label: "Таймер и трекер", keywords: "timer tracker помодоро pomodoro", kind: "Инструмент", action: () => openTracker() },
      { label: "История раскладок", kind: "Инструмент", action: () => globalThis.YunagiLayouts?.openHistory() },
      { label: "Включить / выключить фокус", kind: "Режим", action: () => toggleFocusMode() },
      { label: "Фоновые звуки", kind: "Инструмент", action: () => openSounds() },
      { label: "2048 — сыграть партию", keywords: "игра game таймкиллер", kind: "Игра", action: () => globalThis.Yunagi2048?.open() },
      { label: "Профили — управление", kind: "Настройки", action: () => { renderProfiles(); show("profileDialog"); } },
      { label: "Добавить сайт в избранное", kind: "Действие", action: () => addBookmark() }
    ];
    for (const page of DRAWER_PAGES) commands.push({ label: `Настройки: ${page.label}`, kind: "Настройки", action: () => openDrawer(page.kind) });
    for (const p of settings.profiles) commands.push({ label: `Профиль: ${p.name}`, kind: "Профиль", action: () => YunagiProfiles.change("switch", { id: p.id }) });
    for (const bookmark of settings.bookmarks) { const url = normalizeBookmarkUrl(bookmark.url); if (url) commands.push({ label: bookmark.name, kind: "Сайт", href: url }); }
    for (const task of settings.focusTasks.filter(t => !t.done)) commands.push({ label: task.text, kind: "Задача", action: async () => { await openTracker(); if (!state?.timer) { q("#trackerTask").value = task.id; q("#trackerLabel").value = task.text; } else showToast("Сначала заверши текущую сессию, чтобы выбрать другую задачу."); } });
    return commands;
  }
  function renderPalette() {
    const query = q("#commandSearch").value.trim();
    paletteItems = paletteCommands().filter(item => item.label.toLocaleLowerCase("ru").includes(query.toLocaleLowerCase("ru"))).slice(0, 30);
    const task = /^(?:задача|task)\s+(.+)/i.exec(query);
    if (task) paletteItems.unshift({ label: `Добавить задачу: ${task[1]}`, kind: "Создать", action: async () => {
      if (settings.focusTasks.length >= 12) throw Error("В профиле уже 12 задач.");
      settings.focusTasks.push({ id: newItemId(), text: task[1].slice(0, 100), done: false }); renderFocusTasks();
      if (await saveSettings()) showToast("Задача добавлена");
    } });
    const list = q("#commandResults"); list.replaceChildren();
    paletteItems.forEach(item => {
      const li = node("li"), control = node(item.href ? "a" : "button", "command-result");
      if (item.href) control.href = item.href; else control.type = "button";
      control.append(node("span", "", item.label), node("small", "", item.kind));
      control.addEventListener("click", guarded(async () => { q("#commandDialog").close(); if (item.action) await item.action(); }));
      li.append(control); list.append(li);
    });
    if (!paletteItems.length) list.append(node("li", "workspace-help", "Ничего не найдено. Попробуй другое название."));
  }
  function openCommands() { q("#commandSearch").value = ""; renderPalette(); show("commandDialog"); q("#commandSearch").focus(); }
  async function openTracker() {
    try { if (!state) await request(); show("trackerDialog"); renderTracker(); }
    catch (error) { showToast(error.message || "Не удалось загрузить трекер. Попробуй ещё раз."); }
  }
  async function startSearchTimer(minutes) {
    if (!state) await request();
    if (state.timer) { await openTracker(); showToast("Сначала заверши текущий таймер"); return; }
    const profile = settings.profiles.find(item => item.id === settings.activeProfileId) || settings.profiles[0];
    await act({ type: "start", mode: "countdown", minutes, label: "Обратный отсчёт", profileId: profile.id, profileName: profile.name });
    await openTracker();
  }
  function openSounds() { renderAmbient(); show("ambientDialog"); }
  function renderAmbient() {
    if (!ambient) return;
    for (const button of qa("[data-sound]")) button.setAttribute("aria-pressed", String(button.dataset.sound === settings.ambientSound));
    q("#ambientVolume").value = settings.ambientVolume; q("#ambientVolumeValue").value = `${settings.ambientVolume}%`;
    q("#ambientSleep").value = String(settings.ambientSleepMinutes);
    q("#ambientPlay").textContent = ambient.playing ? "Выключить звук" : "Включить звук";
    q("#ambientStatus").textContent = ambient.playing ? `${YunagiAmbient.scenes[ambient.scene][0]}${ambient.endsAt ? " · до " + new Date(ambient.endsAt).toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" }) : " · без таймера"}` : "Сейчас тихо";
    q("#openSounds").setAttribute("aria-pressed", String(ambient.playing));
    q("#soundPill").textContent = ambient.playing ? YunagiAmbient.scenes[ambient.scene][0] : "Звуки";
  }
  function renderTaskOptions() {
    const select = q("#trackerTask"), value = state?.timer?.taskId || select.value;
    const tasks = settings.focusTasks.filter(t => !t.done);
    select.replaceChildren(option("", "Без привязки к задаче"), ...tasks.map(t => option(t.id, t.text)));
    if (value && !tasks.some(t => t.id === value) && state?.timer?.taskId === value) select.append(option(value, state.timer.label));
    select.value = value;
    q("#trackerProjects").replaceChildren(...[...new Set((state?.sessions || []).map(s => s.project).filter(Boolean))].map(p => option(p, p)));
  }
  function renderTimerControls() {
    if (!state) return;
    const t = state.timer, active = Boolean(t), running = t?.status === "running";
    for (const button of qa("[data-timer-mode]")) { button.setAttribute("aria-pressed", String(button.dataset.timerMode === mode)); button.disabled = active || busy; }
    for (const input of qa("#trackerTimerView > .tracker-fields input, #trackerTimerView > .tracker-fields select")) input.disabled = active;
    q("#trackerPhaseField").hidden = mode !== "pomodoro"; q("#trackerMinutesField").hidden = mode !== "countdown";
    q("#trackerStart").hidden = running; q("#trackerStart").textContent = t?.status === "paused" ? "Продолжить" : "Начать";
    q("#trackerPause").hidden = !running; q("#trackerFinish").hidden = !active; q("#trackerDiscard").hidden = !active;
    for (const button of qa(".tracker-actions button")) button.disabled = busy;
    q("#trackerNotify").disabled = connection === "unavailable" || !globalThis.chrome?.permissions?.request || busy;
    q("#trackerReloadExtension").disabled = busy;
  }
  function updateClockDisplay() {
    if (!state) return;
    const t = state.timer, phase = t?.phase || q("#trackerPhaseChoice").value || state.nextPhase;
    const total = t?.durationMs || (mode === "pomodoro" ? state.prefs[phase] * 60000 : Number(q("#trackerMinutes").value || 25) * 60000);
    const elapsed = YunagiTracker.elapsed(t), value = t ? (t.mode === "stopwatch" ? elapsed : Math.max(0, t.durationMs - elapsed)) : (mode === "stopwatch" ? 0 : total);
    q("#trackerDisplay").textContent = clock(value);
    const cycle = phase === "work" ? state.cycles % state.prefs.rounds + 1 : (state.cycles - 1 + state.prefs.rounds) % state.prefs.rounds + 1;
    q("#trackerPhase").textContent = `${t?.status === "paused" ? "Пауза · " : ""}${mode === "pomodoro" ? phaseNames[phase] + ` · цикл ${cycle} из ${state.prefs.rounds}` : modeNames[mode]}`;
    q("#trackerContext").textContent = t ? [t.profileName, t.project, t.label].filter(Boolean).join(" / ") : profile().name;
    q("#trackerProgress").value = t?.durationMs ? elapsed / t.durationMs : 0;
    q("#trackerPill").textContent = t ? `${t.status === "paused" ? "Ⅱ " : ""}${clock(value)}` : "Трекер";
    const focus = q("#focusOpenTracker"); if (focus) focus.textContent = t ? `◷ ${clock(value)}` : "◷ Таймер";
    document.title = t ? `${clock(value)} · ${t.label} — yunagi` : "yunagi";
  }
  let trackerInterval = 0;
  function syncTrackerInterval() {
    const active = !document.hidden && (state?.timer?.status === "running" ||
      (view === "stats" && q("#trackerDialog").open));
    if (active && !trackerInterval) trackerInterval = setInterval(tickTracker, 1000);
    if (!active && trackerInterval) {
      clearInterval(trackerInterval);
      trackerInterval = 0;
    }
  }
  function tickTracker() {
    if (document.hidden) return;
    const running = state?.timer?.status === "running";
    if (running) updateClockDisplay();
    if (view === "stats" && q("#trackerDialog").open &&
        (running || statsDate !== localDate(Date.now()) || chartWidth !== q("#trackerWeekChart").clientWidth)) {
      renderStatistics();
    }
    if (running && state.timer.deadline && Date.now() >= state.timer.deadline && !busy) request().catch(error => showToast(error.message));

  }

  function renderTracker() {
    syncTrackerInterval();
    if (!state) return;
    renderTaskOptions(); renderTimerControls(); updateClockDisplay();
    if (state.timer) { q("#trackerLabel").value = state.timer.label; q("#trackerProject").value = state.timer.project; q("#trackerPhaseChoice").value = state.timer.phase; }
    const preferences = [["#prefWork", "work"], ["#prefShort", "shortBreak"], ["#prefLong", "longBreak"], ["#prefRounds", "rounds"], ["#prefGoal", "dailyGoal"]];
    if (!q("#trackerPrefsForm").contains(document.activeElement)) for (const [selector, key] of preferences) q(selector).value = state.prefs[key];
    q("#trackerNotify").checked = state.prefs.notify && notificationPermission;
    if (view === "history") renderHistory();
    if (view === "stats" && q("#trackerDialog").open) renderStatistics();
    if (state.lastCompletion && !state.timer) q("#trackerNotice").textContent = `${state.lastCompletion.completed ? "Время завершилось" : "Сессия записана"}: ${state.lastCompletion.label}. ${state.nextPhase !== "work" ? "Можно начать перерыв." : "Можно начать новую сессию."}`;
    else q("#trackerNotice").textContent = "Сессия сохраняется при закрытии вкладки. Паузы не входят в рабочее время.";
  }
  function filteredSessions() {
    const query = q("#historySearch").value.trim().toLocaleLowerCase("ru"), date = q("#historyDate").value, all = q("#historyScope").value === "all";
    return state.sessions.filter(s => (all || s.profileId === settings.activeProfileId) && (!query || `${s.label} ${s.project} ${s.note}`.toLocaleLowerCase("ru").includes(query)) && (!date || localDate(s.startedAt) === date)).toSorted((a, b) => b.startedAt - a.startedAt);
  }
  function localDate(value) { const d = new Date(value); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
  function renderHistory() {
    const sessions = filteredSessions(), pages = Math.max(1, Math.ceil(sessions.length / 20)); pageNumber = Math.min(pageNumber, pages - 1);
    const list = q("#trackerHistory"); list.replaceChildren();
    for (const session of sessions.slice(pageNumber * 20, (pageNumber + 1) * 20)) {
      const row = node("li", "session-row"), content = node("div");
      content.append(node("strong", "", session.label), node("p", "workspace-help", [new Date(session.startedAt).toLocaleString("ru", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), session.profileName, session.project, session.phase !== "work" ? phaseNames[session.phase] : modeNames[session.mode]].filter(Boolean).join(" · ")));
      if (session.note) content.append(node("p", "workspace-help", session.note));
      const actions = node("div", "workspace-actions"), edit = node("button", "workspace-link", "Изменить"), remove = node("button", "workspace-link", "Удалить"); edit.type = remove.type = "button";
      edit.setAttribute("aria-label", `Изменить сессию ${session.label}`); remove.setAttribute("aria-label", `Удалить сессию ${session.label}`);
      edit.addEventListener("click", () => editSession(session));
      remove.addEventListener("click", guarded(async () => { if (confirm(`Удалить сессию «${session.label}» из истории?`)) await act({ type: "delete", id: session.id }); }));
      actions.append(edit, remove); row.append(content, node("span", "session-duration", clock(session.durationMs)), actions); list.append(row);
    }
    if (!sessions.length) list.append(node("li", "workspace-help", "Пока нет сессий. Запусти таймер или добавь время вручную."));
    q("#historyCount").textContent = `${sessions.length} сессий · ${pageNumber + 1} / ${pages}`;
    q("#historyPrev").disabled = pageNumber === 0; q("#historyNext").disabled = pageNumber >= pages - 1;
  }
  function editSession(session = null) {
    q("#sessionEditor").hidden = false; q("#sessionEditId").value = session?.id || "";
    q("#sessionEditorTitle").textContent = session ? "Изменить сессию" : "Добавить время вручную";
    q("#sessionLabel").value = session?.label || ""; q("#sessionProject").value = session?.project || ""; q("#sessionNote").value = session?.note || "";
    q("#sessionMinutes").value = session ? String(session.durationMs / 60000) : "25";
    q("#sessionStartField").hidden = Boolean(session); q("#sessionStart").required = !session;
    const start = new Date(Date.now() - 25 * 60000); q("#sessionStart").value = localDate(+start) + `T${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`;
    q("#sessionEditor").scrollIntoView({ block: "nearest" }); q("#sessionLabel").focus();
  }
  let statsDate, chartWidth;
  function renderStatistics() {
    const now = Date.now();
    const svg = q("#trackerWeekChart");
    chartWidth = svg.clientWidth;
    statsDate = localDate(now);
    const stats = YunagiTracker.statistics(state, now, q("#statsScope").value === "all" ? "" : settings.activeProfileId);
    q("#statsToday").textContent = duration(stats.todayMs); q("#statsWeek").textContent = duration(stats.weekMs); q("#statsTotal").textContent = duration(stats.totalMs);
    q("#dailyGoalProgress").max = state.prefs.dailyGoal; q("#dailyGoalProgress").value = stats.todayMs / 60000;
    q("#dailyGoalLabel").textContent = `Дневная цель: ${duration(stats.todayMs)} из ${duration(state.prefs.dailyGoal * 60000)}`;
    q("#statsPomodoros").textContent = `Завершено помодоро за всё время: ${stats.completed}. Перерывы не входят в статистику работы.`;
    svg.replaceChildren();
    const make = (tag, attributes, text) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attributes)) n.setAttribute(k, v); if (text !== undefined) n.textContent = text; svg.append(n); return n; };
    make("title", { id: "weekChartTitle" }, "Рабочее время за последние семь дней, в минутах");
    const max = Math.max(30, Math.ceil(Math.max(...stats.days.map(d => d.ms / 60000)) / 30) * 30);
    const font = Math.max(11, Math.round(11 * 560 / Math.max(280, chartWidth)));
    const left = Math.max(40, Math.ceil(String(max).length * font * .65 + 12)), step = (550 - left) / 7;
    for (const value of [0, max / 2, max]) {
      const y = 151 - value / max * 125;
      make("line", { x1: left, x2: 550, y1: y, y2: y, stroke: "#ffffff22", "stroke-width": 1 });
      make("text", { x: left - 10, y: y + font * .35, fill: "#ffffff99", "font-size": font, "text-anchor": "end" }, String(value));
    }
    stats.days.forEach((day, i) => {
      const height = day.ms / 60000 / max * 125, x = left + step * (i + .25);
      const rect = make("rect", { x, y: 151 - height, width: step / 2, height, rx: 5, fill: i === 6 ? "#d8e7e8" : "#a9bdc580" });
      const title = document.createElementNS("http://www.w3.org/2000/svg", "title"); title.textContent = `${new Date(day.start).toLocaleDateString("ru")}: ${duration(day.ms)}`; rect.append(title);
      make("text", { x: x + step / 4, y: 176, fill: "#ffffffaa", "font-size": font, "text-anchor": "middle" }, new Date(day.start).toLocaleDateString("ru", { weekday: "short" }));
    });
    const list = q("#trackerProjectStats"); list.replaceChildren();
    for (const [name, ms] of stats.projects) { const li = node("li"); li.append(node("span", "", name), node("span", "", duration(ms))); list.append(li); }
    if (!stats.projects.length) list.append(node("li", "workspace-help", "Здесь появятся проекты из твоих сессий."));
  }
  function download(content, type, filename) {
    const url = URL.createObjectURL(new Blob([content], { type })), link = document.createElement("a"); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function settingsChanged(keys) {
    if (!ready) return;
    if (keys.some(k => ["profiles", "activeProfileId"].includes(k))) {
      renderProfileSwitcher();
      if (q("#profileDialog").open) renderProfiles();
      if (state) renderTracker();
    }
    if (keys.includes("focusTasks")) renderTaskOptions();
    if (keys.includes("ambientVolume")) ambient.setVolume(settings.ambientVolume);
    if (keys.includes("ambientSound") && ambient.playing && ambient.scene !== settings.ambientSound) ambient.stop();
    if (keys.some(k => k.startsWith("ambient")) && q("#ambientDialog").open) renderAmbient();
  }
  function profileChanged() {
    if (!ready) return;
    ambient.stop(); renderProfileSwitcher(); renderProfiles(); renderAmbient(); renderTaskOptions();
    q("#trackerLabel").value = ""; q("#trackerProject").value = ""; q("#sessionEditor").hidden = true; pageNumber = 0; renderTracker();
  }
  function handleKey(event) {
    if (!ready) return false;
    if (!event.isComposing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault(); if (q("#commandDialog").open) q("#commandDialog").close(); else openCommands(); return true;
    }
    return Boolean(q(".workspace-dialog[open]"));
  }
  async function init() {
    if (ready) return;
    fallbackStore = YunagiTracker.createStore({ get: YunagiProfiles.read, set: YunagiProfiles.write }, write => navigator.locks?.request ? navigator.locks.request("yunagi-tracker", write) : write());
    trackerClient = YunagiTracker.createClient(fallbackStore, globalThis.chrome?.runtime, connectionChanged);
    ambient = new YunagiAmbient.AmbientAudio(() => { if (ready) renderAmbient(); });
    ready = true;
    for (const dialog of qa(".workspace-dialog")) dialog.addEventListener("close", () => resetIdleTimer(true));
    on("#manageProfiles", "click", () => { renderProfiles(); show("profileDialog"); });
    on("#profileSwitcher", "change", () => switchProfile(q("#profileSwitcher").value));
    on("#profileSwitcherButton", "click", () => { if (q("#profileMenu").hidden) openProfileMenu(); else closeProfileMenu(); });
    on("#profileSwitcherButton", "keydown", profileMenuKey);
    document.addEventListener("pointerdown", event => { if (!q("#profileMenu").contains(event.target) && !q("#profileSwitcherButton").contains(event.target)) closeProfileMenu(); });
    document.addEventListener("focusin", event => { if (!q("#profileMenu").contains(event.target) && event.target !== q("#profileSwitcherButton")) closeProfileMenu(); });
    window.addEventListener("resize", closeProfileMenu);
    window.addEventListener("blur", closeProfileMenu);
    on("#createProfileForm", "submit", async event => { event.preventDefault(); const name = q("#newProfileName").value; await YunagiProfiles.change("create", { name }); q("#newProfileName").value = ""; showToast("Копия профиля создана"); });
    on("#openCommands", "click", openCommands); on("#openTracker", "click", openTracker); on("#openSounds", "click", openSounds);
    on("#trackerReconnect", "click", () => request());
    on("#trackerReloadExtension", "click", async () => {
      flushPendingSave();
      if (!await saveSettings()) throw Error("Сначала сохрани изменения настроек.");
      await request();
      await chrome.tabs.create({ url: "chrome://extensions/?id=" + chrome.runtime.id });
    });
    on("#commandSearch", "input", renderPalette);
    on("#commandSearch", "keydown", event => { if (event.isComposing) return; if (event.key === "ArrowDown") { event.preventDefault(); q(".command-result")?.focus(); } if (event.key === "Enter" && paletteItems.length) { event.preventDefault(); q(".command-result")?.click(); } });
    on("#commandResults", "keydown", event => { if (!["ArrowUp", "ArrowDown"].includes(event.key)) return; const controls = qa(".command-result"), i = controls.indexOf(document.activeElement); event.preventDefault(); if (i === 0 && event.key === "ArrowUp") q("#commandSearch").focus(); else controls[Math.max(0, Math.min(controls.length - 1, i + (event.key === "ArrowDown" ? 1 : -1)))]?.focus(); });
    for (const [id, [label, description]] of Object.entries(YunagiAmbient.scenes)) {
      const button = node("button", "ambient-scene"); button.type = "button"; button.dataset.sound = id; button.append(node("strong", "", label), node("span", "", description));
      button.addEventListener("click", guarded(async () => { const playing = ambient.playing; settings.ambientSound = id; if (playing) await ambient.start(id, settings.ambientVolume, settings.ambientSleepMinutes); renderAmbient(); await saveSettings(); })); q("#ambientScenes").append(button);
    }
    on("#ambientPlay", "click", async () => { if (ambient.playing) ambient.stop(); else await ambient.start(settings.ambientSound, settings.ambientVolume, settings.ambientSleepMinutes); });
    on("#ambientVolume", "input", () => { settings.ambientVolume = Number(q("#ambientVolume").value); ambient.setVolume(settings.ambientVolume); q("#ambientVolumeValue").value = `${settings.ambientVolume}%`; scheduleSaveSettings(); });
    on("#ambientSleep", "change", async () => { settings.ambientSleepMinutes = Number(q("#ambientSleep").value); if (ambient.playing) ambient.setSleep(settings.ambientSleepMinutes); await saveSettings(); renderAmbient(); });
    for (const button of qa("[data-timer-mode]")) button.addEventListener("click", () => { if (state?.timer) return; mode = button.dataset.timerMode; renderTimerControls(); updateClockDisplay(); });
    for (const button of qa("[data-tracker-view]")) button.addEventListener("click", () => {
      view = button.dataset.trackerView;
      for (const tab of qa("[data-tracker-view]")) tab.setAttribute("aria-pressed", String(tab === button));
      q("#trackerTimerView").hidden = view !== "timer"; q("#trackerHistoryView").hidden = view !== "history"; q("#trackerStatsView").hidden = view !== "stats"; renderTracker();
    });
    on("#trackerStart", "click", async () => {
      if (state.timer?.status === "paused") return act({ type: "resume", timerId: state.timer.id });
      if (mode === "countdown" && !q("#trackerMinutes").reportValidity()) return;
      await act({ type: "start", mode, phase: q("#trackerPhaseChoice").value, minutes: Number(q("#trackerMinutes").value), label: q("#trackerLabel").value, project: q("#trackerProject").value, taskId: q("#trackerTask").value, profileId: profile().id, profileName: profile().name });
    });
    on("#trackerPause", "click", () => act({ type: "pause", timerId: state.timer?.id }));
    on("#trackerFinish", "click", () => act({ type: "finish", timerId: state.timer?.id }));
    on("#trackerDiscard", "click", () => { if (confirm("Сбросить текущую сессию без записи в историю?")) return act({ type: "discard", timerId: state.timer?.id }); });
    on("#trackerTask", "change", () => { const task = settings.focusTasks.find(t => t.id === q("#trackerTask").value); if (task) q("#trackerLabel").value = task.text; });
    on("#trackerMinutes", "input", updateClockDisplay); on("#trackerPhaseChoice", "change", updateClockDisplay);
    on("#trackerPrefsForm", "submit", async event => { event.preventDefault(); await act({ type: "prefs", prefs: { work: Number(q("#prefWork").value), shortBreak: Number(q("#prefShort").value), longBreak: Number(q("#prefLong").value), rounds: Number(q("#prefRounds").value), dailyGoal: Number(q("#prefGoal").value) } }); showToast("Длительности сохранены. Текущая сессия не изменена."); });
    on("#trackerNotify", "change", async event => {
      const enabled = event.target.checked;
      try {
        // Call request before the first await, preserving the checkbox's user gesture.
        notificationPermission = enabled ? await chrome.permissions.request({ permissions: ["notifications"] }) : notificationPermission;
        await act({ type: "prefs", prefs: { notify: enabled && notificationPermission } });
        if (enabled && !notificationPermission) showToast("Разрешение на уведомления не выдано.");
      } finally { renderTracker(); }
    });
    for (const id of ["#historySearch", "#historyDate", "#historyScope"]) on(id, id === "#historySearch" ? "input" : "change", () => { pageNumber = 0; renderHistory(); });
    on("#historyPrev", "click", () => { pageNumber = Math.max(0, pageNumber - 1); renderHistory(); }); on("#historyNext", "click", () => { pageNumber++; renderHistory(); });
    on("#statsScope", "change", renderStatistics); on("#addManualSession", "click", () => editSession()); on("#cancelSessionEdit", "click", () => { q("#sessionEditor").hidden = true; });
    on("#sessionEditor", "submit", async event => {
      event.preventDefault(); const id = q("#sessionEditId").value;
      await act({ type: id ? "edit" : "manual", id, label: q("#sessionLabel").value, project: q("#sessionProject").value, minutes: Number(q("#sessionMinutes").value), startedAt: new Date(q("#sessionStart").value).getTime(), note: q("#sessionNote").value, profileId: profile().id, profileName: profile().name });
      q("#sessionEditor").hidden = true; showToast("Сессия сохранена");
    });
    on("#exportTrackerCsv", "click", () => download(YunagiTracker.csv(filteredSessions()), "text/csv;charset=utf-8", `yunagi-sessions-${localDate(Date.now())}.csv`));
    globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => { if (area === "local" && changes[YunagiTracker.KEY]?.newValue) accept(changes[YunagiTracker.KEY].newValue); });
    window.addEventListener("storage", event => { if (event.key === "yunagi-settings") request().catch(error => showToast(error.message)); });
    on("#trackerDialog", "close", syncTrackerInterval);
    document.addEventListener("visibilitychange", syncTrackerInterval);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) request().catch(error => showToast(error.message)); });
    window.addEventListener("pagehide", () => ambient.stop());
    const focusButton = node("button", "focus-timer-shortcut", "◷ Таймер"); focusButton.id = "focusOpenTracker"; focusButton.type = "button"; focusButton.setAttribute("aria-label", "Открыть таймер в режиме фокуса"); focusButton.addEventListener("click", openTracker); q(".focus-topline").insertBefore(focusButton, q("#closeFocusMode"));
    renderProfileSwitcher(); renderAmbient();
    if (globalThis.chrome?.permissions?.contains) notificationPermission = await chrome.permissions.contains({ permissions: ["notifications"] });
    else q("#trackerNotifyHelp").textContent = "Системные уведомления доступны после установки расширения в Chrome.";
    const permissionChanged = async change => {
      if (!change.permissions?.includes("notifications")) return;
      notificationPermission = await chrome.permissions.contains({ permissions: ["notifications"] }); renderTracker();
    };
    globalThis.chrome?.permissions?.onAdded?.addListener(permissionChanged);
    globalThis.chrome?.permissions?.onRemoved?.addListener(permissionChanged);
    try {
      const initial = await trackerClient.request();
      accept(initial, true); q("#trackerPhaseChoice").value = state.nextPhase; renderTracker();
    } catch (error) {
      console.warn("yunagi tracker initialization:", error); showToast("Не удалось загрузить трекер. Нажми «Трекер», чтобы повторить.");
    }
  }
  globalThis.YunagiFeatures = { init, handleKey, settingsChanged, profileChanged, request, openTracker, openCommands, openSounds, paletteCommands, startSearchTimer, get ambient() { return ambient; }, get state() { return state; } };
})();
