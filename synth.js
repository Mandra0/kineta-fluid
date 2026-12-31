(() => {
  // Motion-to-Music Polyphonic Web Audio Synthesizer
  // Scales include Indonesian Gamelan Pelog, Japanese Hirajoshi, Lydian Dream, and Dorian Noir.
  const SCALES = {
    pelog: {
      name: "Gamelan Pelog",
      notes: [146.83, 155.56, 174.61, 220.0, 233.08, 293.66, 311.13, 349.23, 440.0, 466.16, 587.33],
    },
    hirajoshi: {
      name: "Hirajoshi",
      notes: [146.83, 164.81, 174.61, 220.0, 233.08, 293.66, 329.63, 349.23, 440.0, 466.16, 587.33],
    },
    lydian: {
      name: "Lydian Dream",
      notes: [130.81, 146.83, 164.81, 185.0, 196.0, 220.0, 246.94, 261.63, 293.66, 329.63, 392.0],
    },
    dorian: {
      name: "Dorian Noir",
      notes: [146.83, 164.81, 174.61, 196.0, 220.0, 246.94, 261.63, 293.66, 329.63, 349.23, 440.0],
    },
  };

  class KinetaSynth {
    constructor() {
      this.ctx = null;
      this.enabled = false;
      this.scaleKey = "pelog";
      this.lastNoteAt = 0;
      this.master = null;
      this.delayIn = null;
      this.filter = null;
    }

    init() {
      if (this.ctx) return true;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);
      this.master = master;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1800;
      filter.Q.value = 1.6;
      filter.connect(master);
      this.filter = filter;

      // Lush Stereo-style Feedback Delay Line for shimmering ambient tail
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.34;
      const fb = ctx.createGain();
      fb.gain.value = 0.38;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = "lowpass";
      delayFilter.frequency.value = 1400;

      delay.connect(delayFilter);
      delayFilter.connect(fb);
      fb.connect(delay);
      delayFilter.connect(master);
      this.delayIn = delay;

      document.addEventListener("visibilitychange", () => {
        if (!this.ctx || !this.enabled) return;
        if (document.hidden) this.ctx.suspend();
        else this.ctx.resume();
      });

      return true;
    }

    async setEnabled(next) {
      this.enabled = Boolean(next);
      if (this.enabled) {
        if (!this.init()) return false;
        if (this.ctx.state === "suspended") await this.ctx.resume();
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
        this.master.gain.linearRampToValueAtTime(0.62, now + 0.35);
      } else if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
        this.master.gain.linearRampToValueAtTime(0.0001, now + 0.25);
      }
      return this.enabled;
    }

    setScale(key) {
      if (SCALES[key]) this.scaleKey = key;
    }

    // Play a fluid-sculpted bell/metallophone tone mapped to (nx, ny, speed)
    playMotion(nx, ny, speed) {
      if (!this.enabled || !this.ctx) return;
      const nowMs = performance.now();
      const cooldown = Math.max(75, 195 - speed * 260);
      if (nowMs - this.lastNoteAt < cooldown) return;
      this.lastNoteAt = nowMs;

      const scale = SCALES[this.scaleKey].notes;
      const idx = Math.max(0, Math.min(scale.length - 1, Math.floor(nx * scale.length)));
      const freq = scale[idx];

      const now = this.ctx.currentTime;
      this.filter.frequency.setTargetAtTime(650 + ny * 2600 + Math.min(1200, speed * 1400), now, 0.08);

      // Carrier + subtle metallophone FM overtone (sounds lush in Gamelan Pelog & Hirajoshi!)
      const carrier = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const overtoneGain = this.ctx.createGain();
      const env = this.ctx.createGain();

      carrier.type = "sine";
      carrier.frequency.setValueAtTime(freq, now);
      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(freq * (this.scaleKey === "pelog" ? 2.75 : 2.0), now);
      overtoneGain.gain.setValueAtTime(0.08, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      const peak = Math.min(0.2, 0.05 + speed * 0.22);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

      carrier.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(this.filter);
      env.connect(this.delayIn);

      carrier.start(now);
      overtone.start(now);
      carrier.stop(now + 1.45);
      overtone.stop(now + 1.45);
    }

    // Deep gong / sub-bloom when unleashing a pressure shockwave
    playShockwave() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const root = SCALES[this.scaleKey].notes[0] * 0.5;
      [1, 1.5, 2.76].forEach((mult, i) => {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = i === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(root * mult * 1.06, now);
        osc.frequency.exponentialRampToValueAtTime(root * mult, now + 0.25);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.24 / (i + 1), now + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
        osc.connect(env);
        env.connect(this.filter);
        env.connect(this.delayIn);
        osc.start(now);
        osc.stop(now + 2.2);
      });
    }

    playVortexDrop() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = SCALES[this.scaleKey].notes;
      [notes[2], notes[5]].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + idx * 0.07);
        env.gain.setValueAtTime(0.0001, now + idx * 0.07);
        env.gain.linearRampToValueAtTime(0.11, now + idx * 0.07 + 0.03);
        env.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 1.1);
        osc.connect(env);
        env.connect(this.delayIn);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 1.15);
      });
    }
  }

  window.KINETA_SCALES = SCALES;
  window.KinetaSynth = KinetaSynth;
})();
