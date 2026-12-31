// Atmosphere uses the selected profile's wallpaper. Only the local, decoded
// still image is sampled, never a video frame or a remote URL.
globalThis.YunagiAtmosphere = (() => {
  const root = document.documentElement;
  const scenes = {
    classic: ["Классика", "原", "#e7e7e7", "#44454c", "normal", "off"],
    yoru: ["Yoru", "夜", "#a9c5ff", "#172553", "tall", "rain"],
    sakura: ["Sakura", "桜", "#ffc9db", "#692a4a", "serif", "petals"],
    yuki: ["Yuki", "雪", "#c5eaff", "#30556e", "light", "snow"],
    kuro: ["Kuro", "黒", "#dedee4", "#090a0f", "tall", "off"],
    yunagi: ["Yunagi", "夕", "#ffd1a4", "#783d38", "serif", "leaves"]
  };
  const host = document.getElementById("atmosphere");
  let source = "", sample = null, symbol = "", pending = "", frame = 0, target;
  const scene = () => Object.hasOwn(scenes, settings.scene) ? settings.scene : "classic";

  function sampleImage(url) {
    if (source !== url) { source = url; sample = null; }
    if (sample || pending === url || !url || (scene() === "classic" && settings.themeMode !== "wallpaper")) return;
    pending = url;
    const image = new Image();
    image.onload = () => {
      if (pending === url) pending = "";
      if (url !== source) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 24;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0, 24, 24);
        const pixels = ctx.getImageData(0, 0, 24, 24).data;
        let r = 0, g = 0, b = 0, light = 0, total = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const [red, green, blue] = [pixels[i], pixels[i+1], pixels[i+2]];
          const weight = 1 + Math.max(red, green, blue) - Math.min(red, green, blue);
          r += red * weight; g += green * weight; b += blue * weight; total += weight;
          light += .213 * red + .715 * green + .072 * blue;
        }
        const rgb = [r,g,b].map(value => Math.round(150 + 105 * value / Math.max(r,g,b,total)));
        sample = { color: "rgb(" + rgb.join(" ") + ")", light: light / (24 * 24 * 255) };
        updateTheme();
      } catch { /* An unreadable image keeps the preset palette. */ }
    };
    image.onerror = () => { if (pending === url) pending = ""; };
    image.src = url;
  }

  function palette(fallback) {
    const name = scene(), [, , accent, ink, clock] = scenes[name];
    const color = settings.themeMode === "wallpaper" ? sample?.color || accent :
      name !== "classic" && settings.themeMode === "manual" && settings.accent === "snow" ? accent : fallback;
    root.dataset.scene = name;
    root.dataset.clockFace = settings.clockFace === "preset" ? clock : settings.clockFace;
    const lite = String(Boolean(settings.liteMode));
    if (root.dataset.lite !== lite) root.dataset.lite = lite;
    root.dataset.poster = String(Boolean(settings.poster));
    root.dataset.posterPosition = settings.posterPosition;
    root.dataset.hourFormat = settings.timeFormat;
    root.dataset.cinema = String(Boolean(settings.cinema));
    root.style.setProperty("--scene-ink", ink);
    const brightness = (sample?.light ?? .45) * settings.brightness / 100;
    root.style.setProperty("--scene-opacity", String(Math.min(.66, .18 + brightness * .55)));
    sampleImage(source);
    syncEffect();
    return color;
  }

  function syncEffect() {
    let effect = settings.atmosphereEffect === "preset" ? scenes[scene()][5] : settings.atmosphereEffect;
    if (effect === "weather") {
      effect = /snow|sleet/.test(symbol) ? "snow" : /rain|thunder/.test(symbol) ? "rain" :
        /fog/.test(symbol) ? "fog" : "off";
    }
    if (settings.liteMode || reducedMotion.matches || isSnowEffectActive()) effect = "off";
    host.style.visibility = document.hidden ? "hidden" : "";
    host.classList.toggle("paused", document.hidden);
    if (host.dataset.effect === effect) return;
    host.dataset.effect = effect;
    host.replaceChildren();
    if (effect === "off") return;
    const count = effect === "fog" ? 3 : effect === "rain" ? 54 : 21;
    const group = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const mote = document.createElement("i");
      const duration = (effect === "rain" ? 1.15 : effect === "fog" ? 32 : 14) * (.8 + Math.random() * .65);
      mote.style.left = (effect === "fog" ? i*35-30 : Math.random()*114-5) + "%";
      mote.style.animationDuration = duration + "s";
      mote.style.animationDelay = -Math.random()*duration + "s";
      mote.style.opacity = String(.25 + Math.random()*.55);
      mote.style.setProperty("--size", String(.55 + Math.random()*.7));
      group.append(mote);
    }
    host.append(group);
  }

  function controls(content) {
    const gallery = makeSection("Атмосфера");
    const grid = el("div", "scene-grid");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Атмосфера");
    for (const [key, [title,mark,accent,ink,face]] of Object.entries(scenes)) {
      const button = el("button", "scene-choice");
      button.type = "button";
      button.dataset.sceneChoice = key;
      button.style.setProperty("--swatch", accent);
      button.style.setProperty("--ink", ink);
      button.setAttribute("aria-pressed", String(scene() === key));
      const art = el("span", "scene-art");
      art.setAttribute("aria-hidden", "true");
      art.dataset.face = face;
      art.append(el("span","scene-hour","09:41"));
      const kanji = el("span", "scene-mark", mark);
      kanji.setAttribute("aria-hidden", "true");
      button.append(art, el("span", "scene-name", title), kanji);
      button.addEventListener("click", () => {
        settings.scene = key;
        for (const item of grid.children) item.setAttribute("aria-pressed", String(item === button));
        updateTheme(); saveSettings();
      });
      grid.append(button);
    }
    gallery.append(grid);
    const poster = makeToggle(settings.poster, "Постер");
    poster.input.addEventListener("change", () => {
      settings.poster = poster.input.checked;
      updateTheme(); saveSettings();
    });
    gallery.append(makeRow("Постер", "Крупные часы и компактный док от 900 × 560. Для глубины добавь передний план в разделе «Фон». В конструкторе виден исходный макет.", poster.label));
    const select = (key, title, options) => {
      const node = makeSelect(options, settings[key]);
      node.addEventListener("change", () => { settings[key] = node.value; updateTheme(); saveSettings(); });
      gallery.append(makeRow(title, "", node));
    };
    select("posterPosition", "Положение часов на постере", [["right","Справа"],["center","По центру"]]);
    select("clockFace", "Цифры часов", [["preset","Как в пресете"],["normal","Классические"],["tall","Высокие"],["light","Тонкие"],["serif","С засечками"]]);
    select("atmosphereEffect", "Эффект на фоне", [["preset","Как в пресете"],["weather","По погоде"],["rain","Дождь"],["petals","Сакура"],["leaves","Листопад"],["fog","Туман"],["snow","Снег"],["off","Выключен"]]);
    for (const [key, title, help] of [
      ["cinema","Кинорежим","В режиме ожидания останутся только часы и обои. Задержка настраивается в разделе «Часы и дата»."],
      ["liteMode","Лёгкий режим","Без преломления, частиц, бликов и параллакса. Видео настраивается отдельно."]
    ]) {
      const toggle = makeToggle(settings[key], title);
      toggle.input.addEventListener("change", () => {
        settings[key] = toggle.input.checked;
        applyAppearanceVars(); updateTheme(); setSnowEffect(isSnowEffectActive()); saveSettings();
      });
      gallery.append(makeRow(title, help, toggle.label));
    }
    gallery.append(el("p","setting-help","Свой стиль часов и эффект сохраняются при смене пресета. Снег из раздела «Снег» имеет приоритет."));
    content.append(gallery);
  }

  function clearGlint() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    target?.style.removeProperty("--glint");
    target = null;
  }
  document.addEventListener("pointermove", event => {
    if (settings.liteMode || scene() === "classic" || reducedMotion.matches || event.pointerType !== "mouse") {
      if (target) clearGlint();
      return;
    }
    const panel = event.target.closest(".canvas .glass");
    if (panel !== target) { clearGlint(); target = panel; }
    if (!target || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const rect = target.getBoundingClientRect();
      target.style.setProperty("--glint", (event.clientX - rect.left) + "px " + (event.clientY - rect.top) + "px");
    });
  }, { passive: true });
  document.addEventListener("pointerleave", clearGlint);
  document.addEventListener("visibilitychange", () => { clearGlint(); syncEffect(); });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", syncEffect);
  return { controls, palette, sampleImage, syncEffect, weather(value) { symbol = value || ""; syncEffect(); } };
})();
