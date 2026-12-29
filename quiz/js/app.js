"use strict";

/* Этап 3: полный флоу. hash -> fetch -> validate -> intro -> вопросы -> результат.
   Чистые функции (validateQuiz/shuffle/maxScore/pickResult) — без DOM, тестируются в node. */

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/* ---------- чистые функции ---------- */

function isNonEmptyStr(v) {
  return typeof v === "string" && v.trim().length > 0;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function maxScore(questions) {
  return questions.reduce((s, q) => s + (Number.isFinite(q.points) && q.points >= 0 ? q.points : 1), 0);
}

function pickResult(results, score) {
  const sorted = results.slice().sort((a, b) => a.min - b.min);
  let cur = sorted[0];
  for (const r of sorted) {
    if (score >= r.min) cur = r;
    else break;
  }
  return cur;
}

// Бросает Error с причиной; в UI показываем только добрый текст (ФТ-1.5).
function validateQuiz(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("root must be object");
  }
  const title = isNonEmptyStr(data.title) ? data.title.trim() : "Твой новогодний квиз";
  const greeting = typeof data.greeting === "string" ? data.greeting.trim() : "";

  if (!Array.isArray(data.questions) || data.questions.length === 0) {
    throw new Error("questions must be non-empty array");
  }
  const questions = data.questions.map((q, qi) => {
    if (!q || typeof q !== "object") throw new Error(`questions[${qi}] must be object`);
    if (!isNonEmptyStr(q.text)) throw new Error(`questions[${qi}].text required`);
    const points = q.points === undefined ? 1 : q.points;
    if (typeof points !== "number" || !Number.isFinite(points) || points < 0) {
      throw new Error(`questions[${qi}].points must be number >= 0`);
    }
    if (!Array.isArray(q.options) || q.options.length < 2) {
      throw new Error(`questions[${qi}].options must have >= 2 items`);
    }
    const options = q.options.map((o, oi) => {
      if (!o || typeof o !== "object") throw new Error(`questions[${qi}].options[${oi}] must be object`);
      if (!isNonEmptyStr(o.text)) throw new Error(`questions[${qi}].options[${oi}].text required`);
      return { text: o.text.trim(), correct: o.correct === true };
    });
    if (!options.some((o) => o.correct)) {
      throw new Error(`questions[${qi}] needs at least one correct option`);
    }
    const image = typeof q.image === "string" ? q.image.trim() : "";
    return { text: q.text.trim(), image, points, options };
  });

  if (!Array.isArray(data.results) || data.results.length === 0) {
    throw new Error("results must be non-empty array");
  }
  const results = data.results.map((r, ri) => {
    if (!r || typeof r !== "object") throw new Error(`results[${ri}] must be object`);
    if (typeof r.min !== "number" || !Number.isFinite(r.min) || r.min < 0) {
      throw new Error(`results[${ri}].min must be number >= 0`);
    }
    if (!isNonEmptyStr(r.title)) throw new Error(`results[${ri}].title required`);
    if (!isNonEmptyStr(r.text)) throw new Error(`results[${ri}].text required`);
    const image = typeof r.image === "string" ? r.image.trim() : "";
    return { min: r.min, title: r.title.trim(), text: r.text.trim(), image };
  });
  if (!results.some((r) => r.min === 0)) {
    throw new Error("results must contain min: 0");
  }

  return { title, greeting, questions, results };
}

/* ---------- DOM / состояние ---------- */

const app = typeof document !== "undefined" ? document.getElementById("app") : null;

let runToken = 0;
let quiz = null;
let order = [];
let idx = 0;
let score = 0;

