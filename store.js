// Wai Hla Recap v4.0.0 — Storage, License Keys, Separate Gemini/Groq Key Pools, Themes & Subtitles
(function () {
  const APP_VERSION = "4.0.0";
  const OWNER_KEY_HASH = "e3f726e00c88c4046a789b74042a2aad40962dc294b94470bab97f8253f9454c";
  const KEY_SIGN_SALT = "WHR_SIGN_V3_STUDIO_991";

  // Permanent version-independent storage keys so app updates NEVER reset login or data
  const KEYS = {
    DEVICE_ID: "whr_device_uid_perm",
    GEMINI_KEYS: "whr_gemini_keys_perm",
    GROQ_KEYS: "whr_groq_keys_perm",
    THEME: "whr_theme_perm",
    CUSTOM_FONTS: "whr_custom_fonts_perm",
    OWNER_CONFIG: "whr_owner_config_perm",
    OWNER_KEYS: "whr_owner_issued_keys_perm",
    KEY_BINDINGS: "whr_key_bindings_perm",
    SESSION: "whr_session_perm",
    PROJECTS: "whr_projects_perm",
    PRESETS: "whr_presets_perm",
    DEFAULT_PRESET_ID: "whr_default_preset_perm",
    SEEN_VERSION: "whr_seen_version_perm",
    DISMISSED_VERSION: "whr_dismissed_version_perm",
  };

  const LEGACY_MAP = [
    ["whr_device_uid_perm", ["whr_device_uid_v3", "whr_device_uid_v2", "whr_device_uid"]],
    ["whr_gemini_keys_perm", ["whr_gemini_keys_v3", "whr_gemini_keys_v2"]],
    ["whr_groq_keys_perm", ["whr_groq_keys_v3", "whr_groq_keys_v2"]],
    ["whr_theme_perm", ["whr_theme_v3", "whr_theme_v2"]],
    ["whr_custom_fonts_perm", ["whr_custom_fonts_v3", "whr_custom_fonts_v2"]],
    ["whr_owner_config_perm", ["whr_owner_config_v3", "whr_owner_config_v2"]],
    ["whr_owner_issued_keys_perm", ["whr_owner_issued_keys_v3", "whr_owner_issued_keys_v2"]],
    ["whr_key_bindings_perm", ["whr_key_bindings_v3", "whr_key_bindings_v2"]],
    ["whr_session_perm", ["whr_session_v3", "whr_session_v2"]],
    ["whr_projects_perm", ["whr_projects_v3", "whr_projects_v2"]],
    ["whr_presets_perm", ["whr_presets_v3", "whr_presets_v2"]],
    ["whr_default_preset_perm", ["whr_default_preset_v3", "whr_default_preset_v2"]],
    ["whr_seen_version_perm", ["whr_seen_version_v3", "whr_seen_version_v2"]],
    ["whr_dismissed_version_perm", ["whr_dismissed_version_v3", "whr_dismissed_version_v2"]],
  ];

  function migrateLegacyStorage() {
    try {
      LEGACY_MAP.forEach(([targetKey, oldKeys]) => {
        if (localStorage.getItem(targetKey) !== null) return;
        for (const oldKey of oldKeys) {
          const val = localStorage.getItem(oldKey);
          if (val !== null) {
            localStorage.setItem(targetKey, val);
            break;
          }
        }
      });
    } catch (e) {
      console.warn("Storage migration skipped:", e);
    }
  }
  migrateLegacyStorage();

  const PLANS = {
    "7D": { label: "၇ ရက်", days: 7 },
    "1M": { label: "၁ လ", days: 30 },
    "3M": { label: "၃ လ", days: 90 },
    "6M": { label: "၆ လ", days: 180 },
    "1Y": { label: "၁ နှစ်", days: 365 },
    "LT": { label: "တစ်သက်တာ", days: 0 },
  };

  const THEMES = [
    { id: "sapphire", name: "Sapphire", desc: "Midnight navy (Blue)", bg: "#07122a", a1: "#2563eb", a2: "#38bdf8" },
    { id: "aqua", name: "Aqua", desc: "Deep ocean", bg: "#051923", a1: "#0891b2", a2: "#22d3ee" },
    { id: "violet", name: "Violet", desc: "Indigo night", bg: "#110a24", a1: "#7c3aed", a2: "#a855f7" },
    { id: "gold", name: "Gold", desc: "Espresso black", bg: "#171209", a1: "#d97706", a2: "#fbbf24" },
    { id: "platinum", name: "Platinum", desc: "Neutral graphite", bg: "#13171d", a1: "#475569", a2: "#cbd5e1" },
    { id: "crimson", name: "Crimson", desc: "Wine black", bg: "#1c0a10", a1: "#be123c", a2: "#fb7185" },
    { id: "ember", name: "Ember", desc: "Burnt umber", bg: "#1d0f08", a1: "#ea580c", a2: "#fb923c" },
    { id: "rose", name: "Rose", desc: "Plum black", bg: "#1c0c1a", a1: "#db2777", a2: "#f472b6" },
    { id: "emerald", name: "Emerald", desc: "Deep forest", bg: "#071c15", a1: "#059669", a2: "#34d399" },
    { id: "sunset", name: "Sunset", desc: "Coral to magenta", bg: "#1e0d18", a1: "#f43f5e", a2: "#fb923c" },
  ];

  const DEFAULT_OWNER_CONFIG = {
    vpsUrl: "",
    syncUrl: "",
    telegramUrl: "",
    messengerUrl: "",
    contactNote: "Owner / Admin ဆက်သွယ်ရန် link ကို Owner Panel ထဲတွင် ထည့်နိုင်ပါသည်။",
    groqModel: "whisper-large-v3-turbo",
    geminiScriptModel: "gemini-2.5-flash",
    geminiTtsModel: "gemini-3.8-flash-tts",
    chunkSeconds: 20,
    latestVersion: APP_VERSION,
    updateNote: "v4.0.0: Re-Recap mode, Groq ဖိုင်အရှည် chunk, Gemini Key rotation, Gemini Batch TTS, Voice Import + Sync, Subtitle Box အပြည့်အစုံ ချိန်ညှိနိုင်ပါပြီ။",
  };

  function defaultEditConfig() {
    return {
      cropEnabled: false,
      cropRatio: "orig",
      crop: { x: 0.05, y: 0.05, w: 0.90, h: 0.90 },
      canvasRatio: "9:16",
      bgMode: "blur",
      bgColor: "#000000",
      bgBlur: 40,
      blurBoxes: [],
      logo: { enabled: false, dataUrl: "", x: 0.04, y: 0.04, w: 0.22, opacity: 0.92 },
      cover: { enabled: false, text: "", color: "#fde047" },
      effects: {
        recapEnhance: false,
        flip: false,
        watermarkEnabled: false,
        watermarkText: "@mychannel",
        watermarkX: 0.05,
        watermarkY: 0.06,
        marqueeEnabled: false,
        marqueeText: "Subscribe လုပ်ပြီး အားပေးကြပါဦး",
        marqueePos: "bottom",
      },
      subtitle: {
        enabled: true,
        font: "Noto Sans Myanmar",
        y: 0.78,
        fontSize: 15,
        color: "#ffffff",
        style: "box",
        boxEnabled: true,
        bgColor: "#000000",
        bgOpacity: 0.65,
        boxWidth: "auto",
        boxWidthPct: 86,
        paddingX: 12,
        paddingY: 6,
        borderRadius: 8,
        align: "center",
        lineHeight: 1.4,
        outlineEnabled: true,
        outlineColor: "#000000",
        outlineWidth: 2,
      },
    };
  }

  function load(k, fb) {
    try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; } catch { return fb; }
  }
  function save(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); }
  }
  function uid(p = "id") { return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`; }

  function getDeviceId() {
    let id = localStorage.getItem(KEYS.DEVICE_ID);
    if (!id) { id = uid("PHN").toUpperCase(); localStorage.setItem(KEYS.DEVICE_ID, id); }
    return id;
  }

  async function sha256Hex(str) {
    const buf = new TextEncoder().encode(str);
    const hash = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function shortSign(payload) {
    let h1 = 0x811c9dc5, h2 = 0x27d4eb2f;
    const data = `${payload}|${KEY_SIGN_SALT}`;
    for (let i = 0; i < data.length; i++) {
      const c = data.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193);
      h2 = Math.imul(h2 ^ c, 0x85ebca6b);
    }
    return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).toUpperCase().slice(0, 6).padEnd(6, "X");
  }

  function generateAccessKey(planCode, note = "") {
    const plan = PLANS[planCode] ? planCode : "1M";
    const meta = PLANS[plan];
    const now = Date.now();
    const expiresAt = meta.days > 0 ? now + meta.days * 86400 * 1000 : 0;
    const expB36 = expiresAt > 0 ? Math.floor(expiresAt / 1000).toString(36).toUpperCase() : "LIFE";
    const nonce = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "0");
    const core = `${plan}-${expB36}-${nonce}`;
    const key = `WHR-${core}-${shortSign(core)}`;
    const rec = { key, plan, planLabel: meta.label, note: note.trim(), createdAt: now, expiresAt, enabled: true, boundDeviceId: "" };
    const list = getIssuedKeys(); list.unshift(rec); save(KEYS.OWNER_KEYS, list);
    return rec;
  }

  function parseAccessKey(raw) {
    const key = (raw || "").trim().toUpperCase();
    const p = key.split("-");
    if (p.length !== 5 || p[0] !== "WHR" || !PLANS[p[1]]) return null;
    if (shortSign(`${p[1]}-${p[2]}-${p[3]}`) !== p[4]) return null;
    const expiresAt = p[2] === "LIFE" ? 0 : parseInt(p[2], 36) * 1000;
    if (p[2] !== "LIFE" && (!Number.isFinite(expiresAt) || expiresAt <= 0)) return null;
    return { key, plan: p[1], planLabel: PLANS[p[1]].label, expiresAt };
  }

  function getIssuedKeys() { return load(KEYS.OWNER_KEYS, []); }
  function saveIssuedKeys(l) { save(KEYS.OWNER_KEYS, l); }
  function toggleIssuedKey(key) { const l = getIssuedKeys().map((i) => i.key === key ? { ...i, enabled: !i.enabled } : i); saveIssuedKeys(l); return l; }
  function resetKeyDevice(key) {
    const l = getIssuedKeys().map((i) => i.key === key ? { ...i, boundDeviceId: "" } : i); saveIssuedKeys(l);
    const b = load(KEYS.KEY_BINDINGS, {}); delete b[key]; save(KEYS.KEY_BINDINGS, b);
    return l;
  }
  function deleteIssuedKey(key) { saveIssuedKeys(getIssuedKeys().filter((i) => i.key !== key)); }

  async function verifyLoginKey(raw, remoteRevoked = new Set()) {
    const clean = (raw || "").trim().toUpperCase();
    if (!clean) return { ok: false, error: "Access Key ရိုက်ထည့်ပေးပါ။" };
    if ((await sha256Hex(clean)) === OWNER_KEY_HASH) {
      return { ok: true, role: "owner", key: "OWNER", plan: "OWNER", planLabel: "Owner", expiresAt: 0 };
    }
    const parsed = parseAccessKey(clean);
    if (!parsed) return { ok: false, error: "Access Key မမှန်ပါ။ ပြန်စစ်ပါ။" };
    if (remoteRevoked.has(clean)) return { ok: false, error: "ဒီ Key ကို Owner မှ ပိတ်ထားပါတယ်။" };
    const issued = getIssuedKeys().find((i) => i.key === clean);
    if (issued && !issued.enabled) return { ok: false, error: "ဒီ Key ကို Owner မှ ပိတ်ထားပါတယ်။" };
    if (parsed.expiresAt > 0 && Date.now() > parsed.expiresAt) return { ok: false, error: "ဒီ Key သက်တမ်းကုန်သွားပါပြီ။" };

    const devId = getDeviceId();
    const bindings = load(KEYS.KEY_BINDINGS, {});
    if ((issued && issued.boundDeviceId && issued.boundDeviceId !== devId) || (bindings[clean] && bindings[clean] !== devId)) {
      return { ok: false, error: "ဒီ Key ကို တခြားဖုန်းတစ်လုံးတွင် အသုံးပြုပြီးသားဖြစ်ပါတယ်။" };
    }
    bindings[clean] = devId; save(KEYS.KEY_BINDINGS, bindings);
    if (issued) { issued.boundDeviceId = devId; saveIssuedKeys(getIssuedKeys().map((i) => i.key === clean ? issued : i)); }
    return { ok: true, role: "user", ...parsed, deviceId: devId };
  }

  // Separate Gemini & Groq API Key Pools (per-device BYOK)
  function getGeminiKeys() { return load(KEYS.GEMINI_KEYS, []); }
  function addGeminiKey(key) {
    const clean = (key || "").trim(); if (!clean) return getGeminiKeys();
    const list = getGeminiKeys();
    if (!list.includes(clean)) { list.push(clean); save(KEYS.GEMINI_KEYS, list); }
    return list;
  }
  function removeGeminiKey(idx) {
    const list = getGeminiKeys(); list.splice(idx, 1); save(KEYS.GEMINI_KEYS, list); return list;
  }

  function getGroqKeys() { return load(KEYS.GROQ_KEYS, []); }
  function addGroqKey(key) {
    const clean = (key || "").trim(); if (!clean) return getGroqKeys();
    const list = getGroqKeys();
    if (!list.includes(clean)) { list.push(clean); save(KEYS.GROQ_KEYS, list); }
    return list;
  }
  function removeGroqKey(idx) {
    const list = getGroqKeys(); list.splice(idx, 1); save(KEYS.GROQ_KEYS, list); return list;
  }

  function maskKey(k) {
    if (!k || k.length < 10) return "••••";
    return `${k.slice(0, 7)}...${k.slice(-4)}`;
  }

  function getTheme() { return localStorage.getItem(KEYS.THEME) || "sapphire"; }
  function setTheme(id) { localStorage.setItem(KEYS.THEME, id); document.documentElement.setAttribute("data-theme", id); }

  function getCustomFonts() { return load(KEYS.CUSTOM_FONTS, []); }
  function addCustomFont(name, dataUrl) {
    const list = getCustomFonts().filter((f) => f.name !== name);
    list.push({ name, dataUrl });
    save(KEYS.CUSTOM_FONTS, list);
    return list;
  }

  function getOwnerConfig() { return { ...DEFAULT_OWNER_CONFIG, ...load(KEYS.OWNER_CONFIG, {}) }; }
  function saveOwnerConfig(p) { const n = { ...getOwnerConfig(), ...p }; save(KEYS.OWNER_CONFIG, n); return n; }

  function getSession() { return load(KEYS.SESSION, null); }
  function saveSession(s) { if (!s) localStorage.removeItem(KEYS.SESSION); else save(KEYS.SESSION, s); }

  function getProjects() { return load(KEYS.PROJECTS, []); }
  function saveProjects(l) { save(KEYS.PROJECTS, l); }
  function getProjectById(id) { return getProjects().find((p) => p.id === id) || null; }

  function createProject(data = {}) {
    const defId = localStorage.getItem(KEYS.DEFAULT_PRESET_ID);
    const defPreset = defId ? getPresets().find((x) => x.id === defId) : null;
    const editCfg = defPreset ? JSON.parse(JSON.stringify(defPreset.config)) : defaultEditConfig();
    const p = {
      id: uid("job"),
      title: data.title || "ဗီဒီယိုအသစ်",
      mode: data.mode || "recap",
      style: data.style || "standard",
      targetMinutes: Number(data.targetMinutes) || 5,
      reviewScript: data.reviewScript !== false,
      pauseMode: data.pauseMode || "natural",
      outputLang: data.outputLang || "my",
      status: "ready",
      sourceName: data.sourceName || "",
      sourceSize: data.sourceSize || 0,
      sourceUrl: data.sourceUrl || "",
      durationSec: data.durationSec || 0,
      transcript: "",
      segments: [],
      customStyle: "",
      ttsProvider: "gemini",
      ttsVoice: "Kore",
      ttsSpeed: 1.0,
      voiceVolume: 1.0,
      voiceOffset: 0.0,
      origVolume: 0.15,
      editConfig: editCfg,
      stepTimings: { transcribe: 0, script: 0, voice: 0, render: 0, total: 0 },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const l = getProjects(); l.unshift(p); saveProjects(l); return p;
  }

  function updateProject(id, patch) {
    const l = getProjects(); const idx = l.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    l[idx] = { ...l[idx], ...patch, updatedAt: Date.now() };
    saveProjects(l); return l[idx];
  }
  function deleteProject(id) { saveProjects(getProjects().filter((p) => p.id !== id)); }

  function getPresets() { return load(KEYS.PRESETS, []); }
  function savePreset(name, config) {
    const l = getPresets(); const item = { id: uid("pre"), name: name.trim(), config, createdAt: Date.now() };
    l.unshift(item); save(KEYS.PRESETS, l); return item;
  }
  function deletePreset(id) { save(KEYS.PRESETS, getPresets().filter((p) => p.id !== id)); }
  function getDefaultPresetId() { return localStorage.getItem(KEYS.DEFAULT_PRESET_ID) || ""; }
  function setDefaultPresetId(id) { if (!id) localStorage.removeItem(KEYS.DEFAULT_PRESET_ID); else localStorage.setItem(KEYS.DEFAULT_PRESET_ID, id); }

  function getSeenVersion() { return localStorage.getItem(KEYS.SEEN_VERSION) || ""; }
  function setSeenVersion(v) { localStorage.setItem(KEYS.SEEN_VERSION, v); }
  function getDismissedVersion() { return localStorage.getItem(KEYS.DISMISSED_VERSION) || ""; }
  function setDismissedVersion(v) { localStorage.setItem(KEYS.DISMISSED_VERSION, v); }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
  }
  function fmtDate(ts) {
    return ts ? new Date(ts).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" }) : "တစ်သက်တာ";
  }
  function daysRemaining(expiresAt) {
    if (!expiresAt) return null;
    const diff = expiresAt - Date.now();
    if (diff <= 0) return 0;
    return Math.ceil(diff / 86400000);
  }

  function fmtSrtTime(sec) {
    const ms = Math.max(0, Math.round((Number(sec) || 0) * 1000));
    return `${String(Math.floor(ms / 3600000)).padStart(2, "0")}:${String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0")}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`;
  }
  function fmtAssTime(sec) {
    const cs = Math.max(0, Math.round((Number(sec) || 0) * 100));
    return `${Math.floor(cs / 360000)}:${String(Math.floor((cs % 360000) / 6000)).padStart(2, "0")}:${String(Math.floor((cs % 6000) / 100)).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
  }
  function buildSrt(segs) {
    return (segs || []).map((s, i) => (s.narration || "").trim() ? `${i + 1}\n${fmtSrtTime(s.start)} --> ${fmtSrtTime(s.end)}\n${s.narration.trim()}\n` : "").filter(Boolean).join("\n");
  }
  function hexToAssColor(hex, alpha = 0) {
    const clean = String(hex || "#ffffff").replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0").slice(0, 6);
    const r = full.slice(0, 2).toUpperCase();
    const g = full.slice(2, 4).toUpperCase();
    const b = full.slice(4, 6).toUpperCase();
    const a = Math.max(0, Math.min(255, Math.round(alpha))).toString(16).padStart(2, "0").toUpperCase();
    return `&H${a}${b}${g}${r}`;
  }

  function buildAss(segs, cfg) {
    const sub = { ...defaultEditConfig().subtitle, ...((cfg && cfg.subtitle) || {}) };
    const ar = (cfg && cfg.canvasRatio) || "9:16";
    const w = ar === "16:9" ? 1920 : ar === "4:3" ? 1440 : 1080;
    const h = ar === "9:16" ? 1920 : ar === "3:4" ? 1440 : 1080;
    const fs = Math.round((sub.fontSize || 15) * (w / 360));
    const mv = Math.round(h * (1 - (sub.y ?? 0.78)));
    const useBox = sub.boxEnabled !== false && sub.style === "box";
    const bs = useBox ? 3 : 1;
    const primCol = hexToAssColor(sub.color || "#ffffff", 0);
    const outCol = useBox ? hexToAssColor(sub.bgColor || "#000000", (1 - (sub.bgOpacity ?? 0.65)) * 255) : hexToAssColor(sub.outlineColor || "#000000", 0);
    const backCol = hexToAssColor(sub.bgColor || "#000000", (1 - (sub.bgOpacity ?? 0.65)) * 255);
    const alignMap = { left: 1, center: 2, right: 3 };
    const assAlign = alignMap[sub.align] || 2;
    const outlineW = useBox ? Math.max(1, Math.round((sub.paddingY || 6) * 0.5)) : (sub.outlineEnabled === false ? 0 : (sub.outlineWidth ?? 2));
    const sideMargin = sub.boxWidth === "fixed" ? Math.round((w * (1 - (sub.boxWidthPct || 86) / 100)) / 2) : 48;
    const header = `[Script Info]\nTitle: Wai Hla Recap\nScriptType: v4.00+\nPlayResX: ${w}\nPlayResY: ${h}\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,${sub.font || "Noto Sans Myanmar"},${fs},${primCol},${primCol},${outCol},${backCol},-1,0,0,0,100,100,0,0,${bs},${outlineW},0,${assAlign},${sideMargin},${sideMargin},${mv},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
    const body = (segs || []).map((s) => (s.narration || "").trim() ? `Dialogue: 0,${fmtAssTime(s.start)},${fmtAssTime(s.end)},Default,,0,0,0,,${s.narration.replace(/\r?\n/g, "\\N").trim()}` : "").filter(Boolean).join("\n");
    return header + body + "\n";
  }
  function downloadText(name, content, mime = "text/plain;charset=utf-8") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  window.WHRStore = {
    APP_VERSION, PLANS, THEMES, defaultEditConfig,
    getDeviceId, generateAccessKey, getIssuedKeys, toggleIssuedKey, resetKeyDevice, deleteIssuedKey, verifyLoginKey,
    getGeminiKeys, addGeminiKey, removeGeminiKey, getGroqKeys, addGroqKey, removeGroqKey, maskKey,
    getTheme, setTheme, getCustomFonts, addCustomFont,
    getOwnerConfig, saveOwnerConfig, getSession, saveSession,
    getProjects, getProjectById, createProject, updateProject, deleteProject,
    getPresets, savePreset, deletePreset, getDefaultPresetId, setDefaultPresetId,
    getSeenVersion, setSeenVersion, getDismissedVersion, setDismissedVersion,
    migrateLegacyStorage, fmtTime, fmtDate, daysRemaining, buildSrt, buildAss, downloadText, uid,
  };
})();
