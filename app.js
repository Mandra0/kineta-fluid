(() => {
  const dom = {
    root: document.documentElement,
    studio: document.getElementById("studio"),
    fluidCanvas: document.getElementById("fluid-canvas"),
    markerCanvas: document.getElementById("marker-canvas"),
    worldBadge: document.getElementById("world-badge"),
    worldBtns: Array.from(document.querySelectorAll(".world-btn")),
    scaleSelect: document.getElementById("scale-select"),
    synthBtn: document.getElementById("synth-btn"),
    synthLabel: document.getElementById("synth-label"),
    synthWaves: document.getElementById("synth-waves"),
    choreoBtn: document.getElementById("choreo-btn"),
    recordBtn: document.getElementById("record-btn"),
    recordLabel: document.getElementById("record-label"),
    saveArtBtn: document.getElementById("save-art-btn"),
    panelBtn: document.getElementById("panel-btn"),
    drawer: document.getElementById("physics-drawer"),
    drawerClose: document.getElementById("drawer-close"),
    ctrlCurl: document.getElementById("ctrl-curl"),
    ctrlRadius: document.getElementById("ctrl-radius"),
    ctrlPersist: document.getElementById("ctrl-persist"),
    ctrlVisc: document.getElementById("ctrl-visc"),
    valCurl: document.getElementById("val-curl"),
    valRadius: document.getElementById("val-radius"),
    valPersist: document.getElementById("val-persist"),
    valVisc: document.getElementById("val-visc"),
    burstBtn: document.getElementById("burst-btn"),
    clearObsBtn: document.getElementById("clear-obs-btn"),
    clearAllBtn: document.getElementById("clear-all-btn"),
    clearDockBtn: document.getElementById("clear-dock-btn"),
    toolBtns: Array.from(document.querySelectorAll(".tool-btn[data-tool]")),
    dockHint: document.getElementById("dock-hint"),
    restoreHudBtn: document.getElementById("restore-hud-btn"),
    toast: document.getElementById("toast"),
  };

  let toastTimer = null;
  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.add("is-shown");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => dom.toast.classList.remove("is-shown"), 2400);
  }

  const fluid = new window.KinetaFluid(dom.fluidCanvas);
  const synth = new window.KinetaSynth();
  const markerCtx = dom.markerCanvas.getContext("2d");

  let activeTool = "flow"; // "flow" | "vortex" | "obstacle" | "shock"
  let choreography = true;
  let pointerDown = false;
  let lastNorm = { x: 0.5, y: 0.5 };
  let activeColor = fluid.pickPaletteColor(0);
  let recording = false;

  // Dual autonomous calligraphy fluid dancers so the canvas opens alive
  let choreoClock = 0;
  let prevDancerA = { x: 0.5, y: 0.5 };
  let prevDancerB = { x: 0.5, y: 0.5 };

  function resizeOverlay() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    fluid.resize(w, h);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    dom.markerCanvas.width = Math.floor(w * dpr);
    dom.markerCanvas.height = Math.floor(h * dpr);
    markerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resizeOverlay);

  function setWorld(key) {
    const world = window.KINETA_WORLDS[key];
    if (!world) return;
    fluid.setWorld(key);
    fluid.clearCanvas();
    dom.root.setAttribute("data-surface", world.surface);
    dom.worldBadge.textContent = world.name;
    dom.worldBtns.forEach((btn) => btn.classList.toggle("is-active", btn.dataset.world === key));
    dom.ctrlPersist.value = (world.dissipation * 100).toFixed(1);
    dom.valPersist.textContent = `${(world.dissipation * 100).toFixed(1)}%`;

    if (key === "sumie") {
      dom.scaleSelect.value = "hirajoshi";
      synth.setScale("hirajoshi");
    } else if (key === "gold") {
      dom.scaleSelect.value = "pelog";
      synth.setScale("pelog");
    }

    seedArtisticOpening();
  }

  function setTool(tool) {
    activeTool = tool;
    dom.toolBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.tool === tool));
    const hints = {
      flow: "Seret untuk melukis fluida &amp; memainkan nada · Ganti <strong>Dinding Penghalang</strong> untuk memecah arus · <kbd>H</kbd> mode bersih",
      vortex: "Klik di mana saja untuk menanam <strong>Pusaran Magnet</strong> yang terus memutar cairan (maks 8 pusaran)",
      obstacle: "Seret untuk menggambar <strong>Pulau Penghalang</strong> padat — cairan akan membelah &amp; membentuk pusaran di sekitarnya",
      shock: "Klik di mana saja untuk melepaskan <strong>Gelombang Kejut</strong> radial + dentuman gong resonan",
    };
    dom.dockHint.innerHTML = hints[tool] || hints.flow;
  }

  function seedArtisticOpening() {
    // Sweeping calligraphic Navier-Stokes jets + warm-up solver steps so frame 0 is immediately lush
    const strokes = [
      { x: 0.18, y: 0.48, dx: 420, dy: 165, c: 0 },
      { x: 0.82, y: 0.52, dx: -420, dy: -165, c: 1 },
      { x: 0.42, y: 0.20, dx: 210, dy: 340, c: 2 },
      { x: 0.58, y: 0.80, dx: -210, dy: -340, c: 3 },
      { x: 0.30, y: 0.72, dx: 310, dy: -220, c: 0 },
      { x: 0.70, y: 0.28, dx: -310, dy: 220, c: 2 },
      { x: 0.50, y: 0.50, dx: 260, dy: 180, c: 1 },
    ];
    strokes.forEach((s) => {
      fluid.splat(s.x, s.y, s.dx, s.dy, fluid.pickPaletteColor(s.c), 1.85);
    });
    fluid.warmUp(14);
  }

  function getNormCoords(e) {
    const rect = dom.fluidCanvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = 1.0 - (e.clientY - rect.top) / Math.max(1, rect.height);
    return { x: Math.max(0, Math.min(1, nx)), y: Math.max(0, Math.min(1, ny)) };
  }

  dom.fluidCanvas.addEventListener("pointerdown", (e) => {
    const pos = getNormCoords(e);
    lastNorm = pos;
    pointerDown = true;
    activeColor = fluid.pickPaletteColor();
    dom.fluidCanvas.setPointerCapture(e.pointerId);

    if (activeTool === "vortex") {
      fluid.addVortex(pos.x, pos.y);
      fluid.splat(pos.x, pos.y, 12, -12, activeColor, 1.0);
      synth.playVortexDrop();
      showToast(`Pusaran Magnet ditanam (${fluid.vortices.length} aktif).`);
    } else if (activeTool === "shock") {
      fluid.triggerShockwave(pos.x, pos.y);
      synth.playShockwave();
    } else if (activeTool === "obstacle") {
      fluid.paintObstacle(pos.x, pos.y, 0.042, e.shiftKey);
    } else {
      fluid.splat(pos.x, pos.y, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, activeColor, 1.1);
      synth.playMotion(pos.x, pos.y, 0.25);
    }
  });

  dom.fluidCanvas.addEventListener("pointermove", (e) => {
    if (!pointerDown) return;
    const pos = getNormCoords(e);
    const dx = pos.x - lastNorm.x;
    const dy = pos.y - lastNorm.y;
    const speed = Math.hypot(dx, dy);

    if (activeTool === "flow" && speed > 0.0004) {
      fluid.splat(pos.x, pos.y, dx * 4200, dy * 4200, activeColor, 1.0);
      synth.playMotion(pos.x, pos.y, speed * 14);
    } else if (activeTool === "obstacle") {
      fluid.paintObstacle(pos.x, pos.y, 0.04, e.shiftKey);
    }

    lastNorm = pos;
  });

  dom.fluidCanvas.addEventListener("pointerup", () => { pointerDown = false; });
  dom.fluidCanvas.addEventListener("pointercancel", () => { pointerDown = false; });

  // Export PNG Artwork (re-render display pass first so preserveDrawingBuffer:false captures full pixels)
  function saveArtworkPng() {
    fluid.renderDisplay();
    const link = document.createElement("a");
    link.download = `kineta-${fluid.worldKey}-${Date.now()}.png`;
    link.href = dom.fluidCanvas.toDataURL("image/png");
    link.click();
    showToast("Karya fluida disimpan sebagai PNG.");
  }

  // Record 6-second WebM video directly from WebGL canvas
  function recordShortVideo() {
    if (recording) return;
    if (typeof MediaRecorder === "undefined" || !dom.fluidCanvas.captureStream) {
      showToast("Browser tidak mendukung perekaman kanvas.");
      return;
    }

    const stream = dom.fluidCanvas.captureStream(30);
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      recording = false;
      dom.recordBtn.classList.remove("is-recording");
      dom.recordLabel.textContent = "Rekam 6d";
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kineta-${fluid.worldKey}.webm`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast("Video WebM 6 detik selesai diunduh.");
    };

    recording = true;
    dom.recordBtn.classList.add("is-recording");
    let left = 6;
    dom.recordLabel.textContent = `REC ${left}d`;
    recorder.start();

    const tick = window.setInterval(() => {
      left -= 1;
      if (left > 0) dom.recordLabel.textContent = `REC ${left}d`;
    }, 1000);

    window.setTimeout(() => {
      window.clearInterval(tick);
      if (recorder.state === "recording") recorder.stop();
    }, 6000);
  }

  // UI Wiring
  dom.worldBtns.forEach((btn) => btn.addEventListener("click", () => setWorld(btn.dataset.world)));
  dom.toolBtns.forEach((btn) => btn.addEventListener("click", () => setTool(btn.dataset.tool)));

  dom.scaleSelect.addEventListener("change", () => {
    synth.setScale(dom.scaleSelect.value);
    showToast(`Tangga nada: ${window.KINETA_SCALES[dom.scaleSelect.value].name}`);
  });

  dom.synthBtn.addEventListener("click", async () => {
    const next = await synth.setEnabled(!synth.enabled);
    dom.synthBtn.setAttribute("aria-pressed", String(next));
    dom.synthBtn.classList.toggle("is-active", next);
    dom.synthWaves.style.opacity = next ? "1" : "0.28";
    dom.synthLabel.textContent = next ? "Musik Aktif" : "Musik";
    showToast(next ? `Sintesis ${window.KINETA_SCALES[synth.scaleKey].name} aktif.` : "Musik dimatikan.");
  });

  dom.choreoBtn.addEventListener("click", () => {
    choreography = !choreography;
    dom.choreoBtn.setAttribute("aria-pressed", String(choreography));
    dom.choreoBtn.classList.toggle("is-active", choreography);
  });

  dom.saveArtBtn.addEventListener("click", saveArtworkPng);
  dom.recordBtn.addEventListener("click", recordShortVideo);

  dom.panelBtn.addEventListener("click", () => {
    const open = !dom.drawer.classList.contains("is-open");
    dom.drawer.classList.toggle("is-open", open);
    dom.panelBtn.setAttribute("aria-expanded", String(open));
    dom.panelBtn.classList.toggle("is-active", open);
  });

  dom.drawerClose.addEventListener("click", () => {
    dom.drawer.classList.remove("is-open");
    dom.panelBtn.setAttribute("aria-expanded", "false");
    dom.panelBtn.classList.remove("is-active");
  });

  dom.ctrlCurl.addEventListener("input", () => {
    fluid.curlStrength = Number(dom.ctrlCurl.value);
    dom.valCurl.textContent = String(fluid.curlStrength);
  });

  dom.ctrlRadius.addEventListener("input", () => {
    const v = Number(dom.ctrlRadius.value);
    fluid.splatRadius = v * 0.001;
    dom.valRadius.textContent = v.toFixed(1);
  });

  dom.ctrlPersist.addEventListener("input", () => {
    const v = Number(dom.ctrlPersist.value);
    fluid.dyeDissipation = v / 100;
    dom.valPersist.textContent = `${v.toFixed(1)}%`;
  });

  dom.ctrlVisc.addEventListener("input", () => {
    const v = Number(dom.ctrlVisc.value);
    fluid.velocityDissipation = v / 100;
    dom.valVisc.textContent = `${v.toFixed(1)}%`;
  });

  dom.burstBtn.addEventListener("click", () => {
    fluid.triggerShockwave(0.25 + Math.random() * 0.5, 0.25 + Math.random() * 0.5);
    synth.playShockwave();
  });

  dom.clearObsBtn.addEventListener("click", () => {
    fluid.clearObstacles();
    fluid.vortices = [];
    showToast("Penghalang & pusaran magnet dihapus.");
  });

  function clearEverything() {
    fluid.clearCanvas();
    showToast("Kanvas dibersihkan.");
  }

  dom.clearAllBtn.addEventListener("click", clearEverything);
  dom.clearDockBtn.addEventListener("click", clearEverything);

  function toggleHud(force) {
    const hide = typeof force === "boolean" ? force : !dom.studio.classList.contains("hud-hidden");
    dom.studio.classList.toggle("hud-hidden", hide);
    dom.restoreHudBtn.hidden = !hide;
    if (hide) dom.drawer.classList.remove("is-open");
  }

  dom.restoreHudBtn.addEventListener("click", () => toggleHud(false));

  window.addEventListener("keydown", (e) => {
    if (e.key === "h" || e.key === "H") toggleHud();
    else if (e.key === "c" || e.key === "C") clearEverything();
    else if (e.key === "a" || e.key === "A") dom.choreoBtn.click();
    else if (e.key === "s" || e.key === "S") dom.synthBtn.click();
  });

  // Draw crisp minimal indicator rings for active Magnetic Vortex Attractors
  function drawVortexMarkers(now) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    markerCtx.clearRect(0, 0, w, h);
    if (fluid.vortices.length === 0) return;

    const isLight = fluid.world.lightMode === 1;
    const stroke = isLight ? "rgba(191, 57, 38, 0.72)" : "rgba(232, 169, 76, 0.75)";
    const angle = now * 0.003;

    fluid.vortices.forEach((v) => {
      const x = v.x * w;
      const y = (1 - v.y) * h;
      markerCtx.save();
      markerCtx.translate(x, y);
      markerCtx.rotate(angle * v.spin);
      markerCtx.strokeStyle = stroke;
      markerCtx.lineWidth = 1.4;
      markerCtx.setLineDash([5, 5]);
      markerCtx.beginPath();
      markerCtx.arc(0, 0, 15, 0, Math.PI * 2);
      markerCtx.stroke();
      markerCtx.setLineDash([]);
      markerCtx.beginPath();
      markerCtx.arc(0, 0, 2.5, 0, Math.PI * 2);
      markerCtx.fillStyle = stroke;
      markerCtx.fill();
      markerCtx.restore();
    });
  }

  // Main 60 FPS Fluid Animation Loop
  let lastTs = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - lastTs) / 1000);
    lastTs = now;

    if (choreography && !pointerDown) {
      choreoClock += dt;
      const ax = 0.5 + Math.sin(choreoClock * 0.74) * 0.32;
      const ay = 0.5 + Math.sin(choreoClock * 1.42) * 0.24;
      const bx = 0.5 + Math.cos(choreoClock * 0.61 + 1.4) * 0.33;
      const by = 0.5 + Math.cos(choreoClock * 1.12) * 0.26;

      if (choreoClock > 0.05) {
        const colA = fluid.pickPaletteColor(Math.floor(choreoClock * 0.45) % 4);
        const colB = fluid.pickPaletteColor((Math.floor(choreoClock * 0.45) + 1) % 4);
        fluid.splat(ax, ay, (ax - prevDancerA.x) * 2800, (ay - prevDancerA.y) * 2800, colA, 0.85);
        fluid.splat(bx, by, (bx - prevDancerB.x) * 2800, (by - prevDancerB.y) * 2800, colB, 0.85);
      }
      prevDancerA = { x: ax, y: ay };
      prevDancerB = { x: bx, y: by };
    }

    fluid.step(dt);
    drawVortexMarkers(now);
    window.requestAnimationFrame(loop);
  }

  // Boot (single clean resize + immediate calligraphic warm-up so frame 0 is lush)
  const dprBoot = Math.min(window.devicePixelRatio || 1, 1.5);
  dom.markerCanvas.width = Math.floor(window.innerWidth * dprBoot);
  dom.markerCanvas.height = Math.floor(window.innerHeight * dprBoot);
  markerCtx.setTransform(dprBoot, 0, 0, dprBoot, 0, 0);
  setWorld("gold");
  window.requestAnimationFrame(loop);
})();
