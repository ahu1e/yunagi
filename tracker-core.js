/* Persistent, DOM-free time tracking shared by the page and MV3 worker. */
(() => {
  const KEY = "yunagiTracker";
  const MINUTE = 60000;
  const text = (value, max = 120) => String(value ?? "").trim().slice(0, max);
  const date = value => Number.isFinite(value) && Math.abs(value) <= 8640000000000000;
  const bounded = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
  const uid = () => crypto.randomUUID();
  const defaults = { work: 25, shortBreak: 5, longBreak: 15, rounds: 4, dailyGoal: 120, notify: false };
  function preferences(input = {}) {
    if (!input || typeof input !== "object") input = {};
    return { work: bounded(input.work, 1, 180, 25), shortBreak: bounded(input.shortBreak, 1, 60, 5), longBreak: bounded(input.longBreak, 1, 120, 15), rounds: Math.round(bounded(input.rounds, 2, 12, 4)), dailyGoal: bounded(input.dailyGoal, 15, 720, 120), notify: input.notify === true };
  }
  function normalize(input = {}) {
    if (!input || typeof input !== "object") input = {};
    const state = { version: 1, revision: Math.max(0, Number(input.revision) || 0), prefs: preferences(input.prefs), cycles: Math.max(0, Number(input.cycles) || 0), nextPhase: ["shortBreak", "longBreak"].includes(input.nextPhase) ? input.nextPhase : "work", timer: null, sessions: [], lastCompletion: input.lastCompletion || null };
    const seen = new Set();
    for (const entry of Array.isArray(input.sessions) ? input.sessions : []) {
      if (!entry || typeof entry.id !== "string" || entry.id.length > 100 || seen.has(entry.id) || !["pomodoro", "countdown", "stopwatch", "manual"].includes(entry.mode) || !date(entry.startedAt) || !date(entry.endedAt) || entry.endedAt < entry.startedAt || !Number.isFinite(entry.durationMs) || entry.durationMs <= 0 || entry.durationMs > entry.endedAt - entry.startedAt + 1) continue;
      seen.add(entry.id);
      state.sessions.push({ ...entry, label: text(entry.label) || "Без названия", project: text(entry.project, 60), note: text(entry.note, 500), profileId: text(entry.profileId, 100), profileName: text(entry.profileName, 32), phase: ["shortBreak", "longBreak"].includes(entry.phase) ? entry.phase : "work", segments: cleanSegments(entry.segments) });
    }
    const t = input.timer;
    if (t && typeof t.id === "string" && ["pomodoro", "countdown", "stopwatch"].includes(t.mode) && ["running", "paused"].includes(t.status) && Number.isFinite(t.startedAt) && Number.isFinite(t.elapsedMs) && Number.isFinite(t.runStartedAt)) {
      state.timer = { ...t, elapsedMs: Math.max(0, t.elapsedMs), durationMs: t.mode === "stopwatch" ? 0 : bounded(t.durationMs, MINUTE, 1440 * MINUTE, 25 * MINUTE), deadline: Number(t.deadline) || 0, label: text(t.label) || "Без названия", project: text(t.project, 60), segments: cleanSegments(t.segments) };
    }
    return state;
  }
  function cleanSegments(value) {
    return (Array.isArray(value) ? value : []).filter(s => s && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end >= s.start).map(s => ({ start: s.start, end: s.end }));
  }
  function elapsed(timer, now = Date.now()) {
    if (!timer) return 0;
    const value = timer.elapsedMs + (timer.status === "running" ? Math.max(0, now - timer.runStartedAt) : 0);
    return timer.durationMs ? Math.min(timer.durationMs, value) : value;
  }
  function closeSegment(timer, now) {
    if (timer.status !== "running") return;
    const end = timer.deadline ? Math.min(now, timer.deadline) : now;
    if (end > timer.runStartedAt) timer.segments.push({ start: timer.runStartedAt, end });
    timer.elapsedMs = elapsed(timer, end);
    timer.runStartedAt = end;
  }
  function finish(state, now, completed) {
    const timer = state.timer;
    if (!timer) return;
    closeSegment(timer, now);
    const durationMs = elapsed(timer, now);
    if (durationMs > 0 && !state.sessions.some(s => s.id === timer.id)) {
      state.sessions.push({ id: timer.id, mode: timer.mode, phase: timer.phase, label: timer.label, project: timer.project, taskId: timer.taskId, profileId: timer.profileId, profileName: timer.profileName, startedAt: timer.startedAt, endedAt: now, durationMs, segments: timer.segments, completed, note: "" });
    }
    if (completed && timer.mode === "pomodoro") {
      if (timer.phase === "work") { state.cycles++; state.nextPhase = state.cycles % state.prefs.rounds === 0 ? "longBreak" : "shortBreak"; }
      else state.nextPhase = "work";
    }
    state.lastCompletion = { id: timer.id, at: now, label: timer.label, completed, phase: timer.phase };
    state.timer = null;
  }
  function reconcile(state, now = Date.now()) {
    if (state.timer?.status === "running" && state.timer.deadline && now >= state.timer.deadline) finish(state, state.timer.deadline, true);
    return state;
  }
  function reduce(input, command = {}, now = Date.now()) {
    if (!command || typeof command !== "object") command = {};
    const state = reconcile(normalize(input), now);
    const t = state.timer;
    if (command.timerId && command.timerId !== t?.id) return state;
    switch (command.type) {
      case "start": {
        if (t) throw Error("Сначала заверши или сбрось текущую сессию.");
        const mode = ["pomodoro", "countdown", "stopwatch"].includes(command.mode) ? command.mode : "pomodoro";
        const phase = mode === "pomodoro" ? (["work", "shortBreak", "longBreak"].includes(command.phase) ? command.phase : state.nextPhase) : "work";
        const durationMs = mode === "stopwatch" ? 0 : (mode === "pomodoro" ? state.prefs[phase] : bounded(command.minutes, 1, 1440, 25)) * MINUTE;
        state.timer = { id: uid(), mode, phase, status: "running", durationMs, elapsedMs: 0, startedAt: now, runStartedAt: now, deadline: durationMs ? now + durationMs : 0, label: text(command.label) || (phase === "work" ? "Без названия" : "Перерыв"), project: text(command.project, 60), profileId: text(command.profileId, 100), profileName: text(command.profileName, 32), taskId: text(command.taskId, 100), segments: [] };
        break;
      }
      case "pause": if (t?.status === "running") { closeSegment(t, now); t.status = "paused"; t.deadline = 0; } break;
      case "resume": if (t?.status === "paused") { t.status = "running"; t.runStartedAt = now; t.deadline = t.durationMs ? now + t.durationMs - t.elapsedMs : 0; } break;
      case "finish": if (t) finish(state, now, false); break;
      case "discard": state.timer = null; break;
      case "prefs": state.prefs = preferences({ ...state.prefs, ...command.prefs }); break;
      case "delete": state.sessions = state.sessions.filter(s => s.id !== command.id); break;
      case "edit": {
        const entry = state.sessions.find(s => s.id === command.id);
        if (!entry) throw Error("Сессия уже удалена.");
        entry.label = text(command.label) || "Без названия"; entry.project = text(command.project, 60); entry.note = text(command.note, 500);
        const durationMs = Number(command.minutes) * MINUTE;
        if (!Number.isFinite(durationMs) || durationMs < 1 || durationMs > 1440 * MINUTE) throw Error("Укажи положительную длительность не больше 24 часов.");
        if (Math.abs(entry.durationMs - durationMs) > 1) { entry.durationMs = durationMs; entry.startedAt = entry.endedAt - durationMs; entry.segments = [{ start: entry.startedAt, end: entry.endedAt }]; entry.manual = true; }
        break;
      }
      case "manual": {
        const start = Number(command.startedAt), durationMs = Number(command.minutes) * MINUTE;
        if (!Number.isFinite(start) || !Number.isFinite(durationMs) || durationMs < MINUTE || durationMs > 1440 * MINUTE || start + durationMs > now + 1000) throw Error("Проверь время: сессия от 1 минуты до 24 часов должна завершаться в прошлом.");
        state.sessions.push({ id: uid(), mode: "manual", phase: "work", profileId: text(command.profileId, 100), profileName: text(command.profileName, 32), label: text(command.label) || "Без названия", project: text(command.project, 60), note: text(command.note, 500), startedAt: start, endedAt: start + durationMs, durationMs, segments: [{ start, end: start + durationMs }], completed: false, manual: true });
        break;
      }
      case "import": {
        const incoming = normalize(command.state);
        // Import the journal without replacing a running session in another tab.
        const ids = new Set(state.sessions.map(s => s.id));
        state.sessions.push(...incoming.sessions.filter(s => !ids.has(s.id)));
        state.prefs = incoming.prefs;
        break;
      }
    }
    return state;
  }
  function dayStart(value) { const d = new Date(value); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function statistics(state, now = Date.now(), profileId = "") {
    // Compute local midnights once, including tomorrow (days can span 23 or 25 hours).
    const today = dayStart(now);
    const boundaries = Array.from({ length: 8 }, (_, i) => {
      const d = new Date(today);
      return d.setDate(d.getDate() - 6 + i);
    });
    const days = boundaries.slice(0, 7).map(start => ({ start, ms: 0 }));
    const projects = new Map();
    let totalMs = 0, todayMs = 0, completed = 0;
    let entries = state.sessions;
    if (state.timer) {
      const timer = structuredClone(state.timer); closeSegment(timer, now);
      entries = [...entries, { ...timer, durationMs: elapsed(timer, now), endedAt: now, completed: false }];
    }
    for (const entry of entries) {
      if (entry.phase !== "work" || (profileId && entry.profileId !== profileId)) continue;
      totalMs += entry.durationMs;
      if (entry.completed && entry.mode === "pomodoro") completed++;
      const parts = entry.segments?.length ? entry.segments : [{ start: entry.endedAt - entry.durationMs, end: entry.endedAt }];
      for (const part of parts) {
        if (part.end <= boundaries[0] || part.start >= boundaries[7]) continue;
        for (let i = 0; i < days.length && part.end > boundaries[i]; i++) {
          if (part.start >= boundaries[i + 1]) continue;
          const ms = Math.max(0, Math.min(part.end, boundaries[i + 1]) - Math.max(part.start, boundaries[i]));
          days[i].ms += ms;
          if (i === 6) todayMs += ms;
          if (ms) { const project = entry.project || "Без проекта"; projects.set(project, (projects.get(project) || 0) + ms); }
        }
      }
    }
    return { days, todayMs, weekMs: days.reduce((sum, day) => sum + day.ms, 0), totalMs, completed, projects: [...projects].sort((a, b) => b[1] - a[1]) };
  }
  function csv(sessions) {
    const cell = value => { let s = String(value ?? ""); if (/^\s*[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replaceAll('"', '""') + '"'; };
    return "\uFEFF" + [["Начало", "Конец", "Секунды", "Режим", "Фаза", "Профиль", "Проект", "Задача", "Заметка"], ...sessions.map(s => [new Date(s.startedAt).toISOString(), new Date(s.endedAt).toISOString(), Math.round(s.durationMs / 1000), s.mode, s.phase, s.profileName, s.project, s.label, s.note])].map(row => row.map(cell).join(",")).join("\r\n");
  }
  function createStore(storage, lock = fn => fn(), now = () => Date.now()) {
    let queue = Promise.resolve();
    return { request(command = { type: "sync" }) {
      const operation = async () => lock(async () => {
        const input = (await storage.get(KEY))[KEY] || {};
        const next = reduce(input, command, now());
        if (JSON.stringify(input) !== JSON.stringify(next)) { next.revision = (Number(input.revision) || 0) + 1; await storage.set({ [KEY]: next }); }
        return next;
      });
      const result = queue.then(operation, operation); queue = result.catch(() => {}); return result;
    } };
  }
  function createClient(store, runtime, onConnection = () => {}) {
    let connection;
    const report = value => { if (connection !== value) { connection = value; onConnection(value); } };
    return { async request(command = { type: "sync" }) {
      if (!runtime?.id || !runtime.sendMessage) { report("preview"); return store.request(command); }
      // An unpacked page can read new scripts while Chrome still holds the old manifest.
      if (runtime.getManifest && !runtime.getManifest().background?.service_worker) { report("unavailable"); return store.request(command); }
      let reply;
      try { reply = await runtime.sendMessage({ type: "YUNAGI_TRACKER", command }); }
      catch (error) {
        // This exact error means no listener received the command. Other failures may have committed.
        if (!/Could not establish connection\. Receiving end does not exist\.?/i.test(error?.message || "")) throw error;
        report("unavailable"); return store.request(command);
      }
      if (!reply?.ok || !reply.state) throw Error(reply?.error || "Не удалось получить состояние таймера. Открой трекер ещё раз.");
      report("connected"); return reply.state;
    } };
  }
  const api = { KEY, MINUTE, defaults, preferences, normalize, elapsed, reduce, reconcile, statistics, csv, createStore, createClient };
  globalThis.YunagiTracker = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
