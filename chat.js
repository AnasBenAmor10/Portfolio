(() => {
  const root = document.querySelector("#chat-widget");
  if (!root) return;
  const launcher = root.querySelector(".chat-launcher");
  const panel = root.querySelector(".chat-panel");
  const log = root.querySelector(".chat-log");
  const form = root.querySelector(".chat-form");
  const input = root.querySelector(".chat-input");
  const sendBtn = root.querySelector(".chat-send");
  const closeBtn = root.querySelector(".chat-close");
  const suggestions = root.querySelector(".chat-suggestions");
  const calendarDialog = document.querySelector("#calendar-dialog");

  const CV_URL = "img/cv/AnasBenAmorCV.pdf";
  const GITHUB_URL = "https://github.com/AnasBenAmor10";
  const EMAIL = "benamoranas2001@gmail.com";
  const STORE = "portfolio-chat-v2";
  const WELCOME = "Hi! I'm Anas's AI twin. Ask me about my career, my projects, my skills or my availability. You can also paste a job description and I'll tell you how I fit it.";

  let history = []; // [{role, content}] sent to the API
  let transcript = []; // [{role, text}] for display/restore
  let busy = false;

  const save = () => { try { sessionStorage.setItem(STORE, JSON.stringify({ history, transcript })); } catch { /* ignore */ } };

  /* ---------- calendar ---------- */
  const openCalendar = () => {
    const frame = calendarDialog.querySelector("iframe");
    if (!frame.src) frame.src = "https://calendly.com/anasbenomer2018/30min?hide_gdpr_banner=1&background_color=111915&text_color=edf2e9&primary_color=c9ef74";
    calendarDialog.showModal();
  };
  calendarDialog.querySelector(".calendar-close").addEventListener("click", () => calendarDialog.close());
  calendarDialog.addEventListener("click", (e) => { if (e.target === calendarDialog) calendarDialog.close(); });

  /* ---------- rendering ---------- */
  const githubToken = (url) => {
    const m = url.match(/github\.com\/AnasBenAmor10(?:\/([\w.-]*\w))?/i);
    return m ? (m[1] ? ` [[REPO:${m[1]}]] ` : " [[GITHUB]] ") : "";
  };
  const tokenFor = (url) => (/github\.com/i.test(url) ? githubToken(url) : /AnasBenAmorCV|\.pdf/i.test(url) ? " [[CV]] " : /calendly/i.test(url) ? " [[CALENDAR]] " : /^mailto:/i.test(url) ? " [[EMAIL]] " : "");

  const parse = (raw) => {
    let text = raw
      .replace(/\[([^\]\[]*)\]\(([^)]*)\)/g, (_, label, url) => tokenFor(url) || label)
      .replace(/mailto:\S+|https?:\/\/\S+|img\/cv\/\S+/gi, (url) => tokenFor(url));
    text = text.replace(/^[^\n:\[]{0,40}:[ \t]*((?:\[\[[^\]\n]*\]\][ \t]*)+)$/gm, "$1"); // "Lien direct : [[GITHUB]]" -> button only
    const q = text.match(/\[\[Q:\s*([^\]]*)\]\]/);
    const s = text.match(/\[\[SRC:\s*([^\]]*)\]\]/);
    const actions = new Set((text.match(/\[\[(CV|CALENDAR|EMAIL|CONTACT)\]\]/g) || []).map((t) => t.slice(2, -2)));
    const repos = [...new Set([...text.matchAll(/\[\[REPO:\s*([\w.-]+)\s*\]\]/g)].map((m) => m[1]))].slice(0, 3);
    text = text.replace(/\[\[(Q|SRC|REPO):[^\]]*\]\]/g, "").replace(/\[\[GITHUB\]\]/g, () => { actions.add("GITHUB"); return ""; }).replace(/\[\[(CV|CALENDAR|EMAIL|CONTACT)\]\]/g, "").replace(/\[\[[^\]]*$/, "");
    return {
      // drop bullets left empty once their link became a button
      body: text.replace(/^[ \t]*[-*•][ \t]+\*\*[^*\n]+\*\*[ \t]*:?[ \t]*$/gm, "").trim(),
      actions,
      repos,
      sources: s ? s[1].trim() : "",
      questions: q ? q[1].split("|").map((x) => x.trim()).filter(Boolean).slice(0, 3) : [],
    };
  };

  const inline = (parent, text) => {
    text.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) {
        const b = document.createElement("strong");
        b.textContent = part.slice(2, -2);
        parent.appendChild(b);
      } else if (part) parent.appendChild(document.createTextNode(part));
    });
  };

  const actionButton = (label, attrs, onClick) => {
    const el = document.createElement(attrs ? "a" : "button");
    el.className = "chat-action";
    el.textContent = label;
    if (attrs) Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    else el.type = "button";
    if (onClick) el.addEventListener("click", onClick);
    return el;
  };

  const showContactForm = (after) => {
    if (log.querySelector(".chat-contact")) return;
    const f = document.createElement("form");
    f.className = "chat-contact";
    f.innerHTML = `<strong>Leave me a message</strong>
      <input name="name" placeholder="Your name" required maxlength="100" autocomplete="name" />
      <input name="company" placeholder="Company (optional)" maxlength="100" autocomplete="organization" />
      <input name="email" type="email" placeholder="Your email" required maxlength="150" autocomplete="email" />
      <textarea name="message" placeholder="Your message" required minlength="5" maxlength="2000" rows="3"></textarea>
      <input name="website" class="chat-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
      <button type="submit" class="chat-action">Send message</button><small class="chat-contact-status" role="status"></small>`;
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const status = f.querySelector(".chat-contact-status");
      const data = Object.fromEntries(new FormData(f));
      status.textContent = "Sending…";
      try {
        const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        if (r.status === 501) {
          const body = encodeURIComponent(`${data.message}\n\n${data.name}${data.company ? ` - ${data.company}` : ""}\n${data.email}`);
          status.innerHTML = "";
          status.appendChild(actionButton("Open my email app instead", { href: `mailto:${EMAIL}?subject=Portfolio%20message&body=${body}` }));
          return;
        }
        const out = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(out.error || "Failed");
        f.innerHTML = "<strong>Thank you!</strong><small>Your message was sent. I will reply within 24 hours.</small>";
      } catch (err) {
        status.textContent = err.message || "Could not send. Please email me directly.";
      }
    });
    if (after) after.after(f); else log.appendChild(f);
    log.scrollTop = log.scrollHeight;
    f.querySelector("input").focus();
  };

  const render = (el, raw, { final = false } = {}) => {
    const { body, actions, repos, sources, questions } = parse(raw);
    el.textContent = "";
    let list = null;
    body.split(/\r?\n/).forEach((l) => {
      const line = l.trim();
      const bullet = line.match(/^[-*•]\s+(.*)$/);
      if (bullet) {
        if (!list) { list = document.createElement("ul"); el.appendChild(list); }
        const li = document.createElement("li");
        inline(li, bullet[1]);
        list.appendChild(li);
      } else if (line) {
        list = null;
        const p = document.createElement("p");
        inline(p, line);
        el.appendChild(p);
      }
    });
    if (!final) return { questions: [], body };
    if (actions.size || repos.length) {
      const bar = document.createElement("div");
      bar.className = "chat-actions";
      if (actions.has("CV")) bar.appendChild(actionButton("Download résumé (PDF)", { href: CV_URL, download: "Anas_Ben_Amor_CV.pdf" }));
      if (actions.has("CALENDAR")) bar.appendChild(actionButton("Book a 30-min call", null, openCalendar));
      if (actions.has("CONTACT")) bar.appendChild(actionButton("Leave me a message", null, () => showContactForm(el)));
      if (actions.has("EMAIL")) bar.appendChild(actionButton("Send an email", { href: `mailto:${EMAIL}` }));
      const external = { target: "_blank", rel: "noopener noreferrer" };
      repos.forEach((name) => bar.appendChild(actionButton(`GitHub: ${name}`, { href: `${GITHUB_URL}/${name}`, ...external })));
      if (actions.has("GITHUB")) bar.appendChild(actionButton("View my GitHub", { href: GITHUB_URL, ...external }));
      el.appendChild(bar);
    }
    if (sources) {
      const src = document.createElement("div");
      src.className = "chat-sources";
      src.textContent = `Sources: ${sources}`;
      el.appendChild(src);
    }
    return { questions, body };
  };

  const addTools = (el, body, question) => {
    const tools = document.createElement("div");
    tools.className = "chat-tools";
    const mk = (label, title, fn) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = label; b.title = title; b.setAttribute("aria-label", title);
      b.addEventListener("click", () => fn(b));
      tools.appendChild(b);
    };
    mk("Copy", "Copy answer", async (b) => {
      try { await navigator.clipboard.writeText(body); b.textContent = "Copied"; } catch { b.textContent = "Press Ctrl+C"; }
      setTimeout(() => (b.textContent = "Copy"), 1500);
    });
    const rate = (rating) => (b) => {
      fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating, question, answer: body }) }).catch(() => {});
      tools.querySelectorAll("button").forEach((x) => { if (x.dataset.rate) x.disabled = true; });
      b.textContent = "Thanks";
    };
    mk("👍", "Helpful", rate("up")); tools.lastChild.dataset.rate = "1";
    mk("👎", "Not helpful", rate("down")); tools.lastChild.dataset.rate = "1";
    el.appendChild(tools);
  };

  const add = (role, text, opts = {}) => {
    const el = document.createElement("div");
    el.className = `chat-msg chat-${role}`;
    if (role === "bot") render(el, text, { final: opts.final !== false }); else el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  };

  /* ---------- conversation ---------- */
  const ask = async (question) => {
    const text = question.trim().slice(0, 4000);
    if (!text || busy) return;
    if (text === "Match me to a job offer") {
      input.placeholder = "Paste the job description here…";
      input.focus();
      return;
    }
    busy = true;
    sendBtn.disabled = true;
    suggestions.hidden = true;
    add("user", text.length > 400 ? `${text.slice(0, 400)}…` : text);
    history.push({ role: "user", content: text });
    transcript.push({ role: "user", text: text.length > 400 ? `${text.slice(0, 400)}…` : text });
    const el = add("bot", "Thinking…", { final: false });
    el.classList.add("is-pending");
    let full = "";
    let ok = false;
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history.slice(-8) }) });
      if (!(res.headers.get("content-type") || "").includes("text/event-stream")) {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.reply) { full = data.reply; render(el, full); el.classList.remove("is-pending"); ok = true; }
        else throw new Error(data.error || "Request failed");
      }
      if (!ok) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop();
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const evt = JSON.parse(line.slice(5));
          if (evt.t) { full += evt.t; el.classList.remove("is-pending"); render(el, full); log.scrollTop = log.scrollHeight; }
          if (evt.error && !full) throw new Error(evt.error);
        }
      }
      if (!full.trim()) throw new Error("Request failed");
      ok = true;
      }
    } catch (err) {
      el.classList.remove("is-pending");
      el.textContent = err.message && err.message !== "Request failed" ? err.message : "Sorry, the assistant is unavailable right now. Please email me directly.";
      history.pop(); transcript.pop();
    }
    if (ok) {
      const { questions, body } = render(el, full, { final: true });
      addTools(el, body, text);
      history.push({ role: "assistant", content: body });
      transcript.push({ role: "bot", text: full });
      
    }
    save();
    busy = false;
    sendBtn.disabled = false;
    input.placeholder = "Ask a question…";
    log.scrollTop = log.scrollHeight;
    input.focus();
  };

  /* ---------- voice input ---------- */
  const mic = root.querySelector(".chat-mic");
  const MAX_SECONDS = 60;
  let recorder = null;
  let discard = false;

  // any recorded format -> 16 kHz mono WAV (base64), which Gemini accepts from every browser
  const toWavBase64 = async (blob) => {
    const ctx = new AudioContext();
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    ctx.close();
    const rate = 16000;
    const offline = new OfflineAudioContext(1, Math.ceil(Math.min(decoded.duration, MAX_SECONDS) * rate), rate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const samples = (await offline.startRendering()).getChannelData(0);
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const str = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    str(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVEfmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, "data"); view.setUint32(40, samples.length * 2, true);
    samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.readAsDataURL(new Blob([view]));
    });
  };

  const transcribe = async (blob) => {
    mic.disabled = true;
    input.placeholder = "Transcribing…";
    let message = "Ask a question…";
    try {
      const res = await fetch("/api/transcribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ audio: await toWavBase64(blob) }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      if (data.text) { input.value = `${input.value} ${data.text}`.trim().slice(0, 4000); autosize(); input.focus(); }
      else message = "I did not hear anything, please try again.";
    } catch (err) {
      message = err.message || "Voice input failed, please type.";
    }
    input.placeholder = message;
    mic.disabled = false;
  };

  const stopRecording = () => { if (recorder?.state === "recording") recorder.stop(); };

  const startRecording = async () => {
    mic.disabled = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      recorder = new MediaRecorder(stream);
      discard = panel.hidden; // chat closed while the permission prompt was open
      const timer = setTimeout(stopRecording, MAX_SECONDS * 1000);
      recorder.addEventListener("dataavailable", (e) => chunks.push(e.data));
      recorder.addEventListener("stop", () => {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop()); // releases the microphone
        mic.classList.remove("is-recording");
        mic.setAttribute("aria-pressed", "false");
        input.placeholder = "Ask a question…";
        if (!discard) transcribe(new Blob(chunks, { type: recorder.mimeType }));
      });
      recorder.start();
      mic.classList.add("is-recording");
      mic.setAttribute("aria-pressed", "true");
      input.placeholder = "Listening… tap the mic to stop";
      if (discard) stopRecording();
    } catch {
      input.placeholder = "Microphone not available, please type.";
    }
    mic.disabled = false;
  };

  // shown only where recording is supported
  if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder && window.AudioContext && window.OfflineAudioContext) {
    mic.hidden = false;
    mic.addEventListener("click", () => (recorder?.state === "recording" ? stopRecording() : startRecording()));
  }

  /* ---------- UI wiring ---------- */
  const setOpen = (open) => {
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
    root.classList.toggle("is-open", open);
    if (!open) { discard = true; stopRecording(); }
    // no autofocus on touch screens: the keyboard would cover half the chat on opening
    if (open) { fitViewport(); log.scrollTop = log.scrollHeight; if (!matchMedia("(pointer: coarse)").matches) input.focus(); }
  };

  // keep the panel (and its close button) inside the visible area when the mobile keyboard is open
  const fitViewport = () => {
    const vv = window.visualViewport;
    if (!vv || panel.hidden || window.innerWidth > 600) { root.style.removeProperty("--chat-vh"); root.style.removeProperty("bottom"); return; }
    root.style.setProperty("--chat-vh", `${vv.height}px`);
    root.style.bottom = `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 12}px`;
  };
  window.visualViewport?.addEventListener("resize", fitViewport);
  window.visualViewport?.addEventListener("scroll", fitViewport);

  const autosize = () => { input.style.height = "auto"; input.style.height = `${Math.min(input.scrollHeight, 120)}px`; };
  input.addEventListener("input", autosize);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); const v = input.value; input.value = ""; autosize(); ask(v); });
  suggestions.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) ask(b.textContent); });
  launcher.addEventListener("click", () => setOpen(panel.hidden));
  closeBtn.addEventListener("click", () => { setOpen(false); launcher.focus(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden && !calendarDialog.open) setOpen(false); });

  // restore the conversation of this browser session
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) || "null");
    if (saved && Array.isArray(saved.transcript)) { history = saved.history || []; transcript = saved.transcript; }
  } catch { /* ignore */ }
  add("bot", WELCOME, { final: false });
  transcript.forEach((m) => add(m.role, m.text));
  suggestions.hidden = transcript.length > 0;
})();
