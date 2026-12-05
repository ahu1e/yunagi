/* Local suggestions and a small arithmetic parser; no network autocomplete. */
(() => {
  const fold = value => String(value || "").normalize("NFKC").toLocaleLowerCase("ru").replace(/ё/g, "е");
  function calculate(source) {
    if (typeof source !== "string" || source.length > 180 || !/[+\-−*/×÷^%()]/.test(source)) return null;
    const input = source.replace(/−/g, "-").replace(/×/g, "*").replace(/÷/g, "/").replace(/\*\*/g, "^");
    const tokens = input.match(/(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?|[+\-*/^%()]|\S/gi) || [];
    if (!tokens.length || tokens.length > 100) return null;
    let pos = 0, depth = 0;
    const take = token => tokens[pos] === token && (++pos, true);
    function primary() {
      if (++depth > 24) throw Error("Expression too deep");
      let value;
      if (take("(")) { value = add(); if (!take(")")) throw Error("Unclosed group"); }
      else {
        const token = tokens[pos++];
        if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(token || "")) throw Error("Expected number");
        value = Number(token.replace(",", "."));
      }
      while (take("%")) value /= 100;
      depth--; return value;
    }
    function power() { const value = primary(); return take("^") ? value ** unary() : value; }
    function unary() {
      if (++depth > 24) throw Error("Expression too deep");
      const value = take("+") ? unary() : take("-") ? -unary() : power();
      depth--; return value;
    }
    function multiply() {
      let value = unary();
      while (pos < tokens.length) {
        if (take("*")) value *= unary();
        else if (take("/")) value /= unary();
        else break;
      }
      return value;
    }
    function add() {
      let value = multiply();
      while (pos < tokens.length) {
        if (take("+")) value += multiply();
        else if (take("-")) value -= multiply();
        else break;
      }
      return value;
    }
    try {
      const value = add();
      return pos === tokens.length && Number.isFinite(value) ? Number(value.toPrecision(12)) : null;
    } catch { return null; }
  }
  function timerMinutes(query) {
    const match = /^(?:таймер|timer)\s+(?:на\s+)?(\d{1,4})(?:\s*(?:м|мин\.?|минут(?:а|ы)?|m|min(?:utes?)?))?$/i.exec(query.trim());
    const value = match ? Number(match[1]) : 0;
    return value >= 1 && value <= 1440 ? value : null;
  }
  function bookmarkMatches(query, bookmarks) {
    const words = fold(query).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return bookmarks.filter(item => words.every(word => fold(`${item.name} ${item.url}`).includes(word))).sort((a, b) => Number(fold(b.name).startsWith(fold(query))) - Number(fold(a.name).startsWith(fold(query)))).slice(0, 4);
  }
  const core = { calculate, timerMinutes, bookmarkMatches, fold };
  if (typeof module !== "undefined" && module.exports) { module.exports = core; return; }

  let input, list, area, items = [], selected = -1, composing = false, busy = false;
  function close() {
    if (!list) return;
    list.hidden = true; items = []; selected = -1;
    input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant");
  }
  function position() {
    if (!list || list.hidden) return;
    const rect = area.getBoundingClientRect();
    const above = rect.top - 16, below = innerHeight - rect.bottom - 16;
    list.dataset.side = above > below ? "above" : "below";
    list.style.maxHeight = `${Math.max(48, Math.floor(Math.max(above, below) - 8))}px`;
  }
  function select(index, scroll = false) {
    selected = index;
    [...list.children].forEach((option, i) => option.setAttribute("aria-selected", String(i === selected)));
    const active = list.children[selected];
    if (active) {
      input.setAttribute("aria-activedescendant", active.id);
      if (scroll) active.scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  }
  function suggestions(query) {
    const result = [], answer = calculate(query), minutes = timerMinutes(query);
    if (answer !== null) result.push({ type: "calculator", label: `= ${new Intl.NumberFormat("ru", { maximumSignificantDigits: 12 }).format(answer)}`, detail: "Enter — скопировать ответ", value: String(answer), kind: "Ответ" });
    if (minutes !== null) result.push({ type: "command", label: `Таймер на ${minutes} мин`, detail: "Запустить обратный отсчёт", kind: "Команда", action: () => YunagiFeatures.startSearchTimer(minutes) });
    for (const bookmark of bookmarkMatches(query, settings.bookmarks)) {
      const href = normalizeBookmarkUrl(bookmark.url);
      if (href) result.push({ type: "bookmark", label: bookmark.name, detail: new URL(href).hostname, href, kind: "Избранное" });
    }
    const words = fold(query).split(/\s+/).filter(Boolean);
    const commands = (globalThis.YunagiFeatures?.paletteCommands() || []).filter(item => item.kind !== "Сайт" && words.every(word => fold(`${item.label} ${item.keywords || ""}`).includes(word)));
    for (const command of commands.slice(0, 3)) result.push({ ...command, type: "command", detail: command.kind, kind: "Команда" });
    const engine = ENGINES[settings.engine] || ENGINES.google;
    return [...result.slice(0, 5), { type: "web", label: `Искать «${query}»`, detail: engine.label, href: engine.url + encodeURIComponent(query), kind: "В интернете" }];
  }
  async function activate(item) {
    if (busy) return;
    if (item.href) { location.assign(item.href); return; }
    busy = true; close();
    try {
      if (item.type === "calculator") {
        input.value = item.value; input.select();
        if (navigator.clipboard?.writeText) {
          try { await navigator.clipboard.writeText(item.value); showToast("Ответ скопирован"); }
          catch { showToast("Ответ выделен в строке — Ctrl+C, чтобы скопировать"); }
        } else showToast("Ответ выделен в строке — Ctrl+C, чтобы скопировать");
      } else { input.value = ""; await item.action(); }
    } catch (error) { showToast(error.message || "Не удалось выполнить команду"); }
    finally { busy = false; }
  }
  function render() {
    if (!input || composing || document.activeElement !== input || document.body.classList.contains("layout-editing") || document.querySelector("dialog[open]")) { close(); return; }
    const query = input.value.trim();
    if (!query) { close(); return; }
    items = suggestions(query); list.replaceChildren();
    items.forEach((item, index) => {
      const option = document.createElement(item.href ? "a" : "div");
      option.className = "smart-search-option"; option.id = `smart-search-option-${index}`;
      option.setAttribute("role", "option"); option.setAttribute("aria-selected", "false"); option.tabIndex = -1;
      if (item.href) option.href = item.href;
      const copy = document.createElement("span"), name = document.createElement("strong"), detail = document.createElement("small"), kind = document.createElement("span");
      copy.className = "smart-search-copy"; name.textContent = item.label; detail.textContent = item.detail; kind.textContent = item.kind; kind.className = "smart-search-kind";
      copy.append(name, detail); option.append(copy, kind);
      option.addEventListener("pointerdown", event => { if (event.button === 0) event.preventDefault(); });
      option.addEventListener("pointermove", () => select(index));
      option.addEventListener("click", () => { if (item.href) close(); else activate(item); });
      list.append(option);
    });
    list.hidden = false; input.setAttribute("aria-expanded", "true"); select(0); position();
  }
  function submit() {
    if (composing || busy) return true;
    const item = !list?.hidden && items[selected];
    if (!item || item.type === "web") return false;
    activate(item); return true;
  }
  function init() {
    input = document.querySelector("#searchInput"); list = document.querySelector("#smartSearchResults"); area = document.querySelector(".search-area");
    input.addEventListener("input", render); input.addEventListener("focus", render);
    input.addEventListener("compositionstart", () => { composing = true; close(); });
    input.addEventListener("compositionend", () => { composing = false; render(); });
    input.addEventListener("keydown", event => {
      if (event.isComposing || composing || event.keyCode === 229) { if (event.key === "Enter") event.preventDefault(); return; }
      if (["ArrowDown", "ArrowUp"].includes(event.key) && input.value.trim() && !document.body.classList.contains("layout-editing")) {
        event.preventDefault(); event.stopPropagation();
        const closed = list.hidden; if (closed) render();
        if (items.length) select(closed ? event.key === "ArrowDown" ? 0 : items.length - 1 : (selected + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length, true);
      } else if (event.key === "Escape" && !list.hidden) { event.preventDefault(); event.stopPropagation(); close(); }
      else if (event.key === "Tab") close();
    });
    input.addEventListener("blur", event => { if (!event.relatedTarget?.matches('#searchForm button[type="submit"]')) close(); });
    document.addEventListener("pointerdown", event => { if (!area.contains(event.target)) close(); });
    window.addEventListener("resize", position, { passive: true });
  }
  globalThis.YunagiSearch = { ...core, init, refresh: render, close, submit };
})();
