// Wai Hla Recap v4.0.0 — Main Controller (95% Reference Video 2 Structure)
(function () {
  const S = window.WHRStore;
  const API = window.WHRApi;
  const ED = window.WHREditor;

  let activeProjectId = null;
  let activeFile = null;
  let activeObjectUrl = null;
  let activeVoiceUrl = null;
  let activeVoiceBlob = null;
  let jobAbort = null;
  let toastTimer = null;
  let waitingSW = null;

  const VOICES = [
    { id: "Kore", name: "Kore", desc: "Gemini TTS · အမျိုးသမီး" },
    { id: "Aoede", name: "Aoede", desc: "Gemini TTS · နွေးထွေး" },
    { id: "Charon", name: "Charon", desc: "Gemini TTS · အမျိုးသား" },
    { id: "Fenrir", name: "Fenrir", desc: "Gemini TTS · အားမာန်" },
    { id: "Puck", name: "Puck", desc: "Gemini TTS · သွက်လက်" },
    { id: "my-MM-NilarNeural", name: "Nilar", desc: "edge-tts (VPS only)" },
    { id: "my-MM-ThihaNeural", name: "Thiha", desc: "edge-tts (VPS only)" },
  ];

  const BUILTIN_FONTS = [
    { id: "Noto Sans Myanmar", label: "မင်္ဂလာပါ", desc: "Noto Sans Myanmar · Clean" },
    { id: "Padauk", label: "မင်္ဂလာပါ", desc: "Padauk · Regular" },
    { id: "Akkhayar Brush", label: "မင်္ဂလာပါ", desc: "Akkhayar Brush · 01" },
    { id: "AJ 02", label: "မင်္ဂလာပါ", desc: "AJ 02 · Display" },
    { id: "KoZ 033 Uni Black", label: "မင်္ဂလာပါ", desc: "KoZ 033 Uni Black · 03" },
    { id: "KoZ 033 Uni", label: "မင်္ဂလာပါ", desc: "KoZ 033 Uni · 04" },
    { id: "KoZ 033 Uni Extra Light", label: "မင်္ဂလာပါ", desc: "KoZ 033 Extra Light · 06" },
    { id: "KoZ 033 Uni Medium", label: "မင်္ဂလာပါ", desc: "KoZ 033 Medium · 08" },
    { id: "Myanmar Ponenyet", label: "မင်္ဂလာပါ", desc: "Myanmar Ponenyet · 13" },
    { id: "Pyidaungsu", label: "မင်္ဂလာပါ", desc: "Pyidaungsu · Standard" },
    { id: "Myanmar3", label: "မင်္ဂလာပါ", desc: "Myanmar3 · Classic" },
  ];

  function isOwner() { const s = S.getSession(); return Boolean(s && s.role === "owner"); }

  function toast(msg, isErr = false) {
    const el = document.getElementById("toastBox");
    el.textContent = msg;
    el.className = "toast show" + (isErr ? " error" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3500);
  }

  function openModal(title, fn) {
    document.getElementById("modalTitle").textContent = title;
    const body = document.getElementById("modalBody");
    body.innerHTML = "";
    fn(body);
    document.getElementById("modalBackdrop").classList.add("open");
  }
  function closeModal() { document.getElementById("modalBackdrop").classList.remove("open"); }

  function currentProject() { return activeProjectId ? S.getProjectById(activeProjectId) : null; }
  function ensureActiveProject() {
    let p = currentProject();
    if (!p) {
      const list = S.getProjects();
      if (list.length) {
        p = list[0];
        activeProjectId = p.id;
      } else {
        p = S.createProject({ title: "Wai Hla Recap" });
        activeProjectId = p.id;
        renderJobsList();
      }
    }
    return p;
  }
  function savePatch(patch) {
    if (!activeProjectId) {
      const p = ensureActiveProject();
      activeProjectId = p.id;
    }
    return S.updateProject(activeProjectId, patch);
  }

  // Active license check — auto-logout if expired or disabled by Owner
  let remoteControlCache = null;
  async function fetchRemoteControl() {
    const url = (S.getOwnerConfig().syncUrl || "").trim();
    if (!url) return remoteControlCache;
    try {
      const res = await fetch(url + (url.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" });
      if (res.ok) remoteControlCache = await res.json();
    } catch {}
    return remoteControlCache;
  }

  function forceLogout(reason) {
    S.saveSession(null);
    activeProjectId = null;
    document.getElementById("viewWorkspace").classList.add("hidden");
    document.getElementById("topbarControls").classList.add("hidden");
    document.getElementById("viewLogin").classList.remove("hidden");
    const err = document.getElementById("loginErrorBox");
    if (err) {
      err.textContent = reason;
      err.classList.remove("hidden");
    }
    toast(reason, true);
  }

  async function enforceSessionValidity(checkRemote = false) {
    const sess = S.getSession();
    if (!sess) return false;
    if (sess.role === "owner") return true;

    if (sess.expiresAt > 0 && Date.now() > sess.expiresAt) {
      forceLogout("Access Key သက်တမ်းကုန်သွားသဖြင့် အလိုအလျောက် ထွက်လိုက်ပါပြီ။ Owner ထံ ဆက်သွယ်ပါ။");
      return false;
    }
    const issued = S.getIssuedKeys().find((k) => k.key === sess.key);
    if (issued && !issued.enabled) {
      forceLogout("ဒီ Access Key ကို Owner မှ ပိတ်လိုက်သဖြင့် အလိုအလျောက် ထွက်လိုက်ပါပြီ။");
      return false;
    }
    if (checkRemote) {
      const rc = await fetchRemoteControl();
      if (rc) {
        if (rc.latestVersion && rc.latestVersion !== S.APP_VERSION) {
          checkUpdateBanner(rc.latestVersion, rc.updateNote);
        }
        if (Array.isArray(rc.revokedKeys) && rc.revokedKeys.includes(sess.key)) {
          forceLogout("ဒီ Access Key ကို Owner မှ ပိတ်လိုက်သဖြင့် အလိုအလျောက် ထွက်လိုက်ပါပြီ။");
          return false;
        }
      }
    }
    return true;
  }

  function updateKeyBadge() {
    const g = S.getGeminiKeys().length;
    const q = S.getGroqKeys().length;
    document.getElementById("topKeyCount").textContent = `G:${g} · Q:${q}`;
  }

  function runtimeSettings() {
    const gKeys = S.getGeminiKeys();
    const qKeys = S.getGroqKeys();
    const cfg = S.getOwnerConfig();
    return {
      geminiApiKey: gKeys[0] || "",
      geminiApiKeys: gKeys,
      groqApiKey: qKeys[0] || "",
      groqApiKeys: qKeys,
      vpsUrl: cfg.vpsUrl || "",
      groqModel: cfg.groqModel || "whisper-large-v3-turbo",
      geminiScriptModel: cfg.geminiScriptModel || "gemini-2.5-flash",
      geminiTtsModel: cfg.geminiTtsModel || "gemini-3.8-flash-tts",
    };
  }

  function switchTab(tab) {
    document.querySelectorAll(".nav-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `panel-${tab}`));
    document.getElementById("previewToolHint").textContent = tab === "studio" ? "Preview ပေါ်မှာ ဆွဲပြင်ပါ" : "Preview";
    if (tab === "studio") ED.renderStudioTool();
    if (tab === "script") renderScriptPanel();
    if (tab === "voice") renderVoicePanel();
    if (tab === "subtitle") renderSubtitlePanel();
    if (tab === "settings") renderSettingsPanel();
    if (tab === "media") renderJobsList();
  }

  function enterWorkspace() {
    document.getElementById("viewLogin").classList.add("hidden");
    document.getElementById("viewWorkspace").classList.remove("hidden");
    document.getElementById("topbarControls").classList.remove("hidden");
    document.getElementById("drOwnerBtn").classList.toggle("hidden", !isOwner());
    document.getElementById("drawerVerLabel").textContent = S.APP_VERSION;
    const tvb = document.getElementById("topVerBadge"); if (tvb) tvb.textContent = "v" + S.APP_VERSION;
    updateKeyBadge();

    const list = S.getProjects();
    if (!activeProjectId && list.length) activeProjectId = list[0].id;
    renderJobsList();
    ED.renderPreview();
    syncModeStrip();
    checkUpdateBanner();
  }

  function checkUpdateBanner(remoteVer, remoteNote) {
    const cfg = S.getOwnerConfig();
    const target = remoteVer || cfg.latestVersion || S.APP_VERSION;
    const seen = S.getSeenVersion();
    const dismissed = S.getDismissedVersion();
    if ((seen !== target || (seen && seen !== S.APP_VERSION)) && dismissed !== target) {
      document.getElementById("updateBannerTitle").textContent = `Update v${target} ရောက်ပါပြီ`;
      document.getElementById("updateBannerMsg").textContent = remoteNote || cfg.updateNote || "ဗားရှင်းအသစ်ကို Update လုပ်ပြီး အသုံးပြုနိုင်ပါတယ်။";
      document.getElementById("updateBanner").classList.remove("hidden");
    }
  }

  function syncModeStrip() {
    const p = currentProject();
    const m = p?.mode || "recap";
    document.querySelectorAll(".mode-tab").forEach((b) => b.classList.toggle("active", b.dataset.mode === m));
  }

  function renderJobsList() {
    const list = S.getProjects();
    document.getElementById("jobsCountBadge").textContent = `${list.length} ခု`;
    const box = document.getElementById("jobsListContainer");
    if (!list.length) {
      box.innerHTML = `<p class="help" style="text-align:center;">Video မရှိသေးပါ။ အပေါ်က <strong>Video ထည့်မယ်</strong> ကို နှိပ်ပါ။</p>`;
      return;
    }
    box.innerHTML = list.map((p) => `
      <div class="job-card" style="${p.id === activeProjectId ? "border-color:var(--accent-2);" : ""}">
        <div class="job-row">
          <div class="job-thumb">🎬</div>
          <div class="job-info">
            <div class="job-title">${p.title}</div>
            <div class="job-meta">${p.mode} · ${S.fmtTime(p.durationSec)} · ${p.segments?.length || 0} seg</div>
          </div>
          <span class="badge ${p.segments?.length ? "ok" : ""}">${p.segments?.length ? "ပြီးပါပြီ" : "အဆင်သင့်"}</span>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" style="flex:1;" data-jopen="${p.id}">▶ ဖွင့်မယ်</button>
          <button class="btn btn-secondary btn-sm" data-jsrt="${p.id}">.SRT</button>
          <button class="btn btn-danger btn-sm" data-jdel="${p.id}">🗑️</button>
        </div>
      </div>
    `).join("");

    box.querySelectorAll("[data-jopen]").forEach((b) => b.onclick = () => {
      activeProjectId = b.dataset.jopen;
      syncModeStrip();
      ED.renderPreview();
      renderJobsList();
      toast(`"${currentProject()?.title}" ကို ရွေးလိုက်ပါပြီ။`);
    });
    box.querySelectorAll("[data-jsrt]").forEach((b) => b.onclick = () => {
      const pr = S.getProjectById(b.dataset.jsrt);
      if (!pr?.segments?.length) return toast("Subtitle မရှိသေးပါ။", true);
      S.downloadText(`${pr.title.replace(/\s+/g, "_")}.srt`, S.buildSrt(pr.segments));
    });
    box.querySelectorAll("[data-jdel]").forEach((b) => b.onclick = () => {
      S.deleteProject(b.dataset.jdel);
      if (activeProjectId === b.dataset.jdel) activeProjectId = S.getProjects()[0]?.id || null;
      renderJobsList(); ED.renderPreview();
    });
  }

  function renderScriptPanel() {
    const p = currentProject();
    if (!p) return;
    document.getElementById("transcriptInput").value = p.transcript || "";
    const list = document.getElementById("segmentsList");
    const segs = p.segments || [];
    if (!segs.length) { list.innerHTML = `<p class="help">Script မရှိသေးပါ။ Start နှိပ်ပြီး ဇာတ်ညွှန်းထုတ်ရင် ဒီမှာ ပေါ်ပါမယ်။</p>`; return; }
    list.innerHTML = segs.map((s, i) => `
      <div class="seg-item">
        <div class="card-head"><span class="badge">#${i + 1} · ${Number(s.start).toFixed(1)}s - ${Number(s.end).toFixed(1)}s</span><button class="btn btn-danger btn-sm" data-dseg="${i}">ဖျက်</button></div>
        <textarea data-nseg="${i}">${s.narration || ""}</textarea>
      </div>
    `).join("");
    list.querySelectorAll("[data-nseg]").forEach((t) => t.oninput = () => {
      segs[Number(t.dataset.nseg)].narration = t.value;
      savePatch({ segments: segs }); ED.renderPreview();
    });
    list.querySelectorAll("[data-dseg]").forEach((b) => b.onclick = () => {
      segs.splice(Number(b.dataset.dseg), 1);
      savePatch({ segments: segs }); renderScriptPanel(); ED.renderPreview();
    });
  }

  function setProgress(step, msg, done, total, pct, elapsed, eta, err = "") {
    document.getElementById("progStepTitle").textContent = step;
    document.getElementById("progDoingText").textContent = msg;
    document.getElementById("progPctBadge").textContent = `${Math.round(pct)}%`;
    document.getElementById("progFillBar").style.width = `${Math.min(100, Math.max(0, pct))}%`;
    document.getElementById("progChunksVal").textContent = `${done} / ${total}`;
    document.getElementById("progElapsedVal").textContent = S.fmtTime(elapsed);
    document.getElementById("progEtaVal").textContent = eta != null && isFinite(eta) ? S.fmtTime(eta) : "--";
    const eb = document.getElementById("progErrBox");
    eb.textContent = err; eb.classList.toggle("hidden", !err);
  }

  async function runPipeline() {
    let p = currentProject();
    if (!p) { p = S.createProject({ title: "Wai Hla Recap" }); activeProjectId = p.id; renderJobsList(); }
    switchTab("script");

    const st = runtimeSettings();
    if (!st.geminiApiKey) {
      toast("Settings ထဲမှာ ကိုယ်ပိုင် Gemini API Key အရင်ထည့်ပါ။", true);
      openSettingsModal();
      return;
    }

    if (jobAbort) jobAbort.abort();
    jobAbort = new AbortController();
    const tStart = Date.now();
    document.getElementById("stopJobBtn").classList.remove("hidden");
    const elapsed = () => (Date.now() - tStart) / 1000;

    try {
      let transcript = document.getElementById("transcriptInput").value.trim();
      const timings = { ...(p.stepTimings || {}) };

      if (!transcript && activeFile && st.groqApiKey) {
        const t0 = Date.now();
        setProgress("Transcribe", "Groq whisper-large-v3-turbo နဲ့ စာပြောင်းနေပါတယ်...", 0, 2, 25, elapsed(), 20);
        const tr = await API.transcribeWithGroq(activeFile, st, {
          signal: jobAbort.signal,
          onChunk: (idx, tot, msg) => setProgress("Transcribe", msg, idx, tot, 15 + (idx / Math.max(1, tot)) * 30, elapsed(), null),
          onWait: (sec, att, msg) => setProgress("Transcribe (Wait)", `${msg} (${sec}s · #${att})`, 0, 2, 25, elapsed(), sec),
        });
        transcript = tr.text;
        timings.transcribe = Number(((Date.now() - t0) / 1000).toFixed(1));
        savePatch({ transcript, durationSec: tr.duration || p.durationSec, stepTimings: timings });
        document.getElementById("transcriptInput").value = transcript;
      }

      const t1 = Date.now();
      setProgress("Script", "Key frames နမူနာ ထုတ်နေပါတယ်...", 1, 2, 55, elapsed(), 12);
      const keyFrames = activeObjectUrl ? await API.sampleKeyFrames(document.getElementById("previewVideo"), 4) : [];

      setProgress("Script", "Gemini နဲ့ မြန်မာဇာတ်ညွှန်း ရေးနေပါတယ်...", 1, 2, 75, elapsed(), 8);
      const segments = await API.generateScriptWithGemini({
        project: currentProject(), transcript, keyFrames, settings: st, signal: jobAbort.signal,
        onProgress: (idx, tot, msg) => setProgress("အနှစ်ချုပ်", msg, idx, tot, 55 + (idx / Math.max(1, tot)) * 20, elapsed(), null),
        onWait: (sec, att, msg) => setProgress("Script (Wait)", `${msg} (${sec}s · #${att})`, 1, 2, 75, elapsed(), sec),
      });
      timings.script = Number(((Date.now() - t1) / 1000).toFixed(1));
      timings.total = Number(((timings.transcribe || 0) + (timings.script || 0) + (timings.voice || 0) + (timings.render || 0)).toFixed(1));
      savePatch({ segments, transcript, stepTimings: timings });
      setProgress("ပြီးဆုံး", `ဇာတ်ညွှန်း ${segments.length} ပိုဒ် ထုတ်ပြီးပါပြီ။`, 2, 2, 100, elapsed(), 0);
      renderScriptPanel(); renderJobsList(); ED.renderPreview();
      toast(`ဇာတ်ညွှန်း ${segments.length} ပိုဒ် အဆင်သင့်ဖြစ်ပါပြီ။`);
    } catch (err) {
      if (err.name === "AbortError") setProgress("ရပ်တန့်ပြီး", "ရပ်တန့်လိုက်ပါပြီ။", 0, 2, 0, elapsed(), null);
      else setProgress("အမှား", "လုပ်ဆောင်မှု ရပ်သွားပါတယ်။", 0, 2, 0, elapsed(), null, err.message);
    } finally {
      document.getElementById("stopJobBtn").classList.add("hidden");
    }
  }

  function renderVoicePanel() {
    const p = ensureActiveProject();
    document.getElementById("voiceEngineSelect").value = p.ttsProvider || "gemini";
    document.getElementById("voiceSpeedSlider").value = String(p.ttsSpeed ?? 1.0);
    document.getElementById("voiceSpeedVal").textContent = `${Number(p.ttsSpeed ?? 1.0).toFixed(2)}x`;
    document.getElementById("voiceVolSlider").value = String(p.voiceVolume ?? 1.0);
    document.getElementById("voiceVolVal").textContent = `${Math.round((p.voiceVolume ?? 1.0) * 100)}%`;
    document.getElementById("voiceOffsetSlider").value = String(p.voiceOffset ?? 0);
    document.getElementById("voiceOffsetVal").textContent = `${Number(p.voiceOffset ?? 0).toFixed(1)}s`;
    document.getElementById("origVolSlider").value = String(p.origVolume ?? 0.15);
    document.getElementById("origVolVal").textContent = `${Math.round((p.origVolume ?? 0.15) * 100)}%`;
    document.getElementById("voiceSelectedLabel").textContent = `${p.ttsVoice || "Kore"} · ${Number(p.ttsSpeed ?? 1).toFixed(1)}x`;

    const grid = document.getElementById("voiceGrid");
    grid.innerHTML = VOICES.map((v) => `
      <div class="voice-card ${p.ttsVoice === v.id ? "active" : ""}" data-vid="${v.id}">
        <strong>${v.name}</strong><span>${v.desc}</span>
      </div>
    `).join("");
    grid.querySelectorAll("[data-vid]").forEach((el) => el.onclick = () => {
      savePatch({ ttsVoice: el.dataset.vid }); renderVoicePanel();
    });
  }

  function renderSubtitlePanel() {
    const p = ensureActiveProject();
    const sub = { ...S.defaultEditConfig().subtitle, ...(p?.editConfig?.subtitle || {}) };
    p.editConfig.subtitle = sub;
    document.getElementById("subEmbedSwitch").classList.toggle("on", !!sub.enabled);
    document.getElementById("subBoxSwitch").classList.toggle("on", sub.boxEnabled !== false);
    document.getElementById("subFontSizeInput").value = sub.fontSize || 15;
    document.getElementById("subColorInput").value = sub.color || "#ffffff";
    document.getElementById("subBgColorInput").value = sub.bgColor || "#000000";
    document.getElementById("subBgOpSlider").value = String(sub.bgOpacity ?? 0.65);
    document.getElementById("subBgOpVal").textContent = `${Math.round((sub.bgOpacity ?? 0.65) * 100)}%`;
    document.getElementById("subBoxWidthSlider").value = String(sub.boxWidthPct ?? 86);
    document.getElementById("subBoxWidthVal").textContent = sub.boxWidth === "auto" ? "Fit" : `${sub.boxWidthPct ?? 86}%`;
    document.getElementById("subPadXSlider").value = String(sub.paddingX ?? 12);
    document.getElementById("subPadXVal").textContent = String(sub.paddingX ?? 12);
    document.getElementById("subPadYSlider").value = String(sub.paddingY ?? 6);
    document.getElementById("subPadYVal").textContent = String(sub.paddingY ?? 6);
    document.getElementById("subRadiusSlider").value = String(sub.borderRadius ?? 8);
    document.getElementById("subRadiusVal").textContent = String(sub.borderRadius ?? 8);
    document.getElementById("subLineHSlider").value = String(sub.lineHeight ?? 1.4);
    document.getElementById("subLineHVal").textContent = Number(sub.lineHeight ?? 1.4).toFixed(2);
    document.getElementById("subOutSwitch").classList.toggle("on", sub.outlineEnabled !== false);
    document.getElementById("subOutColorInput").value = sub.outlineColor || "#000000";
    document.getElementById("subOutWSlider").value = String(sub.outlineWidth ?? 2);
    document.getElementById("subOutWVal").textContent = String(sub.outlineWidth ?? 2);
    document.querySelectorAll("[data-subpos]").forEach((b) => b.classList.toggle("active", Math.abs(Number(b.dataset.subpos) - (sub.y ?? 0.78)) < 0.12));
    document.querySelectorAll("[data-substyle]").forEach((b) => b.classList.toggle("active", b.dataset.substyle === (sub.style || "box")));
    document.querySelectorAll("[data-subalign]").forEach((b) => b.classList.toggle("active", b.dataset.subalign === (sub.align || "center")));
    document.querySelectorAll("[data-subw]").forEach((b) => {
      const m = b.dataset.subw;
      const isAct = (m === "auto" && sub.boxWidth === "auto") || (m === "mid" && sub.boxWidth === "fixed" && sub.boxWidthPct <= 75) || (m === "long" && sub.boxWidth === "fixed" && sub.boxWidthPct > 75);
      b.classList.toggle("active", isAct);
    });

    const allFonts = [...BUILTIN_FONTS, ...S.getCustomFonts().map((f) => ({ id: f.name, label: "မင်္ဂလာပါ", desc: `${f.name} · Custom` }))];
    const fg = document.getElementById("fontGrid");
    fg.innerHTML = allFonts.map((f) => `
      <div class="font-card ${sub.font === f.id ? "active" : ""}" data-fname="${f.id}">
        <strong style="font-family:'${f.id}',sans-serif;">${f.label}</strong><span>${f.desc}</span>
      </div>
    `).join("");
    fg.querySelectorAll("[data-fname]").forEach((el) => el.onclick = () => {
      const cfg = p.editConfig || S.defaultEditConfig();
      cfg.subtitle.font = el.dataset.fname; savePatch({ editConfig: cfg }); renderSubtitlePanel(); ED.renderPreview();
    });
  }

  function renderSettingsPanel() {
    const p = currentProject();
    if (!p) return;
    document.getElementById("setLangSelect").value = p.outputLang || "my";
    document.getElementById("setStyleSelect").value = p.style || "standard";
    document.getElementById("setMinutesSelect").value = String(p.targetMinutes || 5);
    document.getElementById("setCustomStyleInput").value = p.customStyle || "";
    document.querySelectorAll("[data-flow]").forEach((b) => b.classList.toggle("active", (b.dataset.flow === "review") === !!p.reviewScript));
    document.querySelectorAll("[data-pause]").forEach((b) => b.classList.toggle("active", b.dataset.pause === (p.pauseMode || "natural")));
    const tm = p.stepTimings || {};
    const fm = (v) => v > 0 ? S.fmtTime(v) : "--";
    document.getElementById("tTrans").textContent = fm(tm.transcribe);
    document.getElementById("tScript").textContent = fm(tm.script);
    document.getElementById("tVoice").textContent = fm(tm.voice);
    document.getElementById("tRender").textContent = fm(tm.render);
    document.getElementById("tTotal").textContent = fm(tm.total);
  }

  // FULL SETTINGS MODAL (matches Video 2: Gemini Pool + Groq Pool + License + Version + 10 Themes + Owner Admin Contact!)
  function openSettingsModal() {
    const sess = S.getSession();
    const cfg = S.getOwnerConfig();
    const currentTheme = S.getTheme();
    const gKeys = S.getGeminiKeys();
    const qKeys = S.getGroqKeys();

    openModal(`Settings · v${S.APP_VERSION}`, (body) => {
      body.innerHTML = `
        <div class="card">
          <div class="card-head"><h3>Gemini API key</h3><span class="badge">${gKeys.length}</span></div>
          <div style="display:flex; gap:6px;"><input class="input" id="addGKeyInp" placeholder="AIza... / AQ...." /><button class="btn btn-primary btn-sm" id="addGKeyBtn">ထည့်</button></div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            ${gKeys.map((k, i) => `<div class="api-key-row"><code>${S.maskKey(k)}</code><button class="btn btn-danger btn-sm" data-rmg="${i}">🗑️</button></div>`).join("") || '<p class="help">ကိုယ်ပိုင် Gemini API key ထည့်သုံးပါ (Owner key မပါပါ)။</p>'}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Groq API key</h3><span class="badge">${qKeys.length}</span></div>
          <div style="display:flex; gap:6px;"><input class="input" id="addQKeyInp" placeholder="gsk_..." /><button class="btn btn-primary btn-sm" id="addQKeyBtn">ထည့်</button></div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            ${qKeys.map((k, i) => `<div class="api-key-row"><code>${S.maskKey(k)}</code><button class="btn btn-danger btn-sm" data-rmq="${i}">🗑️</button></div>`).join("") || '<p class="help">ကိုယ်ပိုင် Groq API key ထည့်သုံးပါ (whisper-large-v3-turbo)။</p>'}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>License</h3><span class="badge ok">${S.fmtDate(sess?.expiresAt || 0)}</span></div>
          <div class="api-key-row"><code>${sess?.role === "owner" ? "OWNER-LICENSE" : S.maskKey(sess?.key || "")}</code><span class="help">${sess?.planLabel || ""}${sess?.expiresAt ? ` · ကျန် ${S.daysRemaining(sess.expiresAt)} ရက်` : ""}</span></div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Version</h3><span class="badge">v${S.APP_VERSION}</span></div>
          <p class="help">${cfg.updateNote || ""}</p>
          <div class="grid-2">
            <button class="btn btn-secondary btn-sm" id="modCheckUpd">Update စစ်မယ်</button>
            <button class="btn btn-primary btn-sm" id="modDoUpd">Update လုပ်မယ်</button>
          </div>
        </div>

        <div class="card">
          <h3>Theme · အရောင် (${S.THEMES.length})</h3>
          <div class="theme-grid">
            ${S.THEMES.map((t) => `
              <div class="theme-card ${currentTheme === t.id ? "active" : ""}" data-theme-pick="${t.id}">
                <div class="theme-preview" style="background:${t.bg};">
                  <span class="theme-dot" style="background:${t.a1};"></span>
                  <span class="theme-bar" style="background:${t.a2};"></span>
                </div>
                <strong>${t.name}</strong><span>${t.desc}</span>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="card">
          <h3>အကူအညီ / Owner Admin ဆက်သွယ်ရန်</h3>
          <p class="help">${cfg.contactNote || ""}</p>
          ${cfg.telegramUrl ? `<a class="btn btn-soft btn-block" href="${cfg.telegramUrl}" target="_blank" rel="noopener">✈️ Telegram Support</a>` : `<button class="btn btn-secondary btn-block" id="tgPlaceholder">✈️ Telegram Support (Owner ထည့်ရန်)</button>`}
          ${cfg.messengerUrl ? `<a class="btn btn-soft btn-block" href="${cfg.messengerUrl}" target="_blank" rel="noopener">💬 Messenger Support</a>` : `<button class="btn btn-secondary btn-block" id="msPlaceholder">💬 Messenger Support (Owner ထည့်ရန်)</button>`}
        </div>
      `;

      body.querySelector("#addGKeyBtn").onclick = () => { S.addGeminiKey(body.querySelector("#addGKeyInp").value); updateKeyBadge(); openSettingsModal(); };
      body.querySelectorAll("[data-rmg]").forEach((b) => b.onclick = () => { S.removeGeminiKey(Number(b.dataset.rmg)); updateKeyBadge(); openSettingsModal(); });
      body.querySelector("#addQKeyBtn").onclick = () => { S.addGroqKey(body.querySelector("#addQKeyInp").value); updateKeyBadge(); openSettingsModal(); };
      body.querySelectorAll("[data-rmq]").forEach((b) => b.onclick = () => { S.removeGroqKey(Number(b.dataset.rmq)); updateKeyBadge(); openSettingsModal(); });

      body.querySelectorAll("[data-theme-pick]").forEach((el) => el.onclick = () => {
        S.setTheme(el.dataset.themePick); openSettingsModal();
      });

      body.querySelector("#modCheckUpd").onclick = () => toast(`လက်ရှိ v${S.APP_VERSION} ကို စစ်ဆေးပြီးပါပြီ။`);
      body.querySelector("#modDoUpd").onclick = () => {
        S.setSeenVersion(S.APP_VERSION);
        if (waitingSW) waitingSW.postMessage({ type: "SKIP_WAITING" });
        window.location.reload();
      };
      const tgp = body.querySelector("#tgPlaceholder"); if (tgp) tgp.onclick = () => toast("Owner Admin မှ Telegram link ထည့်ပေးရန် ကျန်ရှိနေပါတယ်။");
      const msp = body.querySelector("#msPlaceholder"); if (msp) msp.onclick = () => toast("Owner Admin မှ Messenger link ထည့်ပေးရန် ကျန်ရှိနေပါတယ်။");
    });
  }

  // OWNER-ONLY PANEL
  function openOwnerModal(tab = "keys") {
    if (!isOwner()) return;
    const cfg = S.getOwnerConfig();
    const keys = S.getIssuedKeys();
    openModal("👑 Owner Control Panel", (body) => {
      const tabs = `<div class="grid-3">
        <button class="btn btn-sm ${tab === "keys" ? "btn-primary" : "btn-secondary"}" data-ot="keys">Keys</button>
        <button class="btn btn-sm ${tab === "admin" ? "btn-primary" : "btn-secondary"}" data-ot="admin">Support/VPS</button>
        <button class="btn btn-sm ${tab === "upd" ? "btn-primary" : "btn-secondary"}" data-ot="upd">Update</button>
      </div>`;
      let inner = "";
      if (tab === "keys") {
        inner = `
          <div class="grid-2">
            <input class="input" id="owNote" placeholder="အမည် / မှတ်ချက်" />
            <select id="owPlan">
              <option value="7D">၇ ရက်</option><option value="1M" selected>၁ လ</option><option value="3M">၃ လ</option>
              <option value="6M">၆ လ</option><option value="1Y">၁ နှစ်</option><option value="LT">တစ်သက်တာ</option>
            </select>
          </div>
          <button class="btn btn-primary btn-block" id="owGenKey">+ Key အသစ် ထုတ်မည်</button>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${keys.map((k) => `
              <div class="owner-key-card">
                <div class="card-head"><strong>${k.note || k.planLabel}</strong><span class="badge ${k.enabled ? "ok" : "err"}">${k.enabled ? "ဖွင့်ထား" : "ပိတ်ထား"}</span></div>
                <div class="owner-key-code">${k.key}</div>
                <span class="help">${k.planLabel} · ${S.fmtDate(k.expiresAt)}</span>
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                  <button class="btn btn-soft btn-sm" data-kc="${k.key}">📋 ကူး</button>
                  <button class="btn btn-secondary btn-sm" data-kt="${k.key}">${k.enabled ? "⛔ ပိတ်" : "✅ ဖွင့်"}</button>
                  <button class="btn btn-secondary btn-sm" data-kr="${k.key}">Reset</button>
                  <button class="btn btn-danger btn-sm" data-kd="${k.key}">🗑️</button>
                </div>
              </div>
            `).join("") || '<p class="help">Key မရှိသေးပါ။</p>'}
          </div>
        `;
      } else if (tab === "admin") {
        inner = `
          <div class="field"><label>Telegram Support Link</label><input class="input" id="owTg" value="${cfg.telegramUrl}" placeholder="https://t.me/yourname" /></div>
          <div class="field"><label>Messenger Support Link</label><input class="input" id="owMs" value="${cfg.messengerUrl}" placeholder="https://m.me/yourpage" /></div>
          <div class="field"><label>VPS Backend URL (FFmpeg / edge-tts)</label><input class="input" id="owVps" value="${cfg.vpsUrl}" placeholder="https://recap.yourdomain.com" /></div>
          <div class="field"><label>Cloud Sync URL (whr-control.json)</label><input class="input" id="owSync" value="${cfg.syncUrl}" placeholder="https://.../whr-control.json" /></div>
          <button class="btn btn-primary btn-block" id="owSaveAdm">သိမ်းမည်</button>
          <button class="btn btn-danger btn-block" id="owLogout">Owner အကောင့်မှ ထွက်မည်</button>
        `;
      } else {
        inner = `
          <div class="field"><label>Version အသစ်</label><input class="input" id="owVer" value="${cfg.latestVersion}" /></div>
          <div class="field"><label>Update အကြောင်းအရာ</label><textarea id="owUpdMsg">${cfg.updateNote || ""}</textarea></div>
          <button class="btn btn-primary btn-block" id="owSaveUpd">Update သတိပေးချက် သိမ်းမည်</button>
          <button class="btn btn-soft btn-block" id="owExpJson">📤 whr-control.json ထုတ်ယူ</button>
        `;
      }
      body.innerHTML = tabs + inner;
      body.querySelectorAll("[data-ot]").forEach((b) => b.onclick = () => openOwnerModal(b.dataset.ot));
      if (tab === "keys") {
        body.querySelector("#owGenKey").onclick = () => {
          const rec = S.generateAccessKey(body.querySelector("#owPlan").value, body.querySelector("#owNote").value);
          navigator.clipboard?.writeText(rec.key).catch(() => {});
          toast(`Key ထုတ်ပြီး ကူးပြီးပါပြီ: ${rec.key}`); openOwnerModal("keys");
        };
        body.querySelectorAll("[data-kc]").forEach((b) => b.onclick = () => { navigator.clipboard?.writeText(b.dataset.kc).catch(() => {}); toast("Key ကူးပြီးပါပြီ။"); });
        body.querySelectorAll("[data-kt]").forEach((b) => b.onclick = () => { S.toggleIssuedKey(b.dataset.kt); openOwnerModal("keys"); });
        body.querySelectorAll("[data-kr]").forEach((b) => b.onclick = () => { S.resetKeyDevice(b.dataset.kr); toast("Device binding reset ပြီးပါပြီ။"); openOwnerModal("keys"); });
        body.querySelectorAll("[data-kd]").forEach((b) => b.onclick = () => { S.deleteIssuedKey(b.dataset.kd); openOwnerModal("keys"); });
      } else if (tab === "admin") {
        body.querySelector("#owSaveAdm").onclick = () => {
          S.saveOwnerConfig({
            telegramUrl: body.querySelector("#owTg").value.trim(),
            messengerUrl: body.querySelector("#owMs").value.trim(),
            vpsUrl: body.querySelector("#owVps").value.trim(),
            syncUrl: body.querySelector("#owSync").value.trim(),
          });
          toast("Owner အချက်အလက် သိမ်းပြီးပါပြီ။");
        };
        body.querySelector("#owLogout").onclick = () => { S.saveSession(null); closeModal(); location.reload(); };
      } else {
        body.querySelector("#owSaveUpd").onclick = () => {
          S.saveOwnerConfig({ latestVersion: body.querySelector("#owVer").value.trim() || S.APP_VERSION, updateNote: body.querySelector("#owUpdMsg").value.trim() });
          toast("Update အသိပေးချက် သိမ်းပြီးပါပြီ။");
        };
        body.querySelector("#owExpJson").onclick = () => {
          const payload = JSON.stringify({ latestVersion: cfg.latestVersion, updateNote: cfg.updateNote, revokedKeys: S.getIssuedKeys().filter((k) => !k.enabled).map((k) => k.key) }, null, 2);
          S.downloadText("whr-control.json", payload, "application/json");
          toast("whr-control.json ဒေါင်းလုဒ်ပြီးပါပြီ။");
        };
      }
    });
  }

  function bindAll() {
    document.getElementById("loginSubmitBtn").onclick = async () => {
      const val = document.getElementById("loginKeyInput").value.trim();
      const err = document.getElementById("loginErrorBox");
      err.classList.add("hidden");
      const res = await S.verifyLoginKey(val);
      if (!res.ok) { err.textContent = res.error; err.classList.remove("hidden"); return; }
      S.saveSession(res); S.setSeenVersion(S.APP_VERSION); enterWorkspace();
    };

    document.getElementById("topKeysBtn").onclick = openSettingsModal;
    document.getElementById("startPipelineBtn").onclick = runPipeline;
    document.getElementById("openDrawerBtn").onclick = () => document.getElementById("drawerBackdrop").classList.add("open");
    document.getElementById("closeDrawerBtn").onclick = () => document.getElementById("drawerBackdrop").classList.remove("open");
    document.getElementById("drawerBackdrop").onclick = (e) => { if (e.target.id === "drawerBackdrop") e.target.classList.remove("open"); };
    document.getElementById("drStudioBtn").onclick = () => { document.getElementById("drawerBackdrop").classList.remove("open"); switchTab("studio"); };
    document.getElementById("drSettingsBtn").onclick = () => { document.getElementById("drawerBackdrop").classList.remove("open"); openSettingsModal(); };
    document.getElementById("drOwnerBtn").onclick = () => { document.getElementById("drawerBackdrop").classList.remove("open"); openOwnerModal("keys"); };
    document.getElementById("drSupportBtn").onclick = () => { document.getElementById("drawerBackdrop").classList.remove("open"); openSettingsModal(); };
    document.getElementById("drCheckUpdateBtn").onclick = async () => {
      toast(`လက်ရှိ Version v${S.APP_VERSION} · Update စစ်နေပါတယ်...`);
      try {
        if ("serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) await reg.update();
        }
        await enforceSessionValidity(true);
        document.getElementById("updateBannerTitle").textContent = `Version v${S.APP_VERSION}`;
        document.getElementById("updateBannerMsg").textContent = S.getOwnerConfig().updateNote || "";
        document.getElementById("updateBanner").classList.remove("hidden");
      } catch {}
    };
    document.getElementById("closeModalBtn").onclick = closeModal;
    document.getElementById("modalBackdrop").onclick = (e) => { if (e.target.id === "modalBackdrop") closeModal(); };

    document.getElementById("updateNowBtn").onclick = () => { S.setSeenVersion(S.APP_VERSION); if (waitingSW) waitingSW.postMessage({ type: "SKIP_WAITING" }); location.reload(); };
    document.getElementById("updateLaterBtn").onclick = () => { S.setDismissedVersion(S.getOwnerConfig().latestVersion || S.APP_VERSION); document.getElementById("updateBanner").classList.add("hidden"); };

    document.querySelectorAll(".nav-tab").forEach((b) => b.onclick = () => switchTab(b.dataset.tab));
    document.querySelectorAll(".mode-tab").forEach((b) => b.onclick = () => {
      if (!currentProject()) { const np = S.createProject({ mode: b.dataset.mode }); activeProjectId = np.id; }
      savePatch({ mode: b.dataset.mode }); syncModeStrip(); renderJobsList();
    });
    document.querySelectorAll(".studio-tool[data-stool]").forEach((b) => b.onclick = () => ED.renderStudioTool(b.dataset.stool));

    const vid = document.getElementById("previewVideo");
    const vTrack = document.getElementById("voiceTrackAudio");
    const syncVoiceTime = () => {
      if (!activeVoiceUrl || !vTrack) return;
      const p = currentProject();
      const offset = Number(p?.voiceOffset || 0);
      vTrack.volume = Math.max(0, Math.min(1, Number(p?.voiceVolume ?? 1)));
      vTrack.playbackRate = Number(p?.ttsSpeed ?? 1);
      const target = vid.currentTime - offset;
      if (target >= 0 && target <= (vTrack.duration || 99999)) {
        if (Math.abs(vTrack.currentTime - target) > 0.25) vTrack.currentTime = target;
        if (!vid.paused && vTrack.paused) vTrack.play().catch(() => {});
      } else if (!vTrack.paused) {
        vTrack.pause();
      }
    };
    document.getElementById("playPauseBtn").onclick = () => {
      if (!vid.src) return;
      if (vid.paused) {
        vid.volume = Number(currentProject()?.origVolume ?? 0.15);
        vid.play();
        syncVoiceTime();
      } else {
        vid.pause();
        if (vTrack && !vTrack.paused) vTrack.pause();
      }
    };
    document.getElementById("muteToggleBtn").onclick = (e) => { vid.muted = !vid.muted; e.target.textContent = vid.muted ? "🔇" : "🔊"; };
    vid.addEventListener("timeupdate", () => {
      document.getElementById("videoTimeLabel").textContent = `${S.fmtTime(vid.currentTime)} / ${S.fmtTime(vid.duration)}`;
      ED.updateLiveSubtitle(vid.currentTime);
      syncVoiceTime();
    });
    vid.addEventListener("pause", () => { if (vTrack && !vTrack.paused) vTrack.pause(); });
    vid.addEventListener("seeked", () => { ED.updateLiveSubtitle(vid.currentTime); syncVoiceTime(); });

    document.getElementById("videoFileInput").onchange = (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      activeFile = f;
      if (activeObjectUrl) URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = URL.createObjectURL(f);
      vid.src = activeObjectUrl; vid.classList.remove("hidden");
      document.getElementById("previewEmpty").classList.add("hidden");
      vid.onloadedmetadata = () => {
        const p = S.createProject({ title: f.name.replace(/\.[^.]+$/, ""), mode: document.querySelector(".mode-tab.active")?.dataset.mode || "recap", sourceName: f.name, sourceSize: f.size, durationSec: vid.duration || 0 });
        activeProjectId = p.id;
        const b = document.getElementById("selectedFileBanner");
        b.textContent = `အဆင်သင့် · ${f.name} (${(f.size / (1024 * 1024)).toFixed(1)} MB) · ${S.fmtTime(vid.duration)}`;
        b.classList.remove("hidden");
        renderJobsList(); ED.renderPreview();
      };
    };

    document.getElementById("runScriptNowBtn").onclick = runPipeline;
    document.getElementById("stopJobBtn").onclick = () => { if (jobAbort) jobAbort.abort(); };
    document.getElementById("addSegBtn").onclick = () => {
      const p = currentProject(); if (!p) return;
      const segs = [...(p.segments || [])]; const end = segs.length ? Number(segs[segs.length - 1].end) : 0;
      segs.push({ start: end, end: end + 5, narration: "" });
      savePatch({ segments: segs }); renderScriptPanel();
    };
    document.getElementById("transcriptInput").oninput = (e) => savePatch({ transcript: e.target.value });
    document.getElementById("exportSrtBtn").onclick = () => { const p = currentProject(); if (p?.segments?.length) S.downloadText(`${p.title}.srt`, S.buildSrt(p.segments)); else toast("Script မရှိသေးပါ။", true); };
    document.getElementById("exportAssBtn").onclick = () => { const p = currentProject(); if (p?.segments?.length) S.downloadText(`${p.title}.ass`, S.buildAss(p.segments, p.editConfig)); else toast("Script မရှိသေးပါ။", true); };

    const loadVoiceBlobIntoSync = (blob, label) => {
      if (activeVoiceUrl) URL.revokeObjectURL(activeVoiceUrl);
      activeVoiceBlob = blob;
      activeVoiceUrl = URL.createObjectURL(blob);
      const vt = document.getElementById("voiceTrackAudio");
      vt.src = activeVoiceUrl; vt.classList.remove("hidden");
      const ban = document.getElementById("voiceTrackBanner");
      ban.textContent = `Voice အဆင်သင့် · ${label}`; ban.classList.remove("hidden");
      document.getElementById("dlVoiceWavBtn").classList.remove("hidden");
      document.getElementById("removeVoiceBtn").classList.remove("hidden");
    };
    document.getElementById("voiceFileInput").onchange = (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      loadVoiceBlobIntoSync(f, `${f.name} (${(f.size / (1024 * 1024)).toFixed(1)} MB)`);
      toast("အပြင်က Voice ဖိုင် ထည့်ပြီးပါပြီ။ Preview ဖွင့်ပြီး ချိန်နိုင်ပါတယ်။");
    };
    document.getElementById("dlVoiceWavBtn").onclick = () => {
      if (!activeVoiceBlob) return;
      const a = document.createElement("a");
      a.href = activeVoiceUrl; a.download = `${(currentProject()?.title || "voice").replace(/\s+/g, "_")}_voice.wav`;
      document.body.appendChild(a); a.click(); a.remove();
    };
    document.getElementById("removeVoiceBtn").onclick = () => {
      if (activeVoiceUrl) URL.revokeObjectURL(activeVoiceUrl);
      activeVoiceUrl = null; activeVoiceBlob = null;
      const vt = document.getElementById("voiceTrackAudio"); vt.pause(); vt.removeAttribute("src"); vt.classList.add("hidden");
      document.getElementById("voiceTrackBanner").classList.add("hidden");
      document.getElementById("dlVoiceWavBtn").classList.add("hidden");
      document.getElementById("removeVoiceBtn").classList.add("hidden");
    };
    const setOffset = (v) => {
      const c = Math.max(-10, Math.min(10, Number(v.toFixed(1))));
      document.getElementById("voiceOffsetSlider").value = String(c);
      document.getElementById("voiceOffsetVal").textContent = `${c.toFixed(1)}s`;
      savePatch({ voiceOffset: c }); syncVoiceTime();
    };
    document.getElementById("voiceOffsetSlider").oninput = (e) => setOffset(Number(e.target.value));
    document.getElementById("offsetMinusBtn").onclick = () => setOffset(Number(currentProject()?.voiceOffset || 0) - 0.5);
    document.getElementById("offsetZeroBtn").onclick = () => setOffset(0);
    document.getElementById("offsetPlusBtn").onclick = () => setOffset(Number(currentProject()?.voiceOffset || 0) + 0.5);
    document.getElementById("voiceVolSlider").oninput = (e) => { const v = Number(e.target.value); document.getElementById("voiceVolVal").textContent = `${Math.round(v * 100)}%`; savePatch({ voiceVolume: v }); if (vTrack) vTrack.volume = v; };
    document.getElementById("voiceSpeedSlider").oninput = (e) => { const v = Number(e.target.value); document.getElementById("voiceSpeedVal").textContent = `${v.toFixed(2)}x`; savePatch({ ttsSpeed: v }); if (vTrack) vTrack.playbackRate = v; renderVoicePanel(); };
    document.getElementById("origVolSlider").oninput = (e) => { const v = Number(e.target.value); document.getElementById("origVolVal").textContent = `${Math.round(v * 100)}%`; savePatch({ origVolume: v }); vid.volume = v; };
    document.getElementById("voiceEngineSelect").onchange = (e) => savePatch({ ttsProvider: e.target.value });
    document.getElementById("genFullVoiceBtn").onclick = async () => {
      const p = ensureActiveProject();
      if (!p.segments?.length) return toast("Script မရှိသေးပါ။ Script အရင်ထုတ်ပါ။", true);
      const st = runtimeSettings();
      if (!st.geminiApiKeys?.length) return toast("Settings ထဲမှာ ကိုယ်ပိုင် Gemini API Key ထည့်ပါ။", true);
      const statusEl = document.getElementById("voiceBatchStatus");
      try {
        statusEl.textContent = "Gemini TTS နဲ့ Script အသံထုတ်နေပါတယ်...";
        const blob = await API.synthesizeSegmentsBatch(p.segments, {
          voice: p.ttsVoice || "Kore",
          pauseMs: p.pauseMode === "continuous" ? 80 : 350,
          settings: st,
          onProgress: (_i, _t, msg) => { statusEl.textContent = msg; },
          onWait: (sec, _a, msg) => { statusEl.textContent = `${msg} (${sec}s)`; },
        });
        loadVoiceBlobIntoSync(blob, `Gemini TTS (${p.ttsVoice || "Kore"}) · ${(blob.size / (1024 * 1024)).toFixed(2)} MB`);
        toast("Script တစ်ပုဒ်လုံး အသံထုတ်ပြီး Sync Player ထဲ ထည့်ပြီးပါပြီ။");
      } catch (err) {
        statusEl.textContent = err.message;
        toast(err.message, true);
      }
    };
    document.getElementById("voicePreviewBtn").onclick = async () => {
      const st = runtimeSettings();
      if (!st.geminiApiKey) return toast("Settings ထဲမှာ ကိုယ်ပိုင် Gemini API Key ထည့်ပါ။", true);
      try {
        const blob = await API.synthesizeWithGeminiTts({ text: document.getElementById("voicePreviewInput").value.trim() || "မင်္ဂလာပါ", voice: currentProject()?.ttsVoice || "Kore", settings: st });
        const au = document.getElementById("voicePreviewAudio"); au.src = URL.createObjectURL(blob); au.classList.remove("hidden"); au.play().catch(() => {});
      } catch (err) { toast(err.message, true); }
    };

    document.getElementById("subEmbedSwitch").onclick = () => { const p = ensureActiveProject(); p.editConfig.subtitle.enabled = !p.editConfig.subtitle.enabled; savePatch({ editConfig: p.editConfig }); renderSubtitlePanel(); ED.renderPreview(); };
    document.getElementById("subFontSizeInput").oninput = (e) => { const p = ensureActiveProject(); p.editConfig.subtitle.fontSize = Number(e.target.value) || 15; savePatch({ editConfig: p.editConfig }); ED.renderPreview(); };
    document.getElementById("subColorInput").oninput = (e) => { const p = ensureActiveProject(); p.editConfig.subtitle.color = e.target.value; savePatch({ editConfig: p.editConfig }); ED.renderPreview(); };
    const updSub = (fn) => { const p = ensureActiveProject(); p.editConfig.subtitle = { ...S.defaultEditConfig().subtitle, ...(p.editConfig.subtitle || {}) }; fn(p.editConfig.subtitle); savePatch({ editConfig: p.editConfig }); ED.renderPreview(); };
    document.getElementById("subBoxSwitch").onclick = () => { updSub((s) => { s.boxEnabled = s.boxEnabled === false; }); renderSubtitlePanel(); };
    document.getElementById("subBgColorInput").oninput = (e) => updSub((s) => { s.bgColor = e.target.value; });
    document.getElementById("subBgOpSlider").oninput = (e) => { document.getElementById("subBgOpVal").textContent = `${Math.round(Number(e.target.value) * 100)}%`; updSub((s) => { s.bgOpacity = Number(e.target.value); }); };
    document.querySelectorAll("[data-subw]").forEach((b) => b.onclick = () => {
      const m = b.dataset.subw;
      updSub((s) => {
        if (m === "auto") s.boxWidth = "auto";
        else if (m === "mid") { s.boxWidth = "fixed"; s.boxWidthPct = 70; }
        else { s.boxWidth = "fixed"; s.boxWidthPct = 92; }
      });
      renderSubtitlePanel();
    });
    document.getElementById("subBoxWidthSlider").oninput = (e) => { const v = Number(e.target.value); document.getElementById("subBoxWidthVal").textContent = `${v}%`; updSub((s) => { s.boxWidth = "fixed"; s.boxWidthPct = v; }); };
    document.getElementById("subPadXSlider").oninput = (e) => { const v = Number(e.target.value); document.getElementById("subPadXVal").textContent = String(v); updSub((s) => { s.paddingX = v; }); };
    document.getElementById("subPadYSlider").oninput = (e) => { const v = Number(e.target.value); document.getElementById("subPadYVal").textContent = String(v); updSub((s) => { s.paddingY = v; }); };
    document.getElementById("subRadiusSlider").oninput = (e) => { const v = Number(e.target.value); document.getElementById("subRadiusVal").textContent = String(v); updSub((s) => { s.borderRadius = v; }); };
    document.getElementById("subLineHSlider").oninput = (e) => { const v = Number(e.target.value); document.getElementById("subLineHVal").textContent = v.toFixed(2); updSub((s) => { s.lineHeight = v; }); };
    document.querySelectorAll("[data-subalign]").forEach((b) => b.onclick = () => { updSub((s) => { s.align = b.dataset.subalign; }); renderSubtitlePanel(); });
    document.getElementById("subOutSwitch").onclick = () => { updSub((s) => { s.outlineEnabled = s.outlineEnabled === false; }); renderSubtitlePanel(); };
    document.getElementById("subOutColorInput").oninput = (e) => updSub((s) => { s.outlineColor = e.target.value; });
    document.getElementById("subOutWSlider").oninput = (e) => { const v = Number(e.target.value); document.getElementById("subOutWVal").textContent = String(v); updSub((s) => { s.outlineWidth = v; }); };
    document.querySelectorAll("[data-subpos]").forEach((b) => b.onclick = () => { const p = ensureActiveProject(); p.editConfig.subtitle.y = Number(b.dataset.subpos); savePatch({ editConfig: p.editConfig }); renderSubtitlePanel(); ED.renderPreview(); });
    document.querySelectorAll("[data-substyle]").forEach((b) => b.onclick = () => { const p = ensureActiveProject(); p.editConfig.subtitle.style = b.dataset.substyle; savePatch({ editConfig: p.editConfig }); renderSubtitlePanel(); ED.renderPreview(); });
    document.getElementById("dlSrtSubBtn").onclick = () => document.getElementById("exportSrtBtn").click();
    document.getElementById("dlAssSubBtn").onclick = () => document.getElementById("exportAssBtn").click();
    const finishSubtitle = () => {
      const p = ensureActiveProject();
      savePatch({ editConfig: p.editConfig });
      ED.renderPreview();
      switchTab("studio");
      ED.renderStudioTool("crop");
      toast("စာတန်း ဆက်တင် သိမ်းပြီး Studio သို့ ပြန်သွားပါပြီ။");
    };
    document.getElementById("subSaveReturnBtn").onclick = finishSubtitle;
    document.getElementById("subDoneTopBtn").onclick = finishSubtitle;
    document.getElementById("customFontInput").onchange = (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader(); r.onload = async () => {
        const fname = f.name.replace(/\.[^.]+$/, "");
        try { const ff = new FontFace(fname, `url(${r.result})`); await ff.load(); document.fonts.add(ff); } catch {}
        S.addCustomFont(fname, r.result); toast(`Font "${fname}" ထည့်ပြီးပါပြီ။`); renderSubtitlePanel();
      }; r.readAsDataURL(f);
    };

    document.getElementById("setLangSelect").onchange = (e) => savePatch({ outputLang: e.target.value });
    document.getElementById("setStyleSelect").onchange = (e) => savePatch({ style: e.target.value });
    document.getElementById("setMinutesSelect").onchange = (e) => savePatch({ targetMinutes: Number(e.target.value) });
    document.getElementById("setCustomStyleInput").oninput = (e) => savePatch({ customStyle: e.target.value });
    document.querySelectorAll("[data-flow]").forEach((b) => b.onclick = () => { savePatch({ reviewScript: b.dataset.flow === "review" }); renderSettingsPanel(); });
    document.querySelectorAll("[data-pause]").forEach((b) => b.onclick = () => { savePatch({ pauseMode: b.dataset.pause }); renderSettingsPanel(); });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    S.migrateLegacyStorage();
    S.setTheme(S.getTheme());
    ED.init({ getProject: ensureActiveProject, savePatch, toast });
    bindAll();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").then((reg) => {
        if (reg.waiting) waitingSW = reg.waiting;
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              waitingSW = nw; checkUpdateBanner(S.APP_VERSION);
            }
          });
        });
      }).catch(() => {});
    }
    if (S.getSession()) {
      const ok = await enforceSessionValidity(true);
      if (ok) enterWorkspace();
    }
    // Check expiry & Owner disable status periodically and whenever app resumes
    setInterval(() => { if (S.getSession()) enforceSessionValidity(true); }, 30000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && S.getSession()) enforceSessionValidity(true);
    });
    window.addEventListener("focus", () => {
      if (S.getSession()) enforceSessionValidity(false);
    });
  });
})();
