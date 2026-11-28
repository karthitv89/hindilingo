/* HindiLingo – lesson engine, tracking and UI. No build step, no dependencies. */
(() => {
"use strict";

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const pad = (n) => String(n).padStart(2, "0");
const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => fmtDate(new Date());
const parseDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return fmtDate(d); };
const diffDays = (a, b) => { const A = parseDate(a), B = parseDate(b); return Math.round((Date.UTC(B.getFullYear(), B.getMonth(), B.getDate()) - Date.UTC(A.getFullYear(), A.getMonth(), A.getDate())) / 864e5); };

const PLAN_DAYS = 60;
const MAX_LEVEL = 3;
const SRS_INTERVALS = [0, 1, 2, 4, 7, 14];

// ---------- state ----------
const STORE_KEY = "hindilingo.v1";
const defaultState = () => ({
  v: 1, startDate: today(), xp: 0, bestStreak: 0,
  days: {},        // date -> { xp, secs, sessions }
  lessons: {},     // lessonId -> { level, done, best }
  checkpoints: {}, // unitId -> true
  items: {},       // itemKey -> { s, c, w, due }
  achievements: {},
  settings: { script: true, sfx: true, speakEx: true, listenEx: true, rate: 0.9, goalMin: 15, unlockAll: false },
});
let S = load();
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return defaultState();
    const d = defaultState(), s = JSON.parse(raw);
    return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } };
  } catch { return defaultState(); }
}
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
const day = (d = today()) => (S.days[d] ||= { xp: 0, secs: 0, sessions: 0 });

function streak() {
  let d = today(), n = 0;
  if (!(S.days[d]?.xp > 0)) d = addDays(d, -1);
  while (S.days[d]?.xp > 0) { n++; d = addDays(d, -1); }
  return n;
}
const planDay = () => Math.max(1, diffDays(S.startDate, today()) + 1);
const goalSecs = () => S.settings.goalMin * 60;

// ---------- path ----------
const NODES = [];
UNITS.forEach((u, ui) => {
  u.lessons.forEach((l) => NODES.push({ kind: "lesson", unit: u, unitIndex: ui, lesson: l }));
  NODES.push({ kind: "checkpoint", unit: u, unitIndex: ui });
});
const lessonLevel = (id) => S.lessons[id]?.level || 0;
const nodeDone = (n) => n.kind === "lesson" ? lessonLevel(n.lesson.id) >= 1 : !!S.checkpoints[n.unit.id];
const nodeUnlocked = (i) => S.settings.unlockAll || i === 0 || nodeDone(NODES[i]) || nodeDone(NODES[i - 1]);
const currentNodeIndex = () => {
  for (let i = 0; i < NODES.length; i++) if (!nodeDone(NODES[i]) && nodeUnlocked(i)) return i;
  // everything done once: suggest lowest-level lesson
  let best = -1, lv = 99;
  NODES.forEach((n, i) => { if (n.kind === "lesson" && lessonLevel(n.lesson.id) < lv) { lv = lessonLevel(n.lesson.id); best = i; } });
  return lv < MAX_LEVEL ? best : -1;
};
const TOTAL_SESSIONS = ALL_LESSONS.length * MAX_LEVEL + UNITS.length;
const doneSessions = () => ALL_LESSONS.reduce((a, l) => a + lessonLevel(l.id), 0) + Object.keys(S.checkpoints).length;
const seenItems = () => Object.keys(S.items).map((k) => ALL_ITEMS[k]).filter(Boolean);

