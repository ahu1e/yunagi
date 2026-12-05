/* Local procedural soundscapes: no recordings, downloads, analytics or autoplay. */
(() => {
  const scenes = { rain: ["Дождь", "Ровный шум дождя и мягкие капли"], forest: ["Лес", "Шелест листвы и синтезированные птичьи трели"], cafe: ["Кафе", "Приглушённый гул и звон чашек, без речи"], wind: ["Ветер", "Низкий плавный шум ветра"] };
  class AmbientAudio {
    constructor(changed = () => {}) {
      this.changed = changed; this.playing = false; this.generation = 0; this.endsAt = 0;
      this.id = crypto.randomUUID();
      if (typeof BroadcastChannel !== "undefined") {
        this.channel = new BroadcastChannel("yunagi-ambient");
        this.channel.onmessage = ({ data }) => {
          if (data?.id !== this.id && this.playing && (data.at > this.claimAt || (data.at === this.claimAt && data.id > this.id))) this.stop();
        };
      }
    }
    async start(scene = "rain", volume = 35, sleepMinutes = 0) {
      if (!Object.hasOwn(scenes, scene)) throw Error("Выбери звуковую сцену.");
      this.stop();
      const generation = ++this.generation;
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) throw Error("Этот браузер не поддерживает воспроизведение сцены.");
      const context = new Audio(); this.context = context;
      try {
        // Resume immediately inside the user's activation, before asynchronous work.
        await context.resume();
        if (generation !== this.generation) { await context.close(); return; }
        const buffer = context.createBuffer(2, context.sampleRate * 12, context.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
          const data = buffer.getChannelData(channel); let brown = 0, smooth = 0;
          for (let i = 0; i < data.length; i++) {
            const t = i / context.sampleRate, white = Math.random() * 2 - 1;
            brown = (brown + .022 * white) / 1.022; smooth += .014 * (white - smooth);
            let sample;
            if (scene === "rain") sample = .31 * white + .65 * smooth + .07 * Math.sin(t * 59) * white;
            if (scene === "wind") sample = brown * 5 * (.55 + .3 * Math.sin(t * 1.1) + .12 * Math.sin(t * .41));
            if (scene === "forest") {
              const phase = (t + channel * .17) % 3.1, chirp = phase < .9 ? Math.sin(Math.PI * phase / .9) ** 2 : 0;
              sample = smooth * .6 + brown * .8 + chirp * .09 * Math.sin(2 * Math.PI * (2100 * t + 110 * Math.sin(t * 24))) * (.6 + .4 * Math.sin(t * 40));
            }
            if (scene === "cafe") {
              const phase = (t + channel * .21) % 2.7, clink = phase < .12 ? Math.exp(-phase * 45) * Math.sin(2 * Math.PI * 2800 * t) * .09 : 0;
              sample = smooth * 1.4 + brown * 1.1 + clink + .025 * Math.sin(t * 720) * Math.sin(t * 3.7) * Math.sin(t * 1.3);
            }
            const edge = Math.min(1, t / .04, (12 - t) / .04);
            data[i] = Math.tanh(sample || 0) * Math.max(0, edge);
          }
        }
        const source = context.createBufferSource(), gain = context.createGain();
        source.buffer = buffer; source.loop = true; source.connect(gain); gain.connect(context.destination);
        gain.gain.setValueAtTime(0, context.currentTime);
        gain.gain.setTargetAtTime((Math.max(0, Math.min(100, volume)) / 100) ** 2, context.currentTime, .12);
        this.source = source; this.gain = gain; this.scene = scene; this.playing = true;
        this.claimAt = performance.timeOrigin + performance.now();
        this.channel?.postMessage({ id: this.id, at: this.claimAt });
        source.onended = () => { if (generation === this.generation) this.stop(); };
        this.sourceStartedAt = context.currentTime;
        source.start(); this.setSleep(sleepMinutes); this.changed();
      } catch (error) { this.stop(); throw error; }
    }
    setVolume(value) {
      if (this.gain && this.context?.state === "running") this.gain.gain.setTargetAtTime((Math.max(0, Math.min(100, value)) / 100) ** 2, this.context.currentTime, .08);
    }
    setSleep(minutes) {
      const scheduled = this.endsAt > 0; this.endsAt = 0;
      if (!this.source || !this.context) return;
      // stop() uses the audio clock, so background-tab timer throttling cannot extend playback.
      if (minutes > 0) { this.endsAt = Date.now() + minutes * 60000; this.source.stop(this.context.currentTime + minutes * 60); }
      else if (scheduled) {
        // A scheduled stop cannot be cancelled: continue the same buffer at its current offset.
        const previous = this.source, next = this.context.createBufferSource();
        next.buffer = previous.buffer; next.loop = true; next.connect(this.gain);
        next.onended = previous.onended; previous.onended = null;
        next.start(this.context.currentTime, (this.context.currentTime - this.sourceStartedAt) % next.buffer.duration);
        previous.stop(); previous.disconnect(); this.source = next;
      }
      this.changed();
    }
    stop() {
      this.generation++; const context = this.context, source = this.source;
      this.context = null; this.source = null; this.gain = null; this.playing = false; this.endsAt = 0;
      clearTimeout(this.sleepTimer);
      if (source) { source.onended = null; try { source.stop(); } catch { /* Already ended. */ } }
      if (context && context.state !== "closed") context.close().catch(() => {});
      this.changed();
    }
  }
  globalThis.YunagiAmbient = { AmbientAudio, scenes };
})();
