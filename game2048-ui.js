/* Modal presentation only; rules and random tile generation live in game2048-core.js. */
(() => {
  const q = selector => document.querySelector(selector);
  const core = () => globalThis.Yunagi2048Core;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const names = { left: "влево", right: "вправо", up: "вверх", down: "вниз" };
  const keyDirections = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down", ф: "left", в: "right", ц: "up", ы: "down" };
  const animations = new Set();
  let initialized = false, busy = false, revision = 0, queued = [], gesture = null;
  const current = () => core().normalize(settings.game2048);
  const terminal = state => !state.continued && state.board.some(value => value >= 2048) ? "won" : core().canMove(state.board) ? "playing" : "over";
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const announce = text => { q("#game2048Status").textContent = text; };

  function setBusy(value) {
    busy = value;
    q("#game2048Dialog").dataset.busy = String(value);
    q("#game2048Undo").disabled = value || !current().undo;
    for (const selector of ["#game2048New", "#game2048Retry", "#game2048Continue"]) q(selector).disabled = value;
  }
  function cancelAnimations() {
    for (const animation of animations) animation.cancel();
    animations.clear();
  }
  function animate(element, frames, options) {
    if (motion.matches || !element?.animate || !q("#game2048Dialog").open) return Promise.resolve();
    const animation = element.animate(frames, options);
    animations.add(animation);
    return animation.finished.catch(() => {}).finally(() => animations.delete(animation));
  }
  function renderScores(state) {
    for (const [id, value] of [["Score", state.score], ["Best", state.best]]) {
      const output = q("#game2048" + id);
      output.textContent = value.toLocaleString("ru-RU"); output.title = String(value);
    }
  }
  function tile(value, index) {
    const element = document.createElement("div"); element.className = "game2048-tile";
    element.dataset.index = String(index); element.dataset.value = String(value);
    element.dataset.digits = value >= 100000 ? "many" : String(String(value).length);
    if (value > 2048) element.classList.add("is-super");
    element.style.setProperty("--tile-x", String(index % 4));
    element.style.setProperty("--tile-y", String(Math.floor(index / 4)));
    element.textContent = String(value);
    return element;
  }
  function render() {
    if (!initialized) return;
    cancelAnimations();
    const state = current(), board = q("#game2048Board"), status = terminal(state);
    renderScores(state);
    const tiles = q("#game2048Tiles"); tiles.replaceChildren();
    state.board.forEach((value, index) => { if (value) tiles.append(tile(value, index)); });
    q("#game2048BoardSummary").textContent = Array.from({ length: 4 }, (_, row) => `Ряд ${row + 1}: ${state.board.slice(row * 4, row * 4 + 4).map(value => value || "пусто").join(", ")}.`).join(" ");
    board.dataset.state = status;
    const overlay = q("#game2048Overlay"), wasFocused = overlay.contains(document.activeElement);
    overlay.hidden = status === "playing";
    q("#game2048Continue").hidden = status !== "won";
    q("#game2048OverlayMark").textContent = status === "won" ? "2048" : "ХОРОШАЯ ПАРТИЯ";
    q("#game2048OverlayTitle").textContent = status === "won" ? "Вот и 2048." : "Ходы закончились.";
    q("#game2048OverlayText").textContent = status === "won" ? "Можно остановиться на красивом. А можно продолжить." : "Попробуй другой путь — или вернись на один ход назад.";
    q("#game2048Retry").textContent = status === "won" ? "Ещё партия" : "Попробовать ещё";
    q("#game2048Undo").disabled = busy || !state.undo;
    if (wasFocused && overlay.hidden && q("#game2048Dialog").open) board.focus();
  }
  function popTiles(indices, merged = []) {
    if (motion.matches) return;
    for (const index of new Set([...indices, ...merged])) {
      const element = q(`#game2048Tiles [data-index="${index}"]`);
      if (!element) continue;
      const merge = merged.includes(index);
      animate(element, merge ? [{ transform: "scale(1)" }, { transform: "scale(1.12)", offset: .45 }, { transform: "scale(1)" }]
        : [{ transform: "scale(.72)", opacity: .3 }, { transform: "scale(1)", opacity: 1 }], { duration: merge ? 165 : 140, easing: "cubic-bezier(.2,.7,.25,1)" });
    }
  }
  async function slide(result) {
    if (motion.matches) return;
    const layer = q("#game2048Tiles"), gap = parseFloat(getComputedStyle(q("#game2048Board")).getPropertyValue("--game-gap")) || 10;
    const step = (layer.clientWidth + gap) / 4;
    const pending = [];
    for (const move of result.motions) {
      if (move.from === move.to) continue;
      const element = q(`#game2048Tiles [data-index="${move.from}"]`);
      if (!element) continue;
      const dx = (move.to % 4 - move.from % 4) * step, dy = (Math.floor(move.to / 4) - Math.floor(move.from / 4)) * step;
      pending.push(animate(element, [{ transform: "translate(0px, 0px)" }, { transform: `translate(${dx}px, ${dy}px)` }], { duration: 125, easing: "cubic-bezier(.2,.72,.25,1)", fill: "forwards" }));
    }
    await Promise.all(pending);
  }
  async function commit(next, options = {}) {
    if (busy) return false;
    cancelAnimations();
    const before = current(), sourceProfile = settings.activeProfileId, token = ++revision;
    const proposed = core().normalize(next);
    setBusy(true);
    settings.game2048 = proposed;
    let saved = false;
    try {
      const movement = options.result ? slide(options.result) : Promise.resolve();
      if (!options.result) render();
      else renderScores(proposed);
      const write = saveSettings();
      saved = await write;
      await movement;
      if (token !== revision || sourceProfile !== settings.activeProfileId) return saved;
      if (!saved) {
        queued = [];
        if (same(settings.game2048, proposed)) settings.game2048 = before;
        render(); announce("Не удалось сохранить партию. Ход отменён.");
        return false;
      }
      render();
      if (options.result) popTiles(options.result.spawned ? [options.result.spawned.index] : [], options.result.merged);
      else if (options.fresh) popTiles(current().board.flatMap((value, index) => value ? [index] : []));
      if (q("#game2048Dialog").open) {
        const state = current(), end = terminal(state);
        if (end !== "playing") queued = [];
        announce(end === "won" ? "Ты собрал 2048. Можно продолжить игру." : end === "over" ? `Ходы закончились. Счёт ${state.score}.` : options.message || `Счёт ${state.score}.`);
        if (end !== "playing" && options.result) q(end === "won" ? "#game2048Continue" : "#game2048Retry").focus();
      }
      return true;
    } catch (error) {
      if (token === revision && sourceProfile === settings.activeProfileId) {
        queued = [];
        if (same(settings.game2048, proposed)) settings.game2048 = before;
        render(); announce("Не удалось сохранить партию. Попробуй ещё раз.");
      }
      console.warn("yunagi 2048:", error);
      return false;
    } finally {
      if (token === revision) {
        setBusy(false);
        const direction = queued.shift();
        if (direction && q("#game2048Dialog").open) move(direction);
      }
    }
  }
  async function move(direction) {
    if (!q("#game2048Dialog").open || !Object.hasOwn(names, direction)) return;
    if (busy) { if (queued.length < 4) queued.push(direction); return; }
    const state = current();
    if (terminal(state) !== "playing") { render(); return; }
    const result = core().move(state, direction);
    if (!result.moved) {
      if (result.over) { render(); announce("Ходы закончились. Можно начать новую игру."); }
      return;
    }
    const gained = result.state.score - state.score;
    await commit(result.state, { result, message: `Ход ${names[direction]}. Счёт ${result.state.score}${gained ? `. Плюс ${gained}` : ""}.` });
  }
  async function newGame() {
    if (busy) return;
    queued = [];
    await commit(core().newGame(current().best), { fresh: true, message: "Новая партия. Две плитки, много возможностей." });
    if (q("#game2048Dialog").open && !busy) q("#game2048Board").focus();
  }
  async function undo() {
    if (busy || !current().undo) return;
    queued = [];
    await commit(core().undo(current()), { message: "Последний ход отменён." });
    if (q("#game2048Dialog").open && !busy) q("#game2048Board").focus();
  }
  async function open() {
    if (!initialized) init();
    if (q(".workspace-tool-controls")?.inert || document.body.classList.contains("layout-editing")) return;
    for (const dialog of document.querySelectorAll(".workspace-dialog[open]")) if (dialog.id !== "game2048Dialog") dialog.close();
    if (document.body.classList.contains("drawer-open")) closeDrawer();
    toggleWeatherPanel(false);
    clearTimeout(idleTimer); idleTimer = 0; hideIdleClock();
    announce(""); render();
    const dialog = q("#game2048Dialog"); if (!dialog.open) dialog.showModal();
    const end = terminal(current());
    q(end === "won" ? "#game2048Continue" : end === "over" ? "#game2048Retry" : "#game2048Board").focus();
    if (!current().board.some(Boolean) && !busy) await newGame();
  }
  function settingsChanged(keys = []) {
    if (!initialized || !keys.includes("game2048") || busy) return;
    queued = []; announce(""); render();
  }
  function profileChanged() {
    if (!initialized) return;
    ++revision; queued = []; gesture = null; cancelAnimations(); setBusy(false);
    if (q("#game2048Dialog").open) q("#game2048Dialog").close();
    announce(""); render();
  }
  function init() {
    if (initialized) return;
    initialized = true;
    const cells = q("#game2048Cells");
    for (let index = 0; index < 16; index++) { const cell = document.createElement("div"); cell.className = "game2048-cell"; cell.dataset.index = String(index); cells.append(cell); }
    const dialog = q("#game2048Dialog"), board = q("#game2048Board");
    q("#open2048").addEventListener("click", open);
    q("#game2048New").addEventListener("click", newGame);
    q("#game2048Retry").addEventListener("click", newGame);
    q("#game2048Undo").addEventListener("click", undo);
    q("#game2048Continue").addEventListener("click", async () => { if (!busy) await commit(core().continueGame(current()), { message: "Игра продолжается. Следующая вершина — 4096." }); board.focus(); });
    dialog.addEventListener("keydown", event => {
      if (!dialog.open || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      const direction = keyDirections[event.key] || keyDirections[event.key.toLocaleLowerCase("ru")];
      if (direction) { event.preventDefault(); event.stopPropagation(); move(direction); }
    });
    for (const button of dialog.querySelectorAll("[data-game2048-direction]")) button.addEventListener("click", () => move(button.dataset.game2048Direction));
    board.addEventListener("pointerdown", event => {
      if (gesture || event.button !== 0 || event.target.closest("button") || terminal(current()) !== "playing") return;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
      board.setPointerCapture(event.pointerId);
    });
    board.addEventListener("pointerup", event => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y; gesture = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      event.preventDefault(); move(Math.abs(dx) > Math.abs(dy) ? dx < 0 ? "left" : "right" : dy < 0 ? "up" : "down");
    });
    board.addEventListener("pointercancel", () => { gesture = null; });
    dialog.addEventListener("close", () => { queued = []; gesture = null; cancelAnimations(); render(); resetIdleTimer(true); });
    window.addEventListener("resize", () => { if (dialog.open) { cancelAnimations(); render(); } });
    motion.addEventListener("change", () => { cancelAnimations(); if (dialog.open) render(); });
    render();
  }
  globalThis.Yunagi2048 = { init, open, settingsChanged, profileChanged, get busy() { return busy; } };
})();
