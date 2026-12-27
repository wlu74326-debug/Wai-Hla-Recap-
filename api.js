// Wai Hla Recap v4.0.0 — Gemini + Groq API Client with Pool Rotation, Audio Chunking, Long-Form Summarizer, Re-Recap & Batch Gemini TTS
(function () {
  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function toBurmeseError(status, detail) {
    if (status === 429) {
      return "API အသုံးပြုမှု ကန့်သတ်ချက် (429 Rate Limit) ပြည့်သွားပါပြီ။ နောက် Key သို့ ကူးပြောင်း/ခဏစောင့်ပြီး ပြန်ကြိုးစားနေပါတယ်။";
    }
    if (status === 401 || status === 403) {
      return "API Key မှားနေသည် သို့မဟုတ် ခွင့်ပြုချက် မရှိပါ။ Settings ထဲတွင် ပြန်စစ်ပါ။";
    }
    if (status >= 500) {
      return "Server ဘက်တွင် ခဏတာ ပြဿနာဖြစ်နေပါတယ်။ ခဏနေ ပြန်ကြိုးစားပါ။";
    }
    return detail || `တောင်းဆိုမှု မအောင်မြင်ပါ (Status: ${status})`;
  }

  async function fetchWithRetry(url, options, { maxRetries = 4, baseDelayMs = 3000, onWait, signal } = {}) {
    let lastErr = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(url, { ...options, signal });
        if (res.status === 429 || res.status === 503) {
          const retryAfter = Number(res.headers.get("retry-after")) || 0;
          const waitMs = retryAfter > 0 ? retryAfter * 1000 : baseDelayMs * Math.pow(1.65, attempt);
          if (attempt < maxRetries) {
            if (onWait) {
              onWait(Math.ceil(waitMs / 1000), attempt + 1, toBurmeseError(res.status));
            }
            await sleep(waitMs);
            continue;
          }
        }
        if (!res.ok) {
          let errText = "";
          try {
            const errJson = await res.json();
            errText = errJson?.error?.message || errJson?.detail || JSON.stringify(errJson);
          } catch {
            errText = await res.text().catch(() => "");
          }
          const err = new Error(toBurmeseError(res.status, errText.slice(0, 240)));
          err.status = res.status;
          throw err;
        }
        return res;
      } catch (err) {
        if (err.name === "AbortError") throw err;
        lastErr = err;
        if (attempt < maxRetries && (err.status === 429 || err.status >= 500 || !err.status)) {
          const waitMs = baseDelayMs * Math.pow(1.5, attempt);
          if (onWait) onWait(Math.ceil(waitMs / 1000), attempt + 1, err.message);
          await sleep(waitMs);
          continue;
        }
        throw err;
      }
    }
    throw lastErr || new Error("ချိတ်ဆက်မှု မအောင်မြင်ပါ။");
  }

  // Try every key in a pool before failing; rotates automatically on 429 / 503 / quota errors
  async function callWithKeyPool(keys, fn, { onWait, signal, label = "API" } = {}) {
    const clean = (Array.isArray(keys) ? keys : [keys]).map((k) => String(k || "").trim()).filter(Boolean);
    if (!clean.length) {
      throw new Error(`${label} Key မထည့်ရသေးပါ။ Settings ထဲတွင် ထည့်ပေးပါ။`);
    }
    let lastErr = null;
    for (let i = 0; i < clean.length; i++) {
      const key = clean[i];
      try {
        return await fn(key, i, clean.length);
      } catch (err) {
        if (err.name === "AbortError") throw err;
        lastErr = err;
        const canRotate = i < clean.length - 1 && (err.status === 429 || err.status === 503 || err.status === 401 || err.status === 403 || !err.status);
        if (canRotate) {
          if (onWait) onWait(1, i + 1, `${label} Key #${i + 1} ပြည့်/အမှား → Key #${i + 2} သို့ ကူးပြောင်းနေပါတယ်...`);
          await sleep(600);
          continue;
        }
        throw err;
      }
    }
    throw lastErr || new Error(`${label} တောင်းဆိုမှု မအောင်မြင်ပါ။`);
  }

  // Sample key frames from a local HTMLVideoElement for Gemini multimodal context
  async function sampleKeyFrames(videoEl, maxFrames = 4) {
    if (!videoEl || !videoEl.duration || !isFinite(videoEl.duration)) return [];
    const frames = [];
    const duration = videoEl.duration;
    const canvas = document.createElement("canvas");
    const targetW = 480;
    const ratio = videoEl.videoHeight && videoEl.videoWidth ? videoEl.videoHeight / videoEl.videoWidth : 9 / 16;
    canvas.width = targetW;
    canvas.height = Math.round(targetW * ratio);
    const ctx = canvas.getContext("2d");

    for (let i = 0; i < maxFrames; i++) {
      const t = Math.min(duration - 0.1, Math.max(0.1, (duration * (i + 0.5)) / maxFrames));
      try {
        await new Promise((resolve, reject) => {
          const onSeeked = () => { videoEl.removeEventListener("seeked", onSeeked); resolve(); };
          const onErr = () => { videoEl.removeEventListener("error", onErr); reject(new Error("frame seek failed")); };
          videoEl.addEventListener("seeked", onSeeked, { once: true });
          videoEl.addEventListener("error", onErr, { once: true });
          videoEl.currentTime = t;
        });
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.65);
        frames.push({ time: Math.round(t), base64: dataUrl.split(",")[1] });
      } catch {}
    }
    return frames;
  }

  // Encode float32 mono PCM slice into a 16-bit WAV Blob
  function encodeMonoWav(samples, sampleRate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, samples.length * 2, true);
    let offset = 44;
    for (let i = 0; i < samples.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buffer], { type: "audio/wav" });
  }

  // Downsample AudioBuffer to mono 16kHz and split into ~chunkSec WAV blobs (< ~10 MB each for Groq 25 MB limit)
  async function extractAudioChunksFromFile(file, chunkSec = 240, onProgress) {
    const targetRate = 16000;
    const arrayBuf = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error("ဒီ Browser မှာ Audio decode မလုပ်နိုင်ပါ။");
    const ctx = new AudioCtx();
    let decoded;
    try {
      decoded = await ctx.decodeAudioData(arrayBuf);
    } finally {
      ctx.close().catch(() => {});
    }
    const duration = decoded.duration;
    const totalSamples = Math.ceil(duration * targetRate);
    const offline = new OfflineAudioContext(1, totalSamples, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    if (onProgress) onProgress("အသံဖိုင်ကို Groq ပို့ဖို့ 16kHz ဖြင့် ပြင်ဆင်နေပါတယ်...");
    const rendered = await offline.startRendering();
    const pcm = rendered.getChannelData(0);

    const samplesPerChunk = targetRate * chunkSec;
    const chunks = [];
    for (let start = 0, idx = 0; start < pcm.length; start += samplesPerChunk, idx++) {
      const end = Math.min(pcm.length, start + samplesPerChunk);
      const slice = pcm.subarray(start, end);
      chunks.push({
        index: idx,
        offsetSec: start / targetRate,
        blob: encodeMonoWav(slice, targetRate),
        name: `chunk_${idx + 1}.wav`,
      });
    }
    return { chunks, duration };
  }

  async function transcribeSingleGroq(blob, filename, settings, { onWait, signal } = {}) {
    const pool = settings.groqApiKeys?.length ? settings.groqApiKeys : [settings.groqApiKey].filter(Boolean);
    return callWithKeyPool(
      pool,
      async (key) => {
        const form = new FormData();
        form.append("file", blob, filename || "audio.wav");
        form.append("model", settings.groqModel || "whisper-large-v3-turbo");
        form.append("response_format", "verbose_json");
        const res = await fetchWithRetry(
          "https://api.groq.com/openai/v1/audio/transcriptions",
          { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form },
          { onWait, signal, maxRetries: 2 }
        );
        return res.json();
      },
      { onWait, signal, label: "Groq API" }
    );
  }

  // Supports both small (<24MB direct) and large (>24MB auto-chunked 16kHz WAV) files
  async function transcribeWithGroq(fileOrBlob, settings, { onWait, onChunk, signal } = {}) {
    const pool = settings.groqApiKeys?.length ? settings.groqApiKeys : [settings.groqApiKey].filter(Boolean);
    if (!pool.length) {
      throw new Error("Groq API Key မထည့်ရသေးပါ။ Settings ထဲတွင် Groq Key ထည့်ပေးပါ။");
    }

    const directLimit = 22 * 1024 * 1024;
    if (fileOrBlob.size <= directLimit) {
      if (onChunk) onChunk(0, 1, "Groq whisper-large-v3-turbo နဲ့ စာပြောင်းနေပါတယ်...");
      const data = await transcribeSingleGroq(fileOrBlob, fileOrBlob.name || "audio.mp4", settings, { onWait, signal });
      const lines = (data.segments || []).map((s) => `[${Math.floor(s.start)}s-${Math.floor(s.end)}s] ${s.text.trim()}`);
      return {
        text: lines.length ? lines.join("\n") : data.text || "",
        segments: data.segments || [],
        duration: data.duration || 0,
      };
    }

    // Large file: attempt in-browser 16kHz WAV chunk extraction
    let extracted;
    try {
      extracted = await extractAudioChunksFromFile(fileOrBlob, 240, (msg) => onChunk && onChunk(0, 1, msg));
    } catch {
      throw new Error(
        "ဒီဗီဒီယိုဖိုင်က 22 MB ထက်ကြီးပြီး ဖုန်း Browser RAM နဲ့ အသံခွဲမရပါ။ အသံသီးသန့် (.mp3/.m4a) ထုတ်ပြီး ထည့်ပါ၊ သို့မဟုတ် Settings ထဲ VPS Backend URL ချိတ်သုံးပါ။"
      );
    }

    const allLines = [];
    const allSegs = [];
    const total = extracted.chunks.length;
    for (let i = 0; i < total; i++) {
      const ch = extracted.chunks[i];
      if (onChunk) onChunk(i, total, `Groq နားထောင်နေပါတယ် — အပိုင်း ${i + 1}/${total}`);
      const data = await transcribeSingleGroq(ch.blob, ch.name, settings, { onWait, signal });
      (data.segments || []).forEach((s) => {
        const st = s.start + ch.offsetSec;
        const en = s.end + ch.offsetSec;
        allSegs.push({ start: st, end: en, text: s.text });
        allLines.push(`[${Math.floor(st)}s-${Math.floor(en)}s] ${String(s.text || "").trim()}`);
      });
      if (!data.segments?.length && data.text) {
        allLines.push(`[${Math.floor(ch.offsetSec)}s] ${String(data.text).trim()}`);
      }
    }
    return { text: allLines.join("\n"), segments: allSegs, duration: extracted.duration };
  }

  function extractJsonArray(text) {
    const cleaned = (text || "").trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
    try {
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed)) return parsed;
      if (Array.isArray(parsed.segments)) return parsed.segments;
    } catch {
      const match = cleaned.match(/\[[\s\S]*\]/);
      if (match) return JSON.parse(match[0]);
    }
    throw new Error("Gemini ထံမှ JSON format မှန်ကန်စွာ မရရှိပါ။ ပြန်ကြိုးစားပါ။");
  }

  async function callGeminiGenerate(parts, settings, { json = false, temperature = 0.7, onWait, signal } = {}) {
    const pool = settings.geminiApiKeys?.length ? settings.geminiApiKeys : [settings.geminiApiKey].filter(Boolean);
    const model = settings.geminiScriptModel || "gemini-2.5-flash";
    const bodyObj = {
      contents: [{ role: "user", parts }],
      generationConfig: { temperature },
    };
    if (json) bodyObj.generationConfig.responseMimeType = "application/json";

    return callWithKeyPool(
      pool,
      async (key) => {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
        const res = await fetchWithRetry(
          url,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bodyObj) },
          { onWait, signal, maxRetries: 2 }
        );
        const data = await res.json();
        return data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
      },
      { onWait, signal, label: "Gemini API" }
    );
  }

  // Summarize long transcripts (>12,000 chars) into structured plot beats before writing final 10-min recap
  async function summarizeLongTranscript(transcript, settings, { onProgress, onWait, signal } = {}) {
    const chunkSize = 10000;
    const chunks = [];
    for (let i = 0; i < transcript.length; i += chunkSize) {
      chunks.push(transcript.slice(i, i + chunkSize));
    }
    const summaries = [];
    for (let i = 0; i < chunks.length; i++) {
      if (onProgress) onProgress(i, chunks.length, `ဇာတ်လမ်းအရှည် အနှစ်ချုပ်နေပါတယ် (${i + 1}/${chunks.length})...`);
      const prompt = `Summarize this portion of a drama/movie transcript into chronological key plot beats with timestamps (in English or Burmese). Keep character names, twists, conflicts, and emotions accurate.\n\n${chunks[i]}`;
      const s = await callGeminiGenerate([{ text: prompt }], settings, { temperature: 0.4, onWait, signal });
      summaries.push(`--- Part ${i + 1} ---\n${s.trim()}`);
    }
    return summaries.join("\n\n");
  }

  async function generateScriptWithGemini({ project, transcript, keyFrames, settings, onProgress, onWait, signal }) {
    const pool = settings.geminiApiKeys?.length ? settings.geminiApiKeys : [settings.geminiApiKey].filter(Boolean);
    if (!pool.length) {
      throw new Error("Gemini API Key မထည့်ရသေးပါ။ Settings ထဲတွင် Gemini Key ထည့်ပေးပါ။");
    }

    let usableTranscript = (transcript || "").trim();
    if (usableTranscript.length > 12000 && (project.mode === "recap" || project.mode === "story_recap" || project.mode === "re_recap")) {
      usableTranscript = await summarizeLongTranscript(usableTranscript, settings, { onProgress, onWait, signal });
    }

    const modeMap = {
      recap: "Create an engaging Burmese movie/drama recap narration condensing the whole plot smoothly to match the target duration.",
      dubbing: "Create a natural, lip-friendly Burmese dubbing translation matching each original spoken timestamp closely.",
      subtitle: "Create clean, concise, easy-to-read Burmese subtitles matching each spoken timestamp.",
      story_recap: "Create a vivid, emotionally engaging Burmese storytelling recap with strong narrative transitions.",
      re_recap: "RE-RECAP / ORIGINAL REWRITE: The source transcript is ALREADY someone else's recap. Do NOT copy their phrasing or sentence structure. Invent a fresh compelling hook, reorder minor beats where natural, and completely rewrite it in original spoken Burmese with your own voice and copyright-safe wording.",
    };

    const styleMap = {
      standard: "Natural conversational spoken Burmese (NOT stiff book-reading/formal literary tone). Speak like a skilled Burmese YouTube/TikTok recap narrator chatting warmly with viewers.",
      story: "Warm, captivating storyteller Burmese tone with suspenseful pacing, vivid descriptions, and natural spoken connectors.",
      quick: "Fast-paced, punchy, short-sentence spoken Burmese ideal for TikTok/Reels/Shorts with a strong opening hook.",
      dramatic: "Intense, suspenseful, cinematic spoken Burmese tone that builds tension around conflicts and plot twists.",
      comedy: "Light, witty, playful spoken Burmese tone with natural humor and expressive reactions without losing the plot.",
      educational: "Clear, insightful spoken Burmese tone explaining character motives, themes, and key takeaways simply.",
    };

    const customStyleBlock = (project.customStyle || "").trim()
      ? `\nOwner's Custom Narration Style (HIGHEST PRIORITY):\n${project.customStyle.trim()}\n`
      : "";

    const prompt = `You are a professional Burmese video scriptwriter for "Wai Hla Recap".
Mode: ${modeMap[project.mode] || modeMap.recap}
Style: ${styleMap[project.style] || styleMap.standard}${customStyleBlock}
Target total duration: ~${project.targetMinutes} minutes (${Math.round((project.targetMinutes || 5) * 60)} seconds).
Source video duration: ~${Math.round(project.durationSec || 60)} seconds.

Transcript / Plot Notes:
${usableTranscript || "(No transcript provided; rely on the attached key frames.)"}

Return ONLY a valid JSON array of segment objects in natural spoken Burmese (Unicode Myanmar — avoid stiff reading/textbook prose!):
[
  {"start": 0, "end": 8, "narration": "..."}
]
Rules:
- "start" and "end" must be numbers in seconds, strictly increasing and realistic.
- For recap / story_recap / re_recap, each segment should be 1–2 spoken sentences (~5–12 seconds) pacing the full story smoothly up to ~${Math.round((project.targetMinutes || 5) * 60)}s.
- For dubbing / subtitle, follow the original spoken timestamps closely.
- Do not include markdown fences or extra commentary.`;

    const parts = [{ text: prompt }];
    for (const f of keyFrames || []) {
      parts.push({ text: `Key frame at ~${f.time}s:` });
      parts.push({ inlineData: { mimeType: "image/jpeg", data: f.base64 } });
    }

    const rawText = await callGeminiGenerate(parts, settings, { json: true, temperature: 0.78, onWait, signal });
    const arr = extractJsonArray(rawText);
    return arr.map((item, idx) => ({
      start: Math.max(0, Number(item.start ?? idx * 5)),
      end: Math.max(Number(item.start ?? idx * 5) + 1, Number(item.end ?? (idx + 1) * 5)),
      narration: String(item.narration || "").trim(),
    }));
  }

  function pcmBytesToInt16(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const out = new Int16Array(Math.floor(bytes.byteLength / 2));
    for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true);
    return out;
  }

  function int16ToWavBlob(int16, sampleRate = 24000) {
    const buffer = new ArrayBuffer(44 + int16.length * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + int16.length * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, int16.length * 2, true);
    new Int16Array(buffer, 44).set(int16);
    return new Blob([buffer], { type: "audio/wav" });
  }

  async function synthesizeGeminiPcm({ text, voice, settings, onWait, signal }) {
    const pool = settings.geminiApiKeys?.length ? settings.geminiApiKeys : [settings.geminiApiKey].filter(Boolean);
    const model = settings.geminiTtsModel || "gemini-3.8-flash-tts";
    const ttsVoice = ["Kore", "Aoede", "Charon", "Fenrir", "Puck"].includes(voice) ? voice : "Kore";

    return callWithKeyPool(
      pool,
      async (key) => {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
        const res = await fetchWithRetry(
          url,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: ttsVoice } },
                },
              },
            }),
          },
          { onWait, signal, maxRetries: 2 }
        );
        const data = await res.json();
        const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!inline || !inline.data) {
          throw new Error("Gemini TTS ထံမှ အသံဖိုင် မရရှိပါ။ Model name ကို Settings တွင် စစ်ဆေးပါ။");
        }
        const binStr = atob(inline.data);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        // Strip WAV header if Gemini returned audio/wav
        if ((inline.mimeType || "").includes("wav") && bytes.length > 44) {
          return { pcm: pcmBytesToInt16(bytes.subarray(44)), sampleRate: 24000 };
        }
        return { pcm: pcmBytesToInt16(bytes), sampleRate: 24000 };
      },
      { onWait, signal, label: "Gemini TTS" }
    );
  }

  async function synthesizeWithGeminiTts(opts) {
    const { pcm, sampleRate } = await synthesizeGeminiPcm(opts);
    return int16ToWavBlob(pcm, sampleRate);
  }

  // Batch-synthesize an array of script segments into one stitched WAV Blob with natural pause
  async function synthesizeSegmentsBatch(segments, { voice, pauseMs = 350, settings, onProgress, onWait, signal } = {}) {
    const valid = (segments || []).filter((s) => (s.narration || "").trim());
    if (!valid.length) throw new Error("အသံထုတ်ရန် ဇာတ်ညွှန်း မရှိသေးပါ။");
    const sampleRate = 24000;
    const pauseSamples = Math.round((pauseMs / 1000) * sampleRate);
    const chunks = [];
    let totalLen = 0;

    for (let i = 0; i < valid.length; i++) {
      if (onProgress) onProgress(i, valid.length, `အသံထုတ်နေပါတယ် ${i + 1}/${valid.length}...`);
      const { pcm } = await synthesizeGeminiPcm({ text: valid[i].narration.trim(), voice, settings, onWait, signal });
      chunks.push(pcm);
      totalLen += pcm.length;
      if (i < valid.length - 1 && pauseSamples > 0) {
        chunks.push(new Int16Array(pauseSamples));
        totalLen += pauseSamples;
      }
    }
    const merged = new Int16Array(totalLen);
    let offset = 0;
    for (const c of chunks) { merged.set(c, offset); offset += c.length; }
    if (onProgress) onProgress(valid.length, valid.length, "အသံဖိုင် ပေါင်းစပ်ပြီးပါပြီ။");
    return int16ToWavBlob(merged, sampleRate);
  }

  async function vpsRequest(path, options = {}, settings) {
    const base = (settings.vpsUrl || "").replace(/\/+$/, "");
    if (!base) throw new Error("VPS Server URL မချိတ်ဆက်ရသေးပါ။");
    return fetchWithRetry(`${base}${path}`, { ...options, credentials: "include" });
  }

  window.WHRApi = {
    fetchWithRetry,
    callWithKeyPool,
    sampleKeyFrames,
    transcribeWithGroq,
    generateScriptWithGemini,
    synthesizeWithGeminiTts,
    synthesizeSegmentsBatch,
    vpsRequest,
  };
})();
