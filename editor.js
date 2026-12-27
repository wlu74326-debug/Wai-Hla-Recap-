// Wai Hla Recap v4.0.0 — Clean Studio Preview, Full Crop/Canvas Ratios, Resizable Blur Boxes (1-3), Logo, Cover, Effects & Presets
(function () {
  let getProject = () => null;
  let savePatch = () => {};
  let toast = () => {};
  let activeTool = "crop";

  const RATIO_MAP = {
    orig: { label: "မူရင်း", cls: "ar-orig", res: "Auto × Auto" },
    "9:16": { label: "9:16", cls: "ar-9-16", res: "1080 × 1920" },
    "1:1": { label: "1:1", cls: "ar-1-1", res: "1080 × 1080" },
    "3:4": { label: "3:4", cls: "ar-3-4", res: "1080 × 1440" },
    "4:3": { label: "4:3", cls: "ar-4-3", res: "1440 × 1080" },
    "16:9": { label: "16:9", cls: "ar-16-9", res: "1920 × 1080" },
  };

  function init(hooks) {
    getProject = hooks.getProject;
    savePatch = hooks.savePatch;
    toast = hooks.toast;
  }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  function attachDrag(el, container, onMove) {
    let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    el.addEventListener("pointerdown", (e) => {
      if (e.target.classList.contains("resize-handle")) return;
      dragging = true; el.setPointerCapture(e.pointerId);
      const r = container.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY;
      ox = ((parseFloat(el.style.left) || 0) / 100) * r.width;
      oy = ((parseFloat(el.style.top) || 0) / 100) * r.height;
      e.stopPropagation();
    });
    el.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const r = container.getBoundingClientRect();
      const maxX = Math.max(0, r.width - el.offsetWidth);
      const maxY = Math.max(0, r.height - el.offsetHeight);
      const nx = clamp(ox + (e.clientX - sx), 0, maxX);
      const ny = clamp(oy + (e.clientY - sy), 0, maxY);
      onMove(r.width ? nx / r.width : 0, r.height ? ny / r.height : 0);
    });
    const end = () => { dragging = false; };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  function attachResize(handle, boxEl, container, onResize) {
    let resizing = false, sx = 0, sy = 0, ow = 0, oh = 0;
    handle.addEventListener("pointerdown", (e) => {
      resizing = true; handle.setPointerCapture(e.pointerId);
      sx = e.clientX; sy = e.clientY;
      ow = boxEl.offsetWidth; oh = boxEl.offsetHeight;
      e.stopPropagation();
    });
    handle.addEventListener("pointermove", (e) => {
      if (!resizing) return;
      const r = container.getBoundingClientRect();
      const leftPx = ((parseFloat(boxEl.style.left) || 0) / 100) * r.width;
      const topPx = ((parseFloat(boxEl.style.top) || 0) / 100) * r.height;
      const nw = clamp(ow + (e.clientX - sx), 36, r.width - leftPx);
      const nh = clamp(oh + (e.clientY - sy), 24, r.height - topPx);
      onResize(r.width ? nw / r.width : 0.3, r.height ? nh / r.height : 0.12);
    });
    const end = () => { resizing = false; };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  function updateCheckBadges(cfg) {
    const set = (id, on) => { const el = document.getElementById(id); if (el) el.textContent = on ? "✓" : ""; };
    set("chk-crop", cfg.cropEnabled || cfg.canvasRatio !== "orig");
    set("chk-sub", cfg.subtitle?.enabled);
    set("chk-blur", (cfg.blurBoxes || []).length > 0);
    set("chk-logo", cfg.logo?.enabled && !!cfg.logo?.dataUrl);
    set("chk-cover", cfg.cover?.enabled && !!cfg.cover?.text);
    set("chk-effects", cfg.effects?.recapEnhance || cfg.effects?.flip || cfg.effects?.watermarkEnabled || cfg.effects?.marqueeEnabled);
  }

  function renderPreview() {
    const p = getProject();
    const cfg = (p && p.editConfig) || window.WHRStore.defaultEditConfig();
    const frame = document.getElementById("canvasVideoFrame");
    const bgLayer = document.getElementById("canvasBgLayer");
    const layer = document.getElementById("overlayLayer");
    const vid = document.getElementById("previewVideo");
    const resBadge = document.getElementById("previewResBadge");
    if (!frame || !layer) return;

    const arInfo = RATIO_MAP[cfg.canvasRatio] || RATIO_MAP["9:16"];
    frame.className = `canvas-video-frame ${arInfo.cls}`;
    if (resBadge) resBadge.textContent = arInfo.res;

    // Background mode (Blur / Black / Color)
    if (cfg.bgMode === "color") {
      bgLayer.style.background = cfg.bgColor || "#000000";
      bgLayer.style.filter = "none";
    } else if (cfg.bgMode === "black") {
      bgLayer.style.background = "#000000";
      bgLayer.style.filter = "none";
    } else {
      bgLayer.style.background = "linear-gradient(135deg, #0b1b3a 0%, #1d3b66 50%, #091326 100%)";
      bgLayer.style.filter = `blur(${Math.round((cfg.bgBlur || 40) * 0.25)}px)`;
    }

    // Effects: flip & enhance
    if (vid) {
      vid.classList.toggle("flipped", !!(cfg.effects && cfg.effects.flip));
      vid.style.filter = cfg.effects && cfg.effects.recapEnhance ? "contrast(1.08) saturate(1.15) brightness(1.03)" : "none";
    }

    layer.innerHTML = "";
    updateCheckBadges(cfg);

    // Crop overlay
    if (cfg.cropEnabled) {
      const c = cfg.crop || { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
      const box = document.createElement("div");
      box.className = "ov-item ov-crop";
      box.style.left = `${clamp(c.x, 0, 0.9) * 100}%`;
      box.style.top = `${clamp(c.y, 0, 0.9) * 100}%`;
      box.style.width = `${clamp(c.w, 0.2, 1) * 100}%`;
      box.style.height = `${clamp(c.h, 0.2, 1) * 100}%`;
      const handle = document.createElement("div"); handle.className = "resize-handle";
      box.appendChild(handle);
      attachDrag(box, layer, (x, y) => {
        c.x = Number(x.toFixed(3)); c.y = Number(y.toFixed(3));
        box.style.left = `${c.x * 100}%`; box.style.top = `${c.y * 100}%`;
        savePatch({ editConfig: cfg });
      });
      attachResize(handle, box, layer, (w, h) => {
        c.w = Number(clamp(w, 0.2, 1).toFixed(3)); c.h = Number(clamp(h, 0.2, 1).toFixed(3));
        box.style.width = `${c.w * 100}%`; box.style.height = `${c.h * 100}%`;
        savePatch({ editConfig: cfg });
      });
      layer.appendChild(box);
    }

    // Blur boxes (1-3, properly clamped & resizable!)
    (cfg.blurBoxes || []).forEach((b, idx) => {
      b.w = clamp(Number(b.w) || 0.55, 0.12, 0.98);
      b.h = clamp(Number(b.h) || 0.14, 0.06, 0.65);
      b.x = clamp(Number(b.x) || 0.1, 0, 1 - b.w);
      b.y = clamp(Number(b.y) || 0.65, 0, 1 - b.h);

      const box = document.createElement("div");
      box.className = `ov-item ov-blur${b.feather ? " feathered" : ""}`;
      box.style.left = `${b.x * 100}%`;
      box.style.top = `${b.y * 100}%`;
      box.style.width = `${b.w * 100}%`;
      box.style.height = `${b.h * 100}%`;
      box.style.backdropFilter = `blur(${Math.round((b.strength || 16) * 0.6)}px)`;

      const tag = document.createElement("span");
      tag.className = "ov-blur-tag";
      tag.textContent = `Blur ${idx + 1}`;
      box.appendChild(tag);

      const handle = document.createElement("div");
      handle.className = "resize-handle";
      box.appendChild(handle);

      attachDrag(box, layer, (x, y) => {
        b.x = Number(x.toFixed(3)); b.y = Number(y.toFixed(3));
        box.style.left = `${b.x * 100}%`; box.style.top = `${b.y * 100}%`;
        savePatch({ editConfig: cfg });
      });
      attachResize(handle, box, layer, (w, h) => {
        b.w = Number(clamp(w, 0.12, 1 - b.x).toFixed(3));
        b.h = Number(clamp(h, 0.06, 1 - b.y).toFixed(3));
        box.style.width = `${b.w * 100}%`; box.style.height = `${b.h * 100}%`;
        savePatch({ editConfig: cfg });
      });
      layer.appendChild(box);
    });

    // Logo
    if (cfg.logo?.enabled && cfg.logo.dataUrl) {
      const l = cfg.logo;
      const el = document.createElement("div");
      el.className = "ov-item ov-logo";
      el.style.left = `${clamp(l.x, 0, 0.85) * 100}%`;
      el.style.top = `${clamp(l.y, 0, 0.85) * 100}%`;
      el.style.width = `${clamp(l.w, 0.1, 0.5) * 100}%`;
      el.style.opacity = String(l.opacity ?? 0.92);
      el.innerHTML = `<img src="${l.dataUrl}" alt="Logo" />`;
      attachDrag(el, layer, (x, y) => {
        l.x = Number(x.toFixed(3)); l.y = Number(y.toFixed(3));
        el.style.left = `${l.x * 100}%`; el.style.top = `${l.y * 100}%`;
        savePatch({ editConfig: cfg });
      });
      layer.appendChild(el);
    }

    // Cover text
    if (cfg.cover?.enabled && cfg.cover.text) {
      const cov = document.createElement("div");
      cov.className = "ov-cover";
      cov.style.color = cfg.cover.color || "#fde047";
      cov.textContent = cfg.cover.text;
      layer.appendChild(cov);
    }

    // Watermark
    if (cfg.effects?.watermarkEnabled && cfg.effects.watermarkText) {
      const wm = document.createElement("div");
      wm.className = "ov-item ov-watermark";
      wm.textContent = cfg.effects.watermarkText;
      wm.style.left = `${clamp(cfg.effects.watermarkX ?? 0.05, 0, 0.8) * 100}%`;
      wm.style.top = `${clamp(cfg.effects.watermarkY ?? 0.06, 0, 0.9) * 100}%`;
      attachDrag(wm, layer, (x, y) => {
        cfg.effects.watermarkX = Number(x.toFixed(3));
        cfg.effects.watermarkY = Number(y.toFixed(3));
        wm.style.left = `${cfg.effects.watermarkX * 100}%`;
        wm.style.top = `${cfg.effects.watermarkY * 100}%`;
        savePatch({ editConfig: cfg });
      });
      layer.appendChild(wm);
    }

    // Scrolling marquee (ပြေးစာ)
    if (cfg.effects?.marqueeEnabled && cfg.effects.marqueeText) {
      const mq = document.createElement("div");
      mq.className = "ov-marquee";
      mq.style[cfg.effects.marqueePos === "top" ? "top" : "bottom"] = "2%";
      mq.innerHTML = `<span>${cfg.effects.marqueeText}</span>`;
      layer.appendChild(mq);
    }

    // Subtitle preview (full box customization + live time-sync!)
    if (cfg.subtitle?.enabled) {
      const s = { ...window.WHRStore.defaultEditConfig().subtitle, ...cfg.subtitle };
      const sub = document.createElement("div");
      sub.className = "ov-item ov-subtitle";
      sub.id = "liveSubtitleOverlay";
      const curT = vid && vid.currentTime ? vid.currentTime : 0;
      const segs = p?.segments || [];
      const activeSeg = segs.find((g) => curT >= Number(g.start) && curT <= Number(g.end)) || segs[0];
      const sample = (activeSeg && activeSeg.narration) || "ဒါက စာတန်း နမူနာ ဖြစ်ပါတယ်";
      sub.textContent = sample.slice(0, 120);
      sub.style.top = `${clamp(s.y ?? 0.78, 0.05, 0.90) * 100}%`;
      sub.style.fontSize = `${s.fontSize || 15}px`;
      sub.style.fontFamily = `"${s.font || "Noto Sans Myanmar"}", sans-serif`;
      sub.style.color = s.color || "#ffffff";
      sub.style.textAlign = s.align || "center";
      sub.style.lineHeight = String(s.lineHeight || 1.4);
      sub.style.padding = `${s.paddingY ?? 6}px ${s.paddingX ?? 12}px`;
      sub.style.borderRadius = `${s.borderRadius ?? 8}px`;
      if (s.boxWidth === "fixed") {
        sub.style.width = `${clamp(s.boxWidthPct || 86, 30, 98)}%`;
        sub.style.maxWidth = "98%";
      } else {
        sub.style.width = "fit-content";
        sub.style.maxWidth = "92%";
      }
      const hex = (s.bgColor || "#000000").replace("#", "");
      const fullHex = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex.padEnd(6, "0").slice(0, 6);
      const r = parseInt(fullHex.slice(0, 2), 16) || 0;
      const g = parseInt(fullHex.slice(2, 4), 16) || 0;
      const b = parseInt(fullHex.slice(4, 6), 16) || 0;
      const showBox = s.boxEnabled !== false && s.style === "box";
      if (showBox) {
        sub.style.background = `rgba(${r},${g},${b},${clamp(s.bgOpacity ?? 0.65, 0, 1)})`;
      } else {
        sub.style.background = "transparent";
      }
      if (s.outlineEnabled !== false && (s.outlineWidth ?? 2) > 0) {
        const oc = s.outlineColor || "#000000";
        const ow = s.outlineWidth ?? 2;
        sub.style.textShadow = `0 ${ow}px ${ow * 2}px ${oc}, 0 0 ${ow + 1}px ${oc}, 1px 1px 0 ${oc}, -1px -1px 0 ${oc}`;
      } else {
        sub.style.textShadow = "none";
      }
      attachDrag(sub, layer, (_x, y) => {
        cfg.subtitle.y = Number(clamp(y, 0.05, 0.90).toFixed(3));
        sub.style.top = `${cfg.subtitle.y * 100}%`;
        savePatch({ editConfig: cfg });
      });
      layer.appendChild(sub);
    }
  }

  function renderStudioTool(tool) {
    if (tool === "sub") {
      activeTool = "crop";
      document.querySelector('.nav-tab[data-tab="subtitle"]')?.click();
      return;
    }
    activeTool = tool || activeTool;
    if (activeTool === "sub") activeTool = "crop";
    document.querySelectorAll(".studio-tool[data-stool]").forEach((b) => {
      b.classList.toggle("active", b.dataset.stool === activeTool);
    });
    const card = document.getElementById("studioDetailCard");
    if (!card) return;
    const p = getProject();
    if (!p) { card.innerHTML = `<p class="help">Media tab ကနေ Video တစ်ခု အရင်ရွေးပါ။</p>`; return; }
    const cfg = p.editConfig || window.WHRStore.defaultEditConfig();
    const save = () => { savePatch({ editConfig: cfg }); renderPreview(); };

    if (activeTool === "crop") {
      const cropRatios = ["free", "orig", "9:16", "1:1", "3:4", "4:3", "16:9"];
      const outRatios = ["orig", "9:16", "1:1", "3:4", "4:3", "16:9"];
      const label = (r) => r === "free" ? "Free" : r === "orig" ? "မူရင်း" : r;
      card.innerHTML = `
        <div class="toggle-row">
          <div><strong>Crop သုံးမယ်</strong><p class="help">ဖြတ်ပြီး အချိုးပြောင်း</p></div>
          <div class="switch ${cfg.cropEnabled ? "on" : ""}" id="cropToggle"></div>
        </div>
        <div class="field"><label>ဖြတ်မယ့် အချိုး</label>
          <div class="grid-4">${cropRatios.map((r) => `<button class="ratio-chip ${cfg.cropRatio === r ? "active" : ""}" data-cr="${r}">${label(r)}</button>`).join("")}</div>
        </div>
        <div class="field"><label>ထွက်မယ့် video အချိုး (Canvas)</label>
          <div class="grid-3">${outRatios.map((r) => `<button class="ratio-chip ${cfg.canvasRatio === r ? "active" : ""}" data-ar="${r}">${label(r)}</button>`).join("")}</div>
        </div>
        <div class="field"><label>နောက်ခံ (Background)</label>
          <div class="grid-3">
            <button class="ratio-chip ${cfg.bgMode === "blur" ? "active" : ""}" data-bgm="blur">Blur</button>
            <button class="ratio-chip ${cfg.bgMode === "black" ? "active" : ""}" data-bgm="black">အမည်း</button>
            <button class="ratio-chip ${cfg.bgMode === "color" ? "active" : ""}" data-bgm="color">အရောင်</button>
          </div>
        </div>
        ${cfg.bgMode === "color" ? `<div class="field"><label>နောက်ခံအရောင်</label><input class="input" type="color" id="bgColorInp" value="${cfg.bgColor || "#000000"}" /></div>` : ""}
        ${cfg.bgMode === "blur" ? `<div class="field"><label>နောက်ခံ blur</label><div class="slider-row"><input id="bgBlurSl" type="range" min="0" max="100" value="${cfg.bgBlur || 40}"><span class="slider-val" id="bgBlurVal">${cfg.bgBlur || 40}</span></div></div>` : ""}
        <div class="grid-2" style="margin-top:4px;">
          <button class="btn btn-secondary btn-sm" id="resetCropBtn">↺ Crop ပြန်ချိန်</button>
          <button class="btn btn-primary btn-sm" id="saveCropBtn">✓ သိမ်းမည်</button>
        </div>
      `;
      card.querySelector("#cropToggle").onclick = () => { cfg.cropEnabled = !cfg.cropEnabled; save(); renderStudioTool("crop"); };
      card.querySelector("#resetCropBtn").onclick = () => {
        cfg.cropEnabled = false;
        cfg.cropRatio = "orig";
        cfg.canvasRatio = "9:16";
        cfg.crop = { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
        cfg.bgMode = "blur";
        cfg.bgBlur = 40;
        save();
        toast("Crop ကို မူရင်းအတိုင်း ပြန်ချိန်ပြီးပါပြီ။");
        renderStudioTool("crop");
      };
      card.querySelector("#saveCropBtn").onclick = () => { save(); toast("Crop ဆက်တင် သိမ်းပြီးပါပြီ။"); };
      card.querySelectorAll("[data-cr]").forEach((b) => b.onclick = () => {
        cfg.cropRatio = b.dataset.cr; cfg.cropEnabled = true;
        if (b.dataset.cr === "16:9") cfg.crop = { x: 0.05, y: 0.28, w: 0.9, h: 0.44 };
        else if (b.dataset.cr === "1:1") cfg.crop = { x: 0.1, y: 0.2, w: 0.8, h: 0.6 };
        else cfg.crop = { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
        save(); renderStudioTool("crop");
      });
      card.querySelectorAll("[data-ar]").forEach((b) => b.onclick = () => { cfg.canvasRatio = b.dataset.ar; save(); renderStudioTool("crop"); });
      card.querySelectorAll("[data-bgm]").forEach((b) => b.onclick = () => { cfg.bgMode = b.dataset.bgm; save(); renderStudioTool("crop"); });
      const col = card.querySelector("#bgColorInp"); if (col) col.oninput = (e) => { cfg.bgColor = e.target.value; save(); };
      const bl = card.querySelector("#bgBlurSl"); if (bl) bl.oninput = (e) => { cfg.bgBlur = Number(e.target.value); card.querySelector("#bgBlurVal").textContent = cfg.bgBlur; save(); };
    } else if (activeTool === "blur") {
      const boxes = cfg.blurBoxes || [];
      card.innerHTML = `
        <div class="card-head"><h3>Blur boxes (${boxes.length}/3)</h3><button class="btn btn-soft btn-sm" id="addBlurBoxBtn" ${boxes.length >= 3 ? "disabled" : ""}>+ Blur box ထည့်မည်</button></div>
        <p class="help">Preview ပေါ်က Blur box ကို လက်နဲ့ ဆွဲရွှေ့၊ အောက်ညာဘက်ထောင့်ဖြူလေးကို ဆွဲချဲ့/ချုံ့နိုင်ပါတယ်။</p>
        ${boxes.map((b, i) => `
          <div class="seg-item">
            <div class="card-head"><strong>Blur box ${i + 1} (${Math.round(b.w * 100)}% × ${Math.round(b.h * 100)}%)</strong><button class="btn btn-danger btn-sm" data-delb="${i}">🗑️ ဖျက်</button></div>
            <div class="field"><label>Blur strength</label><div class="slider-row"><input type="range" min="4" max="40" value="${b.strength || 16}" data-bstr="${i}"><span class="slider-val" id="bstrv-${i}">${b.strength || 16}</span></div></div>
            <div class="toggle-row"><div><strong>Feather</strong><span class="help" style="display:block;">အနားကို ပျော့ပျော့လေး ဝါးမယ်</span></div><div class="switch ${b.feather ? "on" : ""}" data-bfea="${i}"></div></div>
          </div>
        `).join("")}
      `;
      card.querySelector("#addBlurBoxBtn").onclick = () => {
        if (boxes.length >= 3) return;
        cfg.blurBoxes = [...boxes, { x: 0.12, y: 0.65 - boxes.length * 0.16, w: 0.72, h: 0.14, strength: 16, feather: true }];
        save(); renderStudioTool("blur");
      };
      card.querySelectorAll("[data-delb]").forEach((btn) => btn.onclick = () => { cfg.blurBoxes.splice(Number(btn.dataset.delb), 1); save(); renderStudioTool("blur"); });
      card.querySelectorAll("[data-bstr]").forEach((sl) => sl.oninput = (e) => {
        const i = Number(e.target.dataset.bstr); cfg.blurBoxes[i].strength = Number(e.target.value);
        card.querySelector(`#bstrv-${i}`).textContent = e.target.value; save();
      });
      card.querySelectorAll("[data-bfea]").forEach((sw) => sw.onclick = () => {
        const i = Number(sw.dataset.bfea); cfg.blurBoxes[i].feather = !cfg.blurBoxes[i].feather; save(); renderStudioTool("blur");
      });
    } else if (activeTool === "logo") {
      card.innerHTML = `
        <div class="toggle-row"><strong>Logo ဖွင့်မည်</strong><div class="switch ${cfg.logo.enabled ? "on" : ""}" id="logoSw"></div></div>
        <label class="btn btn-secondary btn-block" style="cursor:pointer;">Logo ဖိုင် ရွေးမယ် (PNG · 8 MB အထိ)<input type="file" id="logoInp" accept="image/*" hidden /></label>
        <div class="field"><label>အရွယ်အစား</label><div class="slider-row"><input id="logoW" type="range" min="0.1" max="0.5" step="0.02" value="${cfg.logo.w}"><span class="slider-val">${Math.round(cfg.logo.w * 100)}%</span></div></div>
        <div class="field"><label>Opacity</label><div class="slider-row"><input id="logoOp" type="range" min="0.2" max="1" step="0.05" value="${cfg.logo.opacity}"><span class="slider-val">${Math.round(cfg.logo.opacity * 100)}%</span></div></div>
      `;
      card.querySelector("#logoSw").onclick = () => { cfg.logo.enabled = !cfg.logo.enabled; save(); renderStudioTool("logo"); };
      card.querySelector("#logoInp").onchange = (e) => {
        const f = e.target.files?.[0]; if (!f) return;
        const r = new FileReader(); r.onload = () => { cfg.logo.dataUrl = r.result; cfg.logo.enabled = true; save(); toast("Logo ထည့်ပြီးပါပြီ။"); renderStudioTool("logo"); }; r.readAsDataURL(f);
      };
      card.querySelector("#logoW").oninput = (e) => { cfg.logo.w = Number(e.target.value); save(); };
      card.querySelector("#logoOp").oninput = (e) => { cfg.logo.opacity = Number(e.target.value); save(); };
    } else if (activeTool === "cover") {
      card.innerHTML = `
        <div class="toggle-row"><strong>Cover Title ဖွင့်မည်</strong><div class="switch ${cfg.cover.enabled ? "on" : ""}" id="covSw"></div></div>
        <div class="field"><label>ခေါင်းစဉ် စာသား</label><input class="input" id="covTxt" value="${(cfg.cover.text || "").replace(/"/g, "&quot;")}" placeholder="ဥပမာ - အံ့သြဖွယ် ဖြစ်ရပ်မှန်" /></div>
        <div class="field"><label>အရောင်</label><input class="input" type="color" id="covCol" value="${cfg.cover.color || "#fde047"}" /></div>
      `;
      card.querySelector("#covSw").onclick = () => { cfg.cover.enabled = !cfg.cover.enabled; save(); renderStudioTool("cover"); };
      card.querySelector("#covTxt").oninput = (e) => { cfg.cover.text = e.target.value; save(); };
      card.querySelector("#covCol").oninput = (e) => { cfg.cover.color = e.target.value; save(); };
    } else if (activeTool === "effects") {
      const ef = cfg.effects || {};
      card.innerHTML = `
        <div class="toggle-row"><div><strong>Recap Effects</strong><span class="help" style="display:block;">အရောင်နဲ့ sharpness ပိုကြည်အောင်</span></div><div class="switch ${ef.recapEnhance ? "on" : ""}" id="efEnh"></div></div>
        <div class="toggle-row"><div><strong>Flip</strong><span class="help" style="display:block;">Video ကို ဘယ်ညာ လှန်မယ်</span></div><div class="switch ${ef.flip ? "on" : ""}" id="efFlip"></div></div>
        <div class="toggle-row"><strong>Watermark စာသား</strong><div class="switch ${ef.watermarkEnabled ? "on" : ""}" id="efWmSw"></div></div>
        <input class="input" id="efWmTxt" value="${(ef.watermarkText || "").replace(/"/g, "&quot;")}" placeholder="@mychannel" />
        <div class="toggle-row"><div><strong>ပြေးစာ (Scrolling Banner)</strong><span class="help" style="display:block;">အပေါ်/အောက် ပြေးနေတဲ့စာ</span></div><div class="switch ${ef.marqueeEnabled ? "on" : ""}" id="efMqSw"></div></div>
        <input class="input" id="efMqTxt" value="${(ef.marqueeText || "").replace(/"/g, "&quot;")}" placeholder="Subscribe လုပ်ပြီး အားပေးကြပါဦး" />
        <div class="grid-2">
          <button class="ratio-chip ${ef.marqueePos === "top" ? "active" : ""}" data-mqp="top">အပေါ်</button>
          <button class="ratio-chip ${ef.marqueePos !== "top" ? "active" : ""}" data-mqp="bottom">အောက်</button>
        </div>
      `;
      card.querySelector("#efEnh").onclick = () => { ef.recapEnhance = !ef.recapEnhance; cfg.effects = ef; save(); renderStudioTool("effects"); };
      card.querySelector("#efFlip").onclick = () => { ef.flip = !ef.flip; cfg.effects = ef; save(); renderStudioTool("effects"); };
      card.querySelector("#efWmSw").onclick = () => { ef.watermarkEnabled = !ef.watermarkEnabled; cfg.effects = ef; save(); renderStudioTool("effects"); };
      card.querySelector("#efWmTxt").oninput = (e) => { ef.watermarkText = e.target.value; cfg.effects = ef; save(); };
      card.querySelector("#efMqSw").onclick = () => { ef.marqueeEnabled = !ef.marqueeEnabled; cfg.effects = ef; save(); renderStudioTool("effects"); };
      card.querySelector("#efMqTxt").oninput = (e) => { ef.marqueeText = e.target.value; cfg.effects = ef; save(); };
      card.querySelectorAll("[data-mqp]").forEach((b) => b.onclick = () => { ef.marqueePos = b.dataset.mqp; cfg.effects = ef; save(); renderStudioTool("effects"); });

    } else if (activeTool === "preset") {
      const presets = window.WHRStore.getPresets();
      const defId = window.WHRStore.getDefaultPresetId();
      card.innerHTML = `
        <div style="display:flex; gap:8px;">
          <input class="input" id="preName" placeholder="Preset အမည်" />
          <button class="btn btn-primary btn-sm" id="preSave">သိမ်း</button>
        </div>
        ${presets.map((pr) => `
          <div class="api-key-row">
            <div><strong>${pr.name}</strong><div class="help">${pr.config.canvasRatio || "9:16"}${pr.id === defId ? " · Default" : ""}</div></div>
            <div style="display:flex; gap:5px;">
              <button class="btn btn-soft btn-sm" data-puse="${pr.id}">သုံးမယ်</button>
              <button class="btn btn-secondary btn-sm" data-pdef="${pr.id}">★</button>
              <button class="btn btn-danger btn-sm" data-pdel="${pr.id}">🗑️</button>
            </div>
          </div>
        `).join("") || '<p class="help">သိမ်းထားတဲ့ Preset မရှိသေးပါ။</p>'}
      `;
      card.querySelector("#preSave").onclick = () => {
        const name = card.querySelector("#preName").value.trim();
        if (!name) return toast("Preset အမည် ရိုက်ထည့်ပါ။", true);
        window.WHRStore.savePreset(name, JSON.parse(JSON.stringify(cfg)));
        toast("Preset သိမ်းပြီးပါပြီ။"); renderStudioTool("preset");
      };
      card.querySelectorAll("[data-puse]").forEach((b) => b.onclick = () => {
        const found = window.WHRStore.getPresets().find((x) => x.id === b.dataset.puse);
        if (found) { savePatch({ editConfig: JSON.parse(JSON.stringify(found.config)) }); renderPreview(); toast(`"${found.name}" သုံးပြီးပါပြီ။`); }
      });
      card.querySelectorAll("[data-pdef]").forEach((b) => b.onclick = () => {
        window.WHRStore.setDefaultPresetId(b.dataset.pdef === defId ? "" : b.dataset.pdef);
        renderStudioTool("preset");
      });
      card.querySelectorAll("[data-pdel]").forEach((b) => b.onclick = () => {
        window.WHRStore.deletePreset(b.dataset.pdel); renderStudioTool("preset");
      });
    }
  }

  function updateLiveSubtitle(currentTimeSec) {
    const el = document.getElementById("liveSubtitleOverlay");
    if (!el) return;
    const p = getProject();
    const segs = p?.segments || [];
    if (!segs.length) return;
    const match = segs.find((g) => currentTimeSec >= Number(g.start) && currentTimeSec <= Number(g.end));
    if (match && match.narration) {
      el.textContent = match.narration.slice(0, 120);
    }
  }

  window.WHREditor = { init, renderPreview, renderStudioTool, updateLiveSubtitle };
})();
