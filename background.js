importScripts("tracker-core.js");
const TRACKER_ALARM = "yunagi-tracker-deadline";
const tracker = YunagiTracker.createStore(chrome.storage.local, write => navigator.locks.request("yunagi-tracker", write));
async function notifyCompletion(state) {
  const completed = state.lastCompletion;
  if (!completed) return;
  await navigator.locks.request("yunagi-tracker-notice", async () => {
    const stored = await chrome.storage.local.get("yunagiTrackerNotice");
    const notice = stored.yunagiTrackerNotice;
    if (notice === completed.id || notice?.id === completed.id || notice?.revision > state.revision) return;
    await chrome.storage.local.set({ yunagiTrackerNotice: { id: completed.id, revision: state.revision } });
    if (!completed.completed || !state.prefs.notify || !await chrome.permissions.contains({ permissions: ["notifications"] })) return;
    // Callback form also supports the declared Chrome 114 minimum (Promise form is 116+).
    await new Promise((resolve, reject) => {
      chrome.notifications.create("yunagi-session-" + completed.id, {
        type: "basic", iconUrl: chrome.runtime.getURL("assets/icon-128.png"),
        title: completed.phase === "work" ? "Сессия завершена" : "Перерыв завершён",
        message: completed.label + (completed.phase === "work" ? ". Можно отдохнуть." : ". Можно возвращаться к работе.")
      }, () => { const error = chrome.runtime.lastError; if (error) reject(Error(error.message)); else resolve(); });
    });
  });
}
async function syncTracker(command = { type: "sync" }) {
  const state = await tracker.request(command);
  if (state.timer?.status === "running" && state.timer.deadline) chrome.alarms.create(TRACKER_ALARM, { when: Math.max(Date.now() + 100, state.timer.deadline) });
  else await chrome.alarms.clear(TRACKER_ALARM);
  await notifyCompletion(state).catch(error => console.warn("yunagi notification:", error));
  return state;
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== "YUNAGI_TRACKER" || sender.id !== chrome.runtime.id) return;
  (async () => {
    try { respond({ ok: true, state: await syncTracker(message.command) }); }
    catch (error) { console.error("yunagi tracker:", error); respond({ ok: false, error: error.message || "Не удалось сохранить сессию." }); }
  })();
  return true;
});
chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === TRACKER_ALARM) syncTracker().catch(console.error); });
chrome.runtime.onStartup.addListener(() => { syncTracker().catch(console.error); });
chrome.runtime.onInstalled.addListener(() => { syncTracker().catch(console.error); });
// Alarms can disappear after a browser restart; reconstruct from the persisted deadline.
syncTracker().catch(console.error);