function getId() {
  return window.location.hash.slice(1).trim();
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function renderEmpty() {
  document.title = "Новогодний квиз 🎄";
  app.innerHTML = `
    <div class="card">
      <span class="emoji">🦌</span>
      <h1>Хо-хо-хо!</h1>
      <p>Кажется, олени Деда Мороза потеряли хвостик твоей ссылки.</p>
      <p>Сюда можно попасть только по своему личному праздничному приглашению — проверь сообщение от отправителя!</p>
    </div>`;
}

function renderLoading() {
  app.innerHTML = `
    <div class="card">
      <span class="emoji">🦌</span>
      <h1>Запрягаем оленей…</h1>
      <p>Достаём твой новогодний квиз из сугроба.</p>
    </div>`;
}

function renderError() {
  document.title = "Квиз затерялся 🎄";
  app.innerHTML = `
    <div class="card">
      <span class="emoji">❄️</span>
      <h1>Ой! Квиз затерялся в сугробах</h1>
      <p>Проверь, правильно ли скопирована ссылка, и попроси отправителя прислать её ещё раз.</p>
    </div>`;
  console.error("[quiz] load failed:", window.location.hash);
}

function renderIntro() {
  document.title = `${quiz.title} 🎄`;
  const n = quiz.questions.length;
  const word = n === 1 ? "вопрос" : (n >= 2 && n <= 4 ? "вопроса" : "вопросов");
  app.innerHTML = `
    <div class="card enter">
      <span class="emoji">🎁</span>
      <h1>${esc(quiz.title)}</h1>
      ${quiz.greeting ? `<p>${esc(quiz.greeting)}</p>` : ""}
      <p class="detail">тебя ждут ${n} ${word} · за каждый правильный ответ — баллы ✨</p>
      <button class="btn" id="start-btn" type="button">Начать ✨</button>
    </div>`;
  document.getElementById("start-btn").addEventListener("click", () => {
    idx = 0;
    score = 0;
    order = quiz.questions.map((q) => ({ ...q, options: shuffle(q.options) }));
    renderQuestion();
  });
}

function renderQuestion() {
  const q = order[idx];
  const n = order.length;
  const pct = Math.round((idx / n) * 100);
  document.title = `Вопрос ${idx + 1} из ${n} 🎄`;
  app.innerHTML = `
    <div class="card enter" id="qcard">
      <div class="progress">
        <span class="label">Вопрос ${idx + 1} из ${n}</span>
        <div class="track"><div class="fill" style="width:${pct}%"></div></div>
      </div>
      <h1>${esc(q.text)}</h1>
      ${q.image ? `<img class="qimg" src="${esc(q.image)}" alt="" loading="lazy" onerror="this.remove()" />` : ""}
      <div class="answers" role="group" aria-label="Варианты ответа">
        ${q.options.map((o, i) => `<button class="answer" type="button" data-i="${i}">${esc(o.text)}</button>`).join("")}
      </div>
    </div>`;

  const buttons = Array.from(app.querySelectorAll(".answer"));
  let locked = false;
  buttons.forEach((btn, bi) => {
    const opt = q.options[bi];
    btn.addEventListener("click", () => {
      if (locked) return;
      locked = true;
      const chosen = opt;
      buttons.forEach((b, bj) => {
        b.disabled = true;
        if (q.options[bj].correct) b.classList.add("correct");
      });
      if (chosen.correct) {
        score += q.points;
      } else {
        btn.classList.add("wrong");
      }
      // Подсветка ~450мс, затем выезд карточки и следующий вопрос.
      setTimeout(() => {
        const card = document.getElementById("qcard");
        if (card) card.classList.add("exit");
        setTimeout(() => {
          idx += 1;
          if (idx < order.length) renderQuestion();
          else renderResult();
        }, 250);
      }, 450);
    });
  });
}

function renderResult() {
  const max = maxScore(quiz.questions);
  const r = pickResult(quiz.results, score);
  document.title = `Твой результат 🎄`;
  app.innerHTML = `
    <div class="card enter">
      <span class="emoji">🎅</span>
      <h1>${esc(r.title)}</h1>
      <p class="score">Вы набрали ${score} из ${max} баллов</p>
      <p>${esc(r.text)}</p>
      ${r.image ? `<img class="qimg" src="${esc(r.image)}" alt="" loading="lazy" onerror="this.remove()" />` : ""}
      <button class="btn" id="retry-btn" type="button">Пройти ещё раз 🔄</button>
    </div>`;
  document.getElementById("retry-btn").addEventListener("click", () => {
    idx = 0;
    score = 0;
    order = quiz.questions.map((q) => ({ ...q, options: shuffle(q.options) }));
    renderIntro();
  });
}

async function boot() {
  const my = ++runToken;
  const id = getId();
  quiz = null;
  if (!id) {
    renderEmpty();
    return;
  }
  if (!ID_RE.test(id)) {
    renderError();
    return;
  }

  document.title = "Загружаем квиз… 🎄";
  renderLoading();

  let res;
  try {
    res = await fetch(`./bundle/${encodeURIComponent(id)}.json`, { cache: "no-store" });
  } catch (e) {
    if (my !== runToken) return;
    console.error("[quiz] fetch error:", e);
    renderError();
    return;
  }
  if (my !== runToken) return;
  if (!res.ok) {
    renderError();
    return;
  }

  let data;
  try {
    data = await res.json();
  } catch (e) {
    console.error("[quiz] bad json:", e);
    renderError();
    return;
  }
  if (my !== runToken) return;

  try {
    quiz = validateQuiz(data);
  } catch (e) {
    console.error("[quiz] invalid schema:", e.message);
    renderError();
    return;
  }
  renderIntro();
}

if (typeof window !== "undefined") {
  window.addEventListener("hashchange", boot);

  /* Лёгкий снег на canvas — только декор, уважает reduced-motion. */
  (function snow() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cv = document.getElementById("snow");
    const ctx = cv.getContext("2d");
    let flakes = [];

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.floor(window.innerWidth * dpr);
      cv.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function reset() {
      flakes = Array.from({ length: 90 }, () => ({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: 1 + Math.random() * 2.2,
        s: 0.4 + Math.random() * 1.2,
        o: 0.3 + Math.random() * 0.5,
      }));
    }

    function tick() {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.fillStyle = "#fff";
      for (const f of flakes) {
        f.y += f.s;
        f.x += Math.sin(f.y / 40) * 0.3;
        if (f.y > window.innerHeight + 4) { f.y = -4; f.x = Math.random() * window.innerWidth; }
        ctx.globalAlpha = f.o;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(tick);
    }

    window.addEventListener("resize", resize);
    resize();
    reset();
    requestAnimationFrame(tick);
  })();

  boot();
}

// Экспорт для node-тестов этапа 3 (в браузере window.module обычно нет).
if (typeof module !== "undefined" && module.exports) {
  module.exports = { validateQuiz, shuffle, maxScore, pickResult, isNonEmptyStr };
}