// ---------- text matching ----------
function normRom(s) {
  s = s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  s = s.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  s = s.replace(/aa/g, "a").replace(/ee/g, "i").replace(/oo/g, "u").replace(/w/g, "v").replace(/z/g, "j")
       .replace(/ph/g, "f").replace(/q/g, "k").replace(/chh/g, "ch");
  s = s.replace(/([a-z])\1+/g, "$1");
  s = s.replace(/([aeiou])n\b/g, "$1").replace(/\b(ye|vo|to)h\b/g, "$1");
  return s;
}
const EN_CONTRACTIONS = { "i'm": "i am", "it's": "it is", "don't": "do not", "didn't": "did not", "i'll": "i will", "we'll": "we will", "you'll": "you will", "let's": "let us", "what's": "what is", "there's": "there is", "he's": "he is", "she's": "she is", "isn't": "is not", "that's": "that is", "you're": "you are", "we're": "we are", "can't": "can not", "cannot": "can not", "how's": "how is" };
function normEn(s) {
  s = s.toLowerCase().replace(/[’`]/g, "'").replace(/\([^)]*\)/g, " ");
  s = s.replace(/[a-z]+'[a-z]+/g, (w) => EN_CONTRACTIONS[w] || w.replace("'", ""));
  s = s.replace(/[^a-z0-9 ]/g, " ").replace(/\b(im|dont|didnt|lets|whats|thats|isnt|youre|cant)\b/g, (w) => EN_CONTRACTIONS[{ im: "i'm", dont: "don't", didnt: "didn't", lets: "let's", whats: "what's", thats: "that's", isnt: "isn't", youre: "you're", cant: "can't" }[w]]);
  s = s.replace(/\b(the|a|an)\b/g, " ").replace(/\s+/g, " ").trim();
  return s;
}
const normDev = (s) => s.replace(/[\s?!,.।|"'‘’“”-]/g, "").replace(/़/g, "").replace(/ँ/g, "ं").replace(/[‌‍]/g, "");
const hasDev = (s) => /[ऀ-ॿ]/.test(s);
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const allowed = (t) => t.length <= 4 ? 0 : t.length <= 10 ? 1 : 2;
const sim = (a, b) => 1 - lev(a, b) / Math.max(a.length, b.length, 1);
// returns "exact" | "typo" | false
function matchAny(input, targets, norm) {
  const x = norm(input); if (!x) return false;
  let typo = false;
  for (const t of targets) { const y = norm(t); if (x === y) return "exact"; if (lev(x, y) <= allowed(y)) typo = true; }
  return typo ? "typo" : false;
}
function checkHindi(input, item) {
  if (hasDev(input)) { const x = normDev(input), y = normDev(item.hi); return x === y ? "exact" : lev(x, y) <= allowed(y) ? "typo" : false; }
  return matchAny(input, item.rom, normRom);
}
const checkEnglish = (input, item) => matchAny(input, item.en, normEn);

// ---------- audio ----------
let hindiVoice = null, anyVoices = false;
function loadVoices() {
  if (!("speechSynthesis" in window)) return;
  const v = speechSynthesis.getVoices(); anyVoices = v.length > 0;
  hindiVoice = v.find((x) => /^hi/i.test(x.lang) && /google/i.test(x.name)) || v.find((x) => /^hi/i.test(x.lang)) || null;
}
if ("speechSynthesis" in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function speak(item, slow = false) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(hindiVoice ? item.hi : item.rom[0]);
  if (hindiVoice) { u.voice = hindiVoice; u.lang = hindiVoice.lang; } else { u.lang = "en-IN"; }
  u.rate = slow ? 0.55 : S.settings.rate;
  speechSynthesis.speak(u);
}
const canListen = () => !!hindiVoice && S.settings.listenEx;
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const canSpeak = () => !!SpeechRec && S.settings.speakEx;

let actx;
function sfx(kind) {
  if (!S.settings.sfx) return;
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const notes = { ok: [660, 880], bad: [220, 180], done: [523, 659, 784, 1047], tap: [500] }[kind];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = kind === "bad" ? "sawtooth" : "sine"; o.frequency.value = f;
      const t = actx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === "tap" ? 0.05 : 0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.2);
    });
  } catch {}
}

// ---------- display helpers ----------
const hiHTML = (it, cls = "") => `<span class="hi ${cls}"><span class="rom">${esc(it.rom[0])}</span>${S.settings.script ? `<span class="dev">${esc(it.hi)}</span>` : ""}</span>`;
const speakerBtn = (key, slow = false, big = false) => `<button class="spk ${big ? "big" : ""}" data-say="${key}" ${slow ? 'data-slow="1"' : ""} aria-label="Play audio">${slow ? "🐢" : "🔊"}</button>`;
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-say]"); if (!b) return;
  e.stopPropagation(); speak(ALL_ITEMS[b.dataset.say], !!b.dataset.slow);
});
function toast(msg, ms = 2600) {
  const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg;
  document.body.appendChild(t); setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 400); }, ms);
}
function modal(html, onMount) {
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div class="sheet"><button class="x close" aria-label="Close">✕</button>${html}</div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.addEventListener("click", (e) => { if (e.target === m || e.target.closest(".close")) close(); });
  onMount?.(m, close);
  return close;
}

// ---------- header & nav ----------
let tab = "learn";
function renderHeader() {
  const d = day(), mins = Math.floor(d.secs / 60), pct = Math.min(1, d.secs / goalSecs());
  const st = streak();
  $("#topbar").innerHTML = `
    <div class="brand"><span class="logo">ह</span><span>HindiLingo</span></div>
    <div class="stats">
      <span class="stat ${d.xp > 0 ? "fire" : "dim"}" title="Day streak">🔥 ${st}</span>
      <span class="stat" title="Total XP">⚡ ${S.xp}</span>
      <span class="stat goal" title="Today's goal">
        <svg viewBox="0 0 36 36" class="ring"><circle cx="18" cy="18" r="15" class="bg"/><circle cx="18" cy="18" r="15" class="fg" style="stroke-dasharray:${(pct * 94.2).toFixed(1)} 94.2;opacity:${pct > 0 ? 1 : 0}"/></svg>
        ${mins}/${S.settings.goalMin}m
      </span>
    </div>`;
}
function setTab(t) {
  tab = t;
  $$("#nav button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  render();
  window.scrollTo(0, 0);
}
function render() {
  renderHeader();
  ({ learn: renderLearn, practice: renderPractice, phrases: renderPhrases, progress: renderProgress, settings: renderSettings })[tab]();
}

// ---------- Learn tab ----------
function planStatus() {
  const n = Math.min(planDay(), PLAN_DAYS), expected = Math.round(((n - 1) / PLAN_DAYS) * TOTAL_SESSIONS), done = doneSessions();
  if (planDay() > PLAN_DAYS) return { cls: "ok", text: done >= TOTAL_SESSIONS ? "Plan complete! 🎉" : "60 days done – keep going!" };
  if (done >= expected) return { cls: "ok", text: done > expected + 2 ? "Ahead of plan 🚀" : "On track ✅" };
  return { cls: "warn", text: `${expected - done} lesson${expected - done > 1 ? "s" : ""} behind plan` };
}
function renderLearn() {
  const d = day(), cur = currentNodeIndex(), ps = planStatus();
  const goalDone = d.secs >= goalSecs();
  const offsets = [0, 52, 84, 52, 0, -52, -84, -52];
  let html = `
    <section class="card today">
      <div class="row between">
        <div><div class="eyebrow">Day ${Math.min(planDay(), PLAN_DAYS)} of ${PLAN_DAYS}</div>
        <h2>${goalDone ? "Daily goal reached! 🎯" : `${Math.max(0, Math.ceil((goalSecs() - d.secs) / 60))} min left today`}</h2>
        <div class="plan ${ps.cls}">${ps.text} · ${doneSessions()}/${TOTAL_SESSIONS} sessions</div></div>
        <div class="bigring">${ringSVG(Math.min(1, d.secs / goalSecs()), `${Math.floor(d.secs / 60)}<small>/${S.settings.goalMin}</small>`)}</div>
      </div>
      <div class="row gap">
        ${cur >= 0 ? `<button class="btn primary grow" id="go">${d.sessions ? "Continue" : "Start today's lesson"}</button>` : ""}
        ${dueItems().length ? `<button class="btn grow" id="rev">Review ${dueItems().length} due</button>` : ""}
      </div>
    </section>`;
  let k = 0;
  UNITS.forEach((u, ui) => {
    const tr = TRACKS[u.track];
    html += `<section class="unit" style="--c:${tr.color}">
      <div class="unit-head">
        <div><div class="eyebrow">Unit ${ui + 1} · ${tr.emoji} ${tr.name}</div><h3>${esc(u.title)}</h3></div>
        <button class="btn ghost small" data-guide="${u.id}">📖 Guide</button>
      </div><div class="nodes">`;
    NODES.forEach((n, i) => {
      if (n.unit !== u) return;
      const un = nodeUnlocked(i), lv = n.kind === "lesson" ? lessonLevel(n.lesson.id) : 0;
      const isCur = i === cur, cp = n.kind === "checkpoint";
      const icon = !un ? "🔒" : cp ? (S.checkpoints[u.id] ? "🏆" : "🏁") : lv >= MAX_LEVEL ? "👑" : isCur ? "★" : lv ? "✓" : "★";
      const crowns = cp ? "" : `<div class="crowns">${[1, 2, 3].map((c) => `<i class="${lv >= c ? "on" : ""}"></i>`).join("")}</div>`;
      html += `<div class="node-wrap" style="transform:translateX(${offsets[k++ % offsets.length]}px)">
        ${isCur ? `<div class="bubble">${lessonLevel(n.lesson?.id) ? "PRACTICE" : "START"}</div>` : ""}
        <button class="node ${un ? "" : "locked"} ${isCur ? "cur" : ""} ${lv >= MAX_LEVEL || (cp && S.checkpoints[u.id]) ? "gold" : ""} ${cp ? "cp" : ""}" data-node="${i}">${icon}</button>
        <div class="node-label">${esc(cp ? "Unit review" : n.lesson.title)}</div>${crowns}
      </div>`;
    });
    html += `</div></section>`;
  });
  $("#view").innerHTML = html;
  $("#go")?.addEventListener("click", () => openNode(cur));
  $("#rev")?.addEventListener("click", () => startPractice("smart"));
  $$("[data-node]").forEach((b) => b.addEventListener("click", () => openNode(+b.dataset.node)));
  $$("[data-guide]").forEach((b) => b.addEventListener("click", () => openGuide(b.dataset.guide)));
  $(".node.cur")?.scrollIntoView({ block: "center", behavior: "instant" });
  window.scrollTo(0, 0);
}
function ringSVG(p, label) {
  return `<svg viewBox="0 0 64 64" class="ring2"><circle cx="32" cy="32" r="27" class="bg"/><circle cx="32" cy="32" r="27" class="fg" style="stroke-dasharray:${(p * 169.6).toFixed(1)} 169.6;opacity:${p > 0 ? 1 : 0}"/></svg><span>${label}</span>`;
}
function openNode(i) {
  const n = NODES[i]; if (!n) return;
  if (!nodeUnlocked(i)) { toast("🔒 Finish the previous lesson to unlock this one"); return; }
  const tr = TRACKS[n.unit.track];
  if (n.kind === "checkpoint") {
    modal(`<div class="eyebrow">${tr.emoji} Unit ${n.unitIndex + 1} review</div><h2>${esc(n.unit.title)}</h2>
      <p>Mixed practice of everything in this unit. Earns 20 XP.</p>
      <button class="btn primary wide" id="st">Start review</button>`, (m, close) => {
      $("#st", m).onclick = () => { close(); startCheckpoint(n.unit); };
    });
    return;
  }
  const lv = lessonLevel(n.lesson.id), next = Math.min(lv + 1, MAX_LEVEL);
  const lvlText = ["", "Level 1 · meet the words (multiple choice & matching)", "Level 2 · build sentences & listen", "Level 3 · type it & say it out loud"][next];
  modal(`<div class="eyebrow">${tr.emoji} ${tr.name} · Unit ${n.unitIndex + 1}</div><h2>${esc(n.lesson.title)}</h2>
    <div class="crowns big">${[1, 2, 3].map((c) => `<i class="${lv >= c ? "on" : ""}"></i>`).join("")}</div>
    <p class="muted">${lv >= MAX_LEVEL ? "Mastered! Replay to keep it fresh." : lvlText}</p>
    <div class="tip">💡 ${esc(n.lesson.tip)}</div>
    <button class="btn primary wide" id="st">${lv >= MAX_LEVEL ? "Replay (+5 XP)" : lv ? `Start level ${next} (+10 XP)` : "Start (+10 XP)"}</button>`, (m, close) => {
    $("#st", m).onclick = () => { close(); startLesson(n.lesson, next, lv >= MAX_LEVEL); };
  });
}
function openGuide(unitId) {
  const u = UNITS.find((x) => x.id === unitId);
  modal(`<div class="eyebrow">${TRACKS[u.track].emoji} Guidebook</div><h2>${esc(u.title)}</h2>
    ${u.lessons.map((l) => `<h4>${esc(l.title)}</h4><div class="tip">💡 ${esc(l.tip)}</div>
      <ul class="phr">${l.items.map((it) => `<li>${speakerBtn(it.key)}<div>${hiHTML(it)}<div class="en">${esc(it.en[0])}</div></div></li>`).join("")}</ul>`).join("")}`);
}

// ---------- Practice tab ----------
const dueItems = () => Object.entries(S.items).filter(([k, v]) => ALL_ITEMS[k] && v.due <= today()).map(([k]) => ALL_ITEMS[k]);
const weakItems = () => Object.entries(S.items).filter(([k, v]) => ALL_ITEMS[k] && v.w > 0).sort((a, b) => (b[1].w - b[1].c * 0.3) - (a[1].w - a[1].c * 0.3)).map(([k]) => ALL_ITEMS[k]);
function renderPractice() {
  const seen = seenItems(), due = dueItems();
  const card = (id, emoji, title, sub, n, need = 4, blocked = "") => { const off = blocked || n < need; return `<button class="card pcard ${off ? "disabled" : ""}" data-p="${id}" ${off ? "disabled" : ""}>
    <span class="pemoji">${emoji}</span><span><b>${title}</b><small>${blocked || (n < need ? `Learn ${need - n} more phrase${need - n > 1 ? "s" : ""} first` : sub)}</small></span></button>`; };
  const trackN = (t) => seen.filter((i) => i.track === t).length;
  $("#view").innerHTML = `
    <h2 class="title">Practice</h2>
    <p class="muted">Practice sessions strengthen words you've already met and count toward your daily goal.</p>
    ${card("smart", "🧠", "Smart review", due.length ? `${due.length} phrase${due.length > 1 ? "s are" : " is"} due – review before you forget` : "Nothing due – practice your oldest phrases", seen.length)}
    ${card("weak", "🎯", "Fix my mistakes", "Phrases you got wrong most often", weakItems().length, 2)}
    ${card("cricket", "🏏", "Cricket quick-fire", "Get match-ready before you play", trackN("cricket"))}
    ${card("office", "💼", "Office quick-fire", "Warm up before work", trackN("office"))}
    ${card("movies", "🎬", "Movie night quick-fire", "Warm up before a Hindi film", trackN("movies"))}
    ${card("listen", "🎧", "Listening drill", "Train your ear for fast dialogue", seen.length, 4, hindiVoice ? "" : "Needs a Hindi voice on this device – see Settings")}
    ${card("speak", "🎙️", "Speaking drill", "Say phrases out loud and get checked", seen.length, 4, SpeechRec ? "" : "Not supported in this browser – use Chrome or Edge")}`;
  $$("[data-p]").forEach((b) => b.addEventListener("click", () => startPractice(b.dataset.p)));
}

// ---------- Phrasebook tab ----------
let phraseFilter = "all", phraseQuery = "";
function renderPhrases() {
  $("#view").innerHTML = `
    <h2 class="title">Phrasebook</h2>
    <input id="q" class="input" placeholder="Search English or Hindi…" value="${esc(phraseQuery)}">
    <div class="chips">${["all", ...Object.keys(TRACKS)].map((t) => `<button class="chip ${phraseFilter === t ? "on" : ""}" data-f="${t}">${t === "all" ? "All" : TRACKS[t].emoji + " " + TRACKS[t].name}</button>`).join("")}</div>
    <div id="plist"></div>`;
  const draw = () => {
    const q = phraseQuery.trim().toLowerCase();
    const list = ALL_LESSONS.filter((l) => phraseFilter === "all" || l.track === phraseFilter).map((l) => {
      const its = l.items.filter((it) => !q || it.en.join(" ").toLowerCase().includes(q) || it.rom.join(" ").toLowerCase().includes(q) || it.hi.includes(q));
      if (!its.length) return "";
      return `<h4>${TRACKS[l.track].emoji} ${esc(l.title)}</h4><ul class="phr">${its.map((it) => {
        const st = S.items[it.key];
        return `<li class="${st ? "" : "unseen"}">${speakerBtn(it.key)}<div>${hiHTML(it)}<div class="en">${esc(it.en.join(" · "))}</div></div>${st ? `<span class="str s${Math.min(st.s, 5)}" title="Strength">${"●".repeat(Math.max(1, Math.ceil(st.s / 2)))}</span>` : ""}</li>`;
      }).join("")}</ul>`;
    }).join("");
    $("#plist").innerHTML = list || `<p class="muted">No matches.</p>`;
  };
  draw();
  $("#q").addEventListener("input", (e) => { phraseQuery = e.target.value; draw(); });
  $$("[data-f]").forEach((b) => b.addEventListener("click", () => { phraseFilter = b.dataset.f; renderPhrases(); }));
}

// ---------- Progress tab ----------
const ACH = [
  { id: "first", e: "🐣", t: "First lesson", d: "Finish your first lesson", test: () => doneSessions() >= 1 },
  { id: "s3", e: "🔥", t: "On fire", d: "3-day streak", test: () => S.bestStreak >= 3 },
  { id: "s7", e: "📅", t: "One week", d: "7-day streak", test: () => S.bestStreak >= 7 },
  { id: "s30", e: "💪", t: "Habit made", d: "30-day streak", test: () => S.bestStreak >= 30 },
  { id: "s60", e: "🏅", t: "60-day hero", d: "60-day streak – the full plan", test: () => S.bestStreak >= 60 },
  { id: "perfect", e: "💯", t: "Perfectionist", d: "Finish a lesson with no mistakes", test: () => !!S.achievements.perfectFlag },
  { id: "w50", e: "📚", t: "50 phrases", d: "Meet 50 phrases", test: () => seenItems().length >= 50 },
  { id: "w150", e: "🧠", t: "150 phrases", d: "Meet 150 phrases", test: () => seenItems().length >= 150 },
  { id: "xp500", e: "⚡", t: "500 XP", d: "Earn 500 XP", test: () => S.xp >= 500 },
  { id: "xp2000", e: "🌟", t: "2000 XP", d: "Earn 2000 XP", test: () => S.xp >= 2000 },
  { id: "cricket", e: "🏏", t: "Gully cricketer", d: "Finish every cricket lesson once", test: () => trackDone("cricket") },
  { id: "office", e: "💼", t: "Office pro", d: "Finish every office lesson once", test: () => trackDone("office") },
  { id: "movies", e: "🎬", t: "Filmy", d: "Finish every movie lesson once", test: () => trackDone("movies") },
  { id: "master", e: "👑", t: "Hindi master", d: "Reach level 3 in every lesson", test: () => ALL_LESSONS.every((l) => lessonLevel(l.id) >= MAX_LEVEL) },
];
const trackDone = (t) => ALL_LESSONS.filter((l) => l.track === t).every((l) => lessonLevel(l.id) >= 1);
function checkAchievements() {
  ACH.forEach((a) => { if (!S.achievements[a.id] && a.test()) { S.achievements[a.id] = today(); setTimeout(() => toast(`${a.e} Achievement unlocked: <b>${a.t}</b>`, 3500), 600); } });
}
function renderProgress() {
  const seen = seenItems(), mastered = seen.filter((i) => S.items[i.key].s >= 4).length;
  const totalSecs = Object.values(S.days).reduce((a, d) => a + d.secs, 0);
  let correct = 0, wrong = 0; Object.values(S.items).forEach((v) => { correct += v.c; wrong += v.w; });
  const acc = correct + wrong ? Math.round((correct / (correct + wrong)) * 100) : 0;
  // 60-day calendar
  let cal = "";
  for (let i = 0; i < PLAN_DAYS; i++) {
    const ds = addDays(S.startDate, i), d = S.days[ds], future = ds > today();
    const lvl = !d || !d.secs ? 0 : d.secs >= goalSecs() ? 3 : d.secs >= goalSecs() / 2 ? 2 : 1;
    cal += `<div class="cal l${lvl} ${ds === today() ? "today" : ""} ${future ? "future" : ""}" title="Day ${i + 1} · ${ds}${d ? ` · ${Math.round(d.secs / 60)} min · ${d.xp} XP` : ""}">${i + 1}</div>`;
  }
  // last 7 days
  const last7 = [...Array(7)].map((_, i) => addDays(today(), i - 6));
  const maxXp = Math.max(30, ...last7.map((ds) => S.days[ds]?.xp || 0));
  const bars = last7.map((ds) => { const x = S.days[ds]?.xp || 0; return `<div class="bar"><span class="val">${x || ""}</span><div style="height:${(x / maxXp) * 100}%"></div><span class="lbl">${"SMTWTFS"[parseDate(ds).getDay()]}</span></div>`; }).join("");
  const tracks = Object.entries(TRACKS).map(([t, tr]) => {
    const ls = ALL_LESSONS.filter((l) => l.track === t), got = ls.reduce((a, l) => a + lessonLevel(l.id), 0), max = ls.length * MAX_LEVEL;
    return `<div class="tp"><div class="row between"><span>${tr.emoji} ${tr.name}</span><span class="muted">${got}/${max} 👑</span></div><div class="pbar"><div style="width:${(got / max) * 100}%;background:${tr.color}"></div></div></div>`;
  }).join("");
  const weak = weakItems().slice(0, 6);
  $("#view").innerHTML = `
    <h2 class="title">Your progress</h2>
    <div class="grid4">
      <div class="card stat-card"><b>🔥 ${streak()}</b><small>day streak</small></div>
      <div class="card stat-card"><b>🏆 ${S.bestStreak}</b><small>best streak</small></div>
      <div class="card stat-card"><b>⚡ ${S.xp}</b><small>total XP</small></div>
      <div class="card stat-card"><b>⏱ ${Math.round(totalSecs / 60)}</b><small>minutes</small></div>
      <div class="card stat-card"><b>📚 ${seen.length}</b><small>phrases met</small></div>
      <div class="card stat-card"><b>💎 ${mastered}</b><small>mastered</small></div>
      <div class="card stat-card"><b>🎯 ${acc}%</b><small>accuracy</small></div>
      <div class="card stat-card"><b>📈 ${doneSessions()}</b><small>sessions done</small></div>
    </div>
    <section class="card"><div class="row between"><h3>60-day plan</h3><span class="plan ${planStatus().cls}">${planStatus().text}</span></div>
      <p class="muted small">Started ${S.startDate}. Full square = ${S.settings.goalMin}-minute goal met.</p>
      <div class="calendar">${cal}</div></section>
    <section class="card"><h3>XP this week</h3><div class="bars">${bars}</div></section>
    <section class="card"><h3>Tracks</h3>${tracks}</section>
    <section class="card"><h3>Needs work</h3>${weak.length ? `<ul class="phr">${weak.map((it) => `<li>${speakerBtn(it.key)}<div>${hiHTML(it)}<div class="en">${esc(it.en[0])}</div></div><span class="muted small">✗${S.items[it.key].w}</span></li>`).join("")}</ul><button class="btn wide" id="fixw">Practice these</button>` : `<p class="muted">No mistakes yet. Nice!</p>`}</section>
    <section class="card"><h3>Achievements</h3><div class="ach">${ACH.map((a) => `<div class="a ${S.achievements[a.id] ? "on" : ""}"><span>${a.e}</span><b>${a.t}</b><small>${a.d}</small></div>`).join("")}</div></section>`;
  $("#fixw")?.addEventListener("click", () => startPractice("weak"));
}

// ---------- Settings tab ----------
let installEvt = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if (tab === "settings") renderSettings(); });
function renderSettings() {
  const s = S.settings;
  const tog = (k, label, sub) => `<label class="setrow"><span><b>${label}</b><small>${sub}</small></span><input type="checkbox" data-set="${k}" ${s[k] ? "checked" : ""}></label>`;
  $("#view").innerHTML = `
    <h2 class="title">Settings</h2>
    ${installEvt ? `<button class="btn primary wide" id="inst">📲 Install HindiLingo on this device</button>` : ""}
    <section class="card">
      ${tog("script", "Show Devanagari script", "Show हिंदी letters under the romanized Hindi")}
      ${tog("sfx", "Sound effects", "Dings for right and wrong answers")}
      ${tog("listenEx", "Listening exercises", hindiVoice ? `Voice: ${esc(hindiVoice.name)}` : "No Hindi voice found on this device (see below)")}
      ${tog("speakEx", "Speaking exercises", SpeechRec ? "Uses your microphone (needs internet)" : "Not supported in this browser – use Chrome or Edge")}
      ${tog("unlockAll", "Unlock all lessons", "Jump to any lesson, e.g. cricket before Sunday's match")}
      <label class="setrow"><span><b>Daily goal</b><small>Minutes of practice per day</small></span>
        <select data-num="goalMin">${[5, 10, 15, 20, 30].map((m) => `<option ${s.goalMin === m ? "selected" : ""} value="${m}">${m} min</option>`).join("")}</select></label>
      <label class="setrow"><span><b>Voice speed</b><small>${s.rate.toFixed(2)}×</small></span>
        <input type="range" min="0.5" max="1.2" step="0.05" value="${s.rate}" data-num="rate"></label>
      <label class="setrow"><span><b>Plan start date</b><small>Day 1 of your 60-day plan</small></span>
        <input type="date" id="start" value="${S.startDate}"></label>
      <button class="btn ghost small" id="testv">🔊 Test voice</button>
    </section>
    ${hindiVoice ? "" : `<section class="card tip"><b>Get a real Hindi voice</b><br>
      <b>Android:</b> Settings → Google → Text-to-speech → install Hindi.<br>
      <b>Windows:</b> Settings → Time & language → Speech → Add voices → Hindi (India), then restart the browser.<br>
      Until then, audio reads the romanized text.</section>`}
    <section class="card">
      <h3>Phone ⇄ laptop sync</h3>
      <p class="muted small">Progress is saved on each device. To move it, copy your progress code on one device and paste it on the other.</p>
      <div class="row gap"><button class="btn grow" id="exp">Copy progress code</button><button class="btn grow" id="imp">Paste progress code</button></div>
    </section>
    <section class="card"><button class="btn danger wide" id="reset">Reset all progress</button></section>
    <p class="muted small center">HindiLingo · ${ALL_LESSONS.length} lessons · ${Object.keys(ALL_ITEMS).length} phrases · works offline</p>`;
  $$("[data-set]").forEach((el) => el.addEventListener("change", () => { s[el.dataset.set] = el.checked; save(); render(); }));
  $$("[data-num]").forEach((el) => el.addEventListener("change", () => { s[el.dataset.num] = +el.value; save(); render(); }));
  $("#start").addEventListener("change", (e) => { if (e.target.value) { S.startDate = e.target.value; save(); render(); } });
  $("#testv").onclick = () => speak({ hi: "नमस्ते! क्या शॉट है!", rom: ["namaste! kya shot hai!"] });
  $("#inst")?.addEventListener("click", async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; renderSettings(); });
  $("#exp").onclick = async () => {
    const code = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
    try { await navigator.clipboard.writeText(code); toast("Progress code copied – paste it on your other device"); }
    catch { modal(`<h3>Your progress code</h3><textarea class="input code" readonly>${code}</textarea>`, (m) => $("textarea", m).select()); }
  };
  $("#imp").onclick = () => modal(`<h3>Paste progress code</h3><p class="muted small">This replaces the progress on this device.</p><textarea class="input code" id="code"></textarea><button class="btn primary wide" id="doimp">Import</button>`, (m, close) => {
    $("#doimp", m).onclick = () => {
      try { const d = JSON.parse(decodeURIComponent(escape(atob($("#code", m).value.trim())))); if (!d.days || !d.lessons) throw 0; S = { ...defaultState(), ...d, settings: { ...defaultState().settings, ...d.settings } }; save(); close(); render(); toast("Progress imported ✅"); }
      catch { toast("That code doesn't look right"); }
    };
  });
  $("#reset").onclick = () => { if (confirm("Delete ALL progress on this device? This cannot be undone.")) { S = defaultState(); save(); setTab("learn"); } };
}

// ---------- session building ----------
const tokensRom = (it) => it.rom[0].replace(/[?!,.]/g, "").split(/\s+/).filter(Boolean);
const tokensEn = (it) => it.en[0].replace(/\([^)]*\)/g, "").replace(/[?!,.]/g, "").split(/\s+/).filter(Boolean);
function exerciseTypes(it, level) {
  const multiHi = tokensRom(it).length >= 2, multiEn = tokensEn(it).length >= 2;
  const t = [];
  if (level <= 1) { t.push("mcqHiEn", "mcqEnHi"); if (canListen()) t.push("listenPick"); }
  else if (level === 2) {
    t.push(multiHi ? "bankEnHi" : "mcqEnHi"); t.push(multiEn ? "bankHiEn" : "typeHiEn");
    if (canListen()) t.push("listenPick", multiHi ? "listenBank" : "listenPick");
  } else {
    t.push("typeEnHi", multiHi ? "bankEnHi" : "typeHiEn");
    if (canListen()) t.push("listenType");
    if (canSpeak()) t.push("speak");
  }
  return t;
}
function buildLessonQueue(items, level, withIntros) {
  const q = [];
  const firstPass = items.map((it) => ({ type: pickOne(exerciseTypes(it, level)), item: it }));
  items.forEach((it, i) => { if (withIntros && !S.items[it.key]) q.push({ type: "intro", item: it }); q.push(firstPass[i]); });
  // second pass on half of the items with a different exercise type
  const second = shuffle(items).slice(0, Math.ceil(items.length / 2)).map((it) => {
    const types = exerciseTypes(it, level), prev = firstPass.find((f) => f.item === it).type;
    return { type: pickOne(types.filter((t) => t !== prev).length ? types.filter((t) => t !== prev) : types), item: it };
  });
  const mid = Math.floor(q.length * 0.6);
  q.splice(mid, 0, { type: "match", items: shuffle(items).slice(0, 5) });
  return q.concat(second);
}
function itemsForReview(exclude, n) {
  const ex = new Set(exclude.map((i) => i.key));
  return shuffle(dueItems().filter((i) => !ex.has(i.key))).slice(0, n);
}
let SES = null;
function startLesson(lesson, level, replay) {
  const review = itemsForReview(lesson.items, level === 1 ? 1 : 2);
  const q = buildLessonQueue(lesson.items, level, true);
  review.forEach((it) => q.splice(Math.floor(Math.random() * q.length) + 1, 0, { type: pickOne(exerciseTypes(it, 2)), item: it }));
  beginSession({ kind: "lesson", lesson, level, replay, queue: q, title: lesson.title });
}
function startCheckpoint(unit) {
  const all = unit.lessons.flatMap((l) => l.items);
  const its = shuffle(all).slice(0, 12);
  const q = its.map((it) => ({ type: pickOne(exerciseTypes(it, 1 + Math.min(2, Math.floor(Math.random() * 3)))), item: it }));
  q.splice(4, 0, { type: "match", items: shuffle(all).slice(0, 5) });
  q.splice(10, 0, { type: "match", items: shuffle(all).slice(0, 5) });
  beginSession({ kind: "checkpoint", unit, queue: q, title: `${unit.title} review` });
}
function startPractice(mode) {
  const seen = seenItems();
  let pool;
  if (mode === "smart") { pool = dueItems(); if (pool.length < 8) pool = pool.concat(shuffle(seen.filter((i) => !pool.includes(i))).sort((a, b) => S.items[a.key].s - S.items[b.key].s)).slice(0, 10); }
  else if (mode === "weak") pool = weakItems();
  else if (TRACKS[mode]) pool = seen.filter((i) => i.track === mode);
  else pool = seen;
  pool = (mode === "smart" || mode === "weak") ? pool.slice(0, 10) : shuffle(pool).slice(0, 10);
  if (!pool.length) { toast("Learn a few lessons first!"); return; }
  let q;
  if (mode === "listen") q = pool.map((it) => ({ type: pickOne(tokensRom(it).length > 1 ? ["listenPick", "listenType", "listenBank"] : ["listenPick", "listenType"]), item: it }));
  else if (mode === "speak") q = pool.map((it) => ({ type: "speak", item: it }));
  else {
    q = pool.map((it) => { const s = S.items[it.key]?.s || 0; return { type: pickOne(exerciseTypes(it, s < 2 ? 1 : s < 4 ? 2 : 3)), item: it }; });
    if (pool.length >= 4) q.splice(Math.min(4, q.length), 0, { type: "match", items: shuffle(pool).slice(0, 5) });
  }
  const names = { smart: "Smart review", weak: "Fix my mistakes", listen: "Listening drill", speak: "Speaking drill", cricket: "Cricket quick-fire", office: "Office quick-fire", movies: "Movie quick-fire" };
  beginSession({ kind: "practice", queue: q, title: names[mode] });
}

// ---------- session runtime ----------
function beginSession(o) {
  SES = { ...o, idx: 0, right: 0, wrongCount: 0, retried: new Set(), start: Date.now(), tick: Date.now(), secs: 0, noSpeak: false };
  $("#lesson").hidden = false; document.body.classList.add("in-lesson");
  renderStep();
}
function tickTime() {
  const now = Date.now(), dt = Math.min(now - SES.tick, 90000) / 1000;
  SES.tick = now; SES.secs += dt;
  day().secs += dt; save();
}
function quitSession() {
  if (SES && SES.idx > 0 && !confirm("Quit this lesson? Your time counts, but the lesson won't be marked complete.")) return;
  if (SES) tickTime();
  closeLesson();
}
function closeLesson() {
  SES = null; window.speechSynthesis?.cancel();
  $("#lesson").hidden = true; document.body.classList.remove("in-lesson");
  render();
}
function recordItem(it, ok) {
  const st = (S.items[it.key] ||= { s: 0, c: 0, w: 0, due: today() });
  if (ok) { st.c++; st.s = Math.min(5, st.s + 1); st.due = addDays(today(), SRS_INTERVALS[st.s]); }
  else { st.w++; st.s = Math.max(0, st.s - 2); st.due = today(); }
}

let ready = false, getAnswer = null, onCheck = null;
function setReady(v) { ready = v; const b = $("#checkBtn"); if (b) b.disabled = !v; }
function renderStep() {
  const step = SES.queue[SES.idx];
  if (!step) return finishSession();
  if (step.type === "speak" && (SES.noSpeak || !SpeechRec)) { step.type = "typeEnHi"; }
  if (step.type.startsWith("listen") && !hindiVoice) { step.type = "mcqHiEn"; }
  ready = false; getAnswer = null; onCheck = null;
  $("#lesson").innerHTML = `
    <div class="ltop"><button class="x" id="quit" aria-label="Quit">✕</button>
      <div class="pbar"><div style="width:${(SES.idx / SES.queue.length) * 100}%"></div></div></div>
    <div class="lbody" id="lbody"></div>
    <div class="lfoot" id="lfoot"><div class="lfoot-in">
      ${step.type === "speak" ? `<button class="btn ghost" id="skipSpeak">Can't speak now</button>` : step.type.startsWith("listen") ? `<button class="btn ghost" id="skipListen">Can't listen now</button>` : "<span></span>"}
      <button class="btn primary" id="checkBtn" disabled>${step.type === "intro" ? "Continue" : "Check"}</button></div></div>`;
  $("#quit").onclick = quitSession;
  $("#skipSpeak")?.addEventListener("click", () => { SES.noSpeak = true; SES.queue.forEach((s, i) => { if (i >= SES.idx && s.type === "speak") s.type = "typeEnHi"; }); renderStep(); });
  $("#skipListen")?.addEventListener("click", () => { SES.queue.forEach((s, i) => { if (i >= SES.idx && s.type.startsWith("listen")) s.type = "mcqHiEn"; }); renderStep(); });
  const body = $("#lbody");
  STEPS[step.type](body, step);
  $("#checkBtn").onclick = () => { if (!ready) return; if (step.type === "intro") { next(); return; } grade(step); };
}
function grade(step) {
  tickTime();
  const res = onCheck(); // { ok: "exact"|"typo"|false, answerHTML }
  const ok = !!res.ok;
  if (step.item) recordItem(step.item, ok);
  const firstTry = !SES.retried.has(step);
  if (ok && firstTry) SES.right++;
  if (!ok) { SES.wrongCount++; if (firstTry) { SES.retried.add(step); SES.queue.push({ ...step, retry: true }); SES.retried.add(SES.queue[SES.queue.length - 1]); } }
  sfx(ok ? "ok" : "bad");
  if (step.item && hindiVoice && step.type !== "speak") speak(step.item);
  $$("#lbody button, #lbody input, #lbody textarea").forEach((b) => { if (!b.dataset.say) b.disabled = true; });
  const praise = pickOne(["Shaabaash!", "Bahut badhiya!", "Kya baat hai!", "Zabardast!", "Sahi jawaab!", "Ekdum sahi!"]);
  $("#lfoot").className = `lfoot ${ok ? "good" : "bad"}`;
  $("#lfoot").innerHTML = `<div class="lfoot-in"><div class="fb">
      <b>${ok ? (res.ok === "typo" ? "Correct – watch the spelling:" : `✓ ${praise}`) : "✗ Correct answer:"}</b>
      ${!ok || res.ok === "typo" ? `<div class="ans">${res.answerHTML}</div>` : step.item ? `<div class="ans small">${hiHTML(step.item)} — ${esc(step.item.en[0])}</div>` : ""}
    </div><button class="btn ${ok ? "primary" : "danger"}" id="nextBtn">Continue</button></div>`;
  $("#nextBtn").onclick = next; $("#nextBtn").focus();
}
function next() { tickTime(); SES.idx++; renderStep(); }

function optionsFor(it, n, field) {
  // distractors whose meaning doesn't overlap with the answer
  const enSet = new Set(it.en.map(normEn)), romSet = new Set(it.rom.map(normRom));
  const clash = (o) => o.key === it.key || o.en.some((e) => enSet.has(normEn(e))) || o.rom.some((r) => romSet.has(normRom(r)));
  const lessonPool = ALL_LESSONS.find((l) => l.id === it.lessonId).items;
  const multi = tokensRom(it).length > 1;
  const trackPool = Object.values(ALL_ITEMS).filter((o) => o.track === it.track && (tokensRom(o).length > 1) === multi);
  const out = [], seenTxt = new Set();
  for (const pool of [shuffle(lessonPool), shuffle(trackPool), shuffle(Object.values(ALL_ITEMS))]) {
    for (const o of pool) {
      if (out.length >= n - 1) break;
      const txt = field === "en" ? normEn(o.en[0]) : normRom(o.rom[0]);
      if (clash(o) || seenTxt.has(txt)) continue;
      seenTxt.add(txt); out.push(o);
    }
  }
  return shuffle([it, ...out]);
}
function choiceUI(body, opts, render) {
  body.insertAdjacentHTML("beforeend", `<div class="choices">${opts.map((o, i) => `<button class="choice" data-i="${i}"><kbd>${i + 1}</kbd>${render(o)}</button>`).join("")}</div>`);
  let sel = null;
  $$(".choice", body).forEach((b) => b.addEventListener("click", (e) => {
    if (e.target.closest("[data-say]")) return;
    $$(".choice", body).forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); sel = opts[+b.dataset.i]; sfx("tap");
    if (render.speakOnTap) speak(sel);
    setReady(true);
  }));
  return () => sel;
}
function bankUI(body, correctTokens, distractors) {
  const tiles = shuffle([...correctTokens, ...distractors]).map((t, i) => ({ t, i }));
  body.insertAdjacentHTML("beforeend", `<div class="answer-line" id="aline"></div><div class="bank" id="bank">${tiles.map((x) => `<button class="tile" data-t="${x.i}">${esc(x.t)}</button>`).join("")}</div>`);
  const chosen = [];
  const draw = () => {
    $("#aline").innerHTML = chosen.map((x) => `<button class="tile" data-c="${x.i}">${esc(x.t)}</button>`).join("");
    $$("#bank .tile").forEach((b) => b.classList.toggle("used", chosen.some((c) => c.i === +b.dataset.t)));
    $$("#aline .tile").forEach((b) => b.onclick = () => { const k = chosen.findIndex((c) => c.i === +b.dataset.c); chosen.splice(k, 1); sfx("tap"); draw(); });
    setReady(chosen.length > 0);
  };
  $$("#bank .tile").forEach((b) => b.onclick = () => { const x = tiles[+b.dataset.t]; if (chosen.includes(x)) return; chosen.push(x); sfx("tap"); draw(); });
  draw();
  return () => chosen.map((c) => c.t).join(" ");
}
function distractorTokens(it, field, n) {
  const own = new Set((field === "en" ? tokensEn(it) : tokensRom(it)).map((t) => t.toLowerCase()));
  const pool = shuffle(Object.values(ALL_ITEMS).filter((o) => o.track === it.track || Math.random() < 0.3));
  const out = [];
  for (const o of pool) {
    for (const t of field === "en" ? tokensEn(o) : tokensRom(o)) {
      const k = t.toLowerCase();
      if (!own.has(k) && !out.some((x) => x.toLowerCase() === k)) out.push(t);
      if (out.length >= n) return out;
    }
  }
  return out;
}
function typeUI(body, placeholder) {
  body.insertAdjacentHTML("beforeend", `<textarea class="input typed" id="typed" rows="2" placeholder="${esc(placeholder)}" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>`);
  const ta = $("#typed");
  ta.addEventListener("input", () => setReady(ta.value.trim().length > 0));
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#checkBtn").click(); } });
  setTimeout(() => ta.focus(), 50);
  return () => ta.value;
}
const answerFull = (it) => `${hiHTML(it)} <span class="en">— ${esc(it.en[0])}</span>`;
const prompt = (label) => `<h2 class="q">${label}</h2>`;
const character = (inner) => `<div class="say-row"><div class="buddy">🧑🏽</div><div class="speech">${inner}</div></div>`;

const STEPS = {
  intro(body, { item }) {
    body.innerHTML = `<div class="newtag">NEW PHRASE</div>
      <div class="intro-card">${speakerBtn(item.key, false, true)}
        <div class="intro-rom">${esc(item.rom[0])}</div>
        ${S.settings.script ? `<div class="intro-dev">${esc(item.hi)}</div>` : ""}
        <div class="intro-en">${esc(item.en[0])}</div>
        ${item.en.length > 1 ? `<div class="muted small">also: ${esc(item.en.slice(1).join(", "))}</div>` : ""}
        ${speakerBtn(item.key, true)}</div>`;
    speak(item); setReady(true);
  },
  mcqHiEn(body, { item }) {
    body.innerHTML = prompt("What does this mean?") + character(`${speakerBtn(item.key)} ${hiHTML(item, "lg")}`);
    const get = choiceUI(body, optionsFor(item, 4, "en"), (o) => esc(o.en[0]));
    speak(item);
    onCheck = () => ({ ok: get() === item ? "exact" : false, answerHTML: answerFull(item) });
  },
  mcqEnHi(body, { item }) {
    body.innerHTML = prompt(`How do you say <span class="hl">“${esc(item.en[0])}”</span>?`);
    const r = (o) => `${hiHTML(o)}`; r.speakOnTap = true;
    const get = choiceUI(body, optionsFor(item, 4, "rom"), r);
    onCheck = () => ({ ok: get() === item ? "exact" : false, answerHTML: answerFull(item) });
  },
  listenPick(body, { item }) {
    body.innerHTML = prompt("What do you hear?") + `<div class="listen-row">${speakerBtn(item.key, false, true)}${speakerBtn(item.key, true)}</div>`;
    const get = choiceUI(body, optionsFor(item, 4, "rom"), (o) => esc(o.rom[0]));
    setTimeout(() => speak(item), 250);
    onCheck = () => ({ ok: get() === item ? "exact" : false, answerHTML: answerFull(item) });
  },
  listenBank(body, { item }) {
    body.innerHTML = prompt("Tap what you hear") + `<div class="listen-row">${speakerBtn(item.key, false, true)}${speakerBtn(item.key, true)}</div>`;
    const get = bankUI(body, tokensRom(item), distractorTokens(item, "rom", 3));
    setTimeout(() => speak(item), 250);
    onCheck = () => ({ ok: matchAny(get(), item.rom, normRom), answerHTML: answerFull(item) });
  },
  listenType(body, { item }) {
    body.innerHTML = prompt("Type what you hear") + `<div class="listen-row">${speakerBtn(item.key, false, true)}${speakerBtn(item.key, true)}</div>`;
    const get = typeUI(body, "Type in Hindi (English letters are fine)");
    setTimeout(() => speak(item), 250);
    onCheck = () => ({ ok: checkHindi(get(), item), answerHTML: answerFull(item) });
  },
  bankEnHi(body, { item }) {
    body.innerHTML = prompt("Say this in Hindi") + character(`<span class="en-lg">${esc(item.en[0])}</span>`);
    const get = bankUI(body, tokensRom(item), distractorTokens(item, "rom", Math.min(4, tokensRom(item).length + 1)));
    onCheck = () => ({ ok: matchAny(get(), item.rom, normRom), answerHTML: answerFull(item) });
  },
  bankHiEn(body, { item }) {
    body.innerHTML = prompt("Translate into English") + character(`${speakerBtn(item.key)} ${hiHTML(item, "lg")}`);
    const get = bankUI(body, tokensEn(item), distractorTokens(item, "en", Math.min(4, tokensEn(item).length + 1)));
    speak(item);
    onCheck = () => ({ ok: matchAny(get(), item.en, normEn), answerHTML: answerFull(item) });
  },
  typeEnHi(body, { item }) {
    body.innerHTML = prompt("Write this in Hindi") + character(`<span class="en-lg">${esc(item.en[0])}</span>`);
    const get = typeUI(body, "Type in Hindi (English letters are fine)");
    onCheck = () => ({ ok: checkHindi(get(), item), answerHTML: answerFull(item) });
  },
  typeHiEn(body, { item }) {
    body.innerHTML = prompt("Write this in English") + character(`${speakerBtn(item.key)} ${hiHTML(item, "lg")}`);
    const get = typeUI(body, "Type in English");
    speak(item);
    onCheck = () => ({ ok: checkEnglish(get(), item), answerHTML: answerFull(item) });
  },
  speak(body, { item }) {
    body.innerHTML = prompt("Say it out loud") + character(`${speakerBtn(item.key)} ${hiHTML(item, "lg")}<div class="en">${esc(item.en[0])}</div>`) +
      `<button class="mic" id="mic">🎙️<span>Tap and speak</span></button><div class="heard" id="heard"></div>`;
    let result = null, rec = null;
    $("#mic").onclick = () => {
      if (rec) { rec.stop(); return; }
      window.speechSynthesis?.cancel();
      rec = new SpeechRec(); rec.lang = "hi-IN"; rec.maxAlternatives = 5; rec.interimResults = false;
      $("#mic").classList.add("live"); $("#mic span").textContent = "Listening…";
      rec.onresult = (e) => {
        const alts = [...e.results[0]].map((r) => r.transcript);
        const best = Math.max(...alts.map((a) => hasDev(a) ? sim(normDev(a), normDev(item.hi)) : Math.max(...item.rom.map((r) => sim(normRom(a), normRom(r))))));
        result = { ok: best >= 0.6 ? "exact" : false, heard: alts[0], best };
        $("#heard").innerHTML = `Heard: “${esc(alts[0])}” · ${Math.round(best * 100)}% match`;
        setReady(true); $("#checkBtn").click();
      };
      rec.onerror = (e) => { $("#heard").textContent = e.error === "not-allowed" ? "Microphone blocked – allow it in the browser, or tap “Can't speak now”." : e.error === "network" ? "Speech check needs internet." : "Didn't catch that – try again."; };
      rec.onend = () => { rec = null; $("#mic")?.classList.remove("live"); const s = $("#mic span"); if (s) s.textContent = "Tap and speak"; };
      try { rec.start(); } catch { rec = null; }
    };
    onCheck = () => ({ ok: result?.ok || false, answerHTML: answerFull(item) + (result ? `<div class="small">You said: “${esc(result.heard)}”</div>` : "") });
  },
  match(body, step) {
    const its = step.items.filter((it, i, a) => a.findIndex((o) => normEn(o.en[0]) === normEn(it.en[0]) || normRom(o.rom[0]) === normRom(it.rom[0])) === i);
    const left = shuffle(its), right = shuffle(its);
    body.innerHTML = prompt("Tap the matching pairs") + `<div class="match">
      <div class="col">${left.map((it) => `<button class="mt" data-side="L" data-k="${it.key}">${esc(it.rom[0])}${S.settings.script ? `<small>${esc(it.hi)}</small>` : ""}</button>`).join("")}</div>
      <div class="col">${right.map((it) => `<button class="mt" data-side="R" data-k="${it.key}">${esc(it.en[0])}</button>`).join("")}</div></div>`;
    let sel = null, matched = 0, mistakes = 0;
    $$(".mt", body).forEach((b) => b.onclick = () => {
      if (b.classList.contains("done")) return;
      if (b.dataset.side === "L") speak(ALL_ITEMS[b.dataset.k]);
      if (!sel || sel.dataset.side === b.dataset.side) { $$(".mt.sel", body).forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); sel = b; sfx("tap"); return; }
      if (sel.dataset.k === b.dataset.k) {
        [sel, b].forEach((x) => { x.classList.remove("sel"); x.classList.add("done"); }); matched++; sfx("ok");
        if (matched === its.length) { setTimeout(() => { tickTime(); if (!mistakes) SES.right++; else SES.wrongCount++; next(); }, 450); }
      } else {
        mistakes++; sfx("bad"); [sel, b].forEach((x) => { x.classList.add("wrong"); setTimeout(() => x.classList.remove("wrong", "sel"), 500); });
      }
      sel = null;
    });
    $("#checkBtn").style.visibility = "hidden";
  },
};

function finishSession() {
  tickTime();
  const graded = SES.queue.filter((s) => s.type !== "intro" && !s.retry).length;
  const acc = graded ? Math.round((SES.right / graded) * 100) : 100;
  const perfect = SES.wrongCount === 0;
  let xp = SES.kind === "checkpoint" ? 20 : SES.kind === "practice" ? 10 : SES.replay ? 5 : 10;
  if (perfect) xp += 5;
  const prevStreak = streak(), prevGoal = day().secs - SES.secs >= goalSecs();
  S.xp += xp; const d = day(); d.xp += xp; d.sessions++;
  if (SES.kind === "lesson") {
    const L = (S.lessons[SES.lesson.id] ||= { level: 0, done: 0, best: 0 });
    L.level = Math.max(L.level, SES.level); L.done++; L.best = Math.max(L.best, acc);
  }
  if (SES.kind === "checkpoint") S.checkpoints[SES.unit.id] = true;
  if (perfect && SES.kind !== "practice") S.achievements.perfectFlag = true;
  const st = streak(); S.bestStreak = Math.max(S.bestStreak, st);
  checkAchievements(); save();
  const goalNow = d.secs >= goalSecs();
  sfx("done");
  const mm = Math.floor(SES.secs / 60), ss = Math.round(SES.secs % 60);
  $("#lesson").innerHTML = `<div class="done-screen">
    <div class="confetti">${Array.from("🎉✨🏏🎬💼⭐").map((c, i) => `<span style="--i:${i}">${c}</span>`).join("")}</div>
    <h1>${perfect ? "Perfect lesson!" : "Lesson complete!"}</h1>
    <p class="muted">${esc(SES.title)}${SES.kind === "lesson" ? ` · Level ${SES.level}` : ""}</p>
    <div class="results">
      <div class="res xp"><small>TOTAL XP</small><b>⚡ ${xp}</b></div>
      <div class="res acc"><small>ACCURACY</small><b>🎯 ${acc}%</b></div>
      <div class="res time"><small>TIME</small><b>⏱ ${mm}:${pad(ss)}</b></div>
    </div>
    ${st > prevStreak ? `<div class="streak-up">🔥 ${st} day streak!</div>` : ""}
    ${goalNow && !prevGoal ? `<div class="streak-up goal">🎯 Daily goal of ${S.settings.goalMin} minutes reached!</div>` : !goalNow ? `<p class="muted">${Math.ceil((goalSecs() - d.secs) / 60)} more minute(s) to hit today's goal</p>` : ""}
    <button class="btn primary wide" id="fin">Continue</button></div>`;
  $("#fin").onclick = closeLesson; $("#fin").focus();
}

// ---------- keyboard ----------
document.addEventListener("keydown", (e) => {
  if (!SES || e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT") return;
  if (e.key === "Enter") { const b = $("#nextBtn") || $("#fin") || $("#checkBtn"); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
  else if (/^[1-9]$/.test(e.key)) { const c = $$(".choice:not([disabled])")[+e.key - 1]; c?.click(); }
  else if (e.key === "Escape") quitSession();
});

// ---------- boot ----------
$$("#nav button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
document.addEventListener("visibilitychange", () => { if (document.hidden && SES) tickTime(); else if (SES) SES.tick = Date.now(); });
S.bestStreak = Math.max(S.bestStreak, streak()); save();
render();
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
window.HL = { get state() { return S; }, get ses() { return SES; } }; // for debugging
})();
