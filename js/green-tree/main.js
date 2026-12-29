"use strict";

/* ===== отладочные строки, можно удалить если не требуются ===== */
window.addEventListener("error", (ev) => {
  const hint = document.getElementById("hint");
  if (hint) hint.textContent = `JS-ошибка: ${ev.message} (строка ${ev.lineno})`;
});

/* ===== загрузка ёлки: SVG лежит в img/green-tree/tree.svg, вставляем в #tree-host, потом запускаем сцену ===== */
fetch("img/green-tree/tree.svg")
  .then((r) => {
    if (!r.ok) throw new Error(`tree.svg: HTTP ${r.status}`);
    return r.text();
  })
  .then((svgText) => {
    document.getElementById("tree-host").innerHTML = svgText;
    init();
  })
  .catch((e) => {
    /* отладочные строки, можно удалить если не требуются */
    const hint = document.getElementById("hint");
    if (hint) {
      hint.textContent = `Ошибка загрузки ёлки (${e.message}). Откройте страницу через GitHub Pages или локальный сервер, а не двойным кликом по файлу.`;
    }
  });

function init() {
/* ===== ИМЯ: поменяй здесь — подставится в заголовок и финал ===== */
const NAME = "Алла";
document.getElementById("title-name").textContent = NAME;
document.getElementById("final-name").textContent = NAME;
document.title = `${NAME}, С Новым годом! 🎄`;

/* ===== звук (файлы лежат в sound/, по умолчанию выключен) ===== */
let soundOn = false;
const soundBtn = document.getElementById("sound-btn");
function playSound(file) {
  if (!soundOn) return;
  try {
    const a = new Audio(`sound/${file}.mp3`);
    a.volume = 0.6;
    a.play().catch(() => {});
  } catch (e) { /* файла нет — молчим */ }
}
soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  soundBtn.textContent = soundOn ? "🔊" : "🔇";
  soundBtn.setAttribute("aria-label", soundOn ? "Выключить звук" : "Включить звук");
  if (soundOn) playSound("pop");
});

/* ===== состояние ===== */
const clicks = {};
const unlocked = new Set(); // star | candles | snow | sky
const bunniesOut = new Set();
let bunnySecretDone = false;
let grandDone = false;
let saluteRunning = false;

const progressEl = document.getElementById("progress");
const hintEl = document.getElementById("hint");
const finaleEl = document.getElementById("finale");
const fwBtn = document.getElementById("fw-btn");
const bunniesG = document.getElementById("bunnies");
const morozEl = document.getElementById("moroz");

const SECRET_TEXT = {
  star: "⭐ Дед Мороз спешит поздравить!",
  candles: "🕯 На ветках зажглись свечи — стало светлее!",
  snow: "❄ Пошёл снег! Он закончится через 5 секунд — жми шарик ещё!",
  sky: "🌙 Луна и звёзды засияли!"
};

function secretsCount() {
  return unlocked.size + (bunnySecretDone ? 1 : 0);
}

function renderProgress() {
  progressEl.textContent = `секретов ${secretsCount()}/5 · зайцев ${bunniesOut.size}/3`;
}

function say(text) {
  hintEl.textContent = text;
}

function wobble(el) {
  el.classList.remove("wobble");
  void el.getBoundingClientRect();
  el.classList.add("wobble");
}

function activate(el) {
  wobble(el);
  playSound("pop");
}

/* ===== Дед Мороз: появляется перед ёлкой, машет пока играет поздравление,
   уходит вправо поверх ёлки, выходит за её край, переходит в слой за ёлкой
   и возвращается чуть левее, чтобы встать справа на виду ===== */
let morozShown = false;
let morozWalkStarted = false;
let morozVoice = null;

function playMorozVoice(onEnd) {
  try {
    if (!morozVoice) morozVoice = new Audio("sound/moroz.mp3");
    // одна и та же запись: пока играет — второй раз не запускаем
    if (!morozVoice.paused) return;
    morozVoice.currentTime = 0;
    morozVoice.volume = 0.9;
    morozVoice.onended = onEnd || null;
    const started = morozVoice.play();
    if (started && started.catch) {
      started.catch(() => {
        // файла нет или звук недоступен — не ждём окончания записи
        morozVoice.onended = null;
        if (onEnd) setTimeout(onEnd, 2500);
      });
    }
  } catch (e) {
    if (onEnd) setTimeout(onEnd, 2500);
  }
}

function startMorozWalk() {
  if (morozWalkStarted) return;
  morozWalkStarted = true;
  // 3-4. идёт вправо поверх ёлки до крайней правой позиции
  morozEl.classList.add("walking", "leaving");
  setTimeout(() => {
    // 5. на крайней правой позиции переводим слой под ёлку
    const treeEl = document.getElementById("tree");
    if (treeEl && treeEl.parentNode) {
      treeEl.parentNode.insertBefore(morozEl, treeEl);
    }
    // .leaving не снимаем: фиксируем крайнюю правую позицию как старт возврата
    void morozEl.getBoundingClientRect();
    // 6. шагами возвращается чуть левее уже за ёлкой
    morozEl.classList.add("arrived");
    setTimeout(() => {
      morozEl.classList.remove("walking", "leaving");
      morozEl.classList.add("settled");
    }, 1700);
  }, 1900);
}

function showMoroz() {
  if (!morozShown) {
    morozShown = true;
    morozEl.classList.add("show");
    // 1-2. появляется перед ёлкой; машет, пока звучит поздравление
    playMorozVoice(startMorozWalk);
  } else {
    playMorozVoice();
  }
}

/* ===== секреты-игрушки ===== */
function touchSecret(el) {
  const id = el.dataset.secret;
  const need = Number(el.dataset.need);
  if (unlocked.has(id)) {
    activate(el);
    if (id === "star") { showMoroz(); say(SECRET_TEXT.star); return; }
    if (id === "snow") { startSnowfall(); say(SECRET_TEXT.snow); return; }
    say(SECRET_TEXT[id] + " (уже горит ✨)");
    return;
  }
  clicks[id] = (clicks[id] || 0) + 1;
  el.classList.add("touched", "secretering");
  activate(el);
  const left = need - clicks[id];
  const prog = el.querySelector(".prog");
  if (prog) prog.textContent = left > 0 ? `${clicks[id]}/${need}` : "✓";
  if (left > 0) {
    say(left === 1 ? "Ещё один клик… что-то вот-вот случится 👀" : `Тёплое свечение… осталось ${left} 👀`);
    return;
  }
  unlocked.add(id);
  el.classList.add("done");
  el.classList.remove("secretering");
  playSound("secret");
  if (id === "star") {
    // звезда приводит ТОЛЬКО Деда Мороза, салюта от звезды нет
    showMoroz();
    say(SECRET_TEXT[id]);
    renderProgress();
    checkFinale();
    return;
  }
  if (id === "candles") document.body.classList.add("candles-on");
  if (id === "snow") startSnowfall();
  if (id === "sky") document.body.classList.add("sky-on");
  say(SECRET_TEXT[id]);
  renderProgress();
  checkFinale();
}

/* ===== зайцы: выпрыгивают из-за шарика на место рядом с пеньком ===== */
function touchBunnyBall(el) {
  const id = el.dataset.bunny;
  activate(el);
  const bun = document.getElementById("bun-" + id);
  if (!bunniesOut.has(id)) {
    hopBunny(el, bun, id);
  } else {
    bun.classList.remove("wave");
    void bun.getBoundingClientRect();
    bun.classList.add("wave");
    say("🐰 Зайчик машет лапкой! Нажми на него, чтобы он спрятался.");
  }
}

function hopBunny(ballEl, bunEl, id) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ballR = ballEl.getBoundingClientRect();
  const bunR = bunEl.getBoundingClientRect();
  const finish = () => {
    bunniesOut.add(id);
    bunEl.classList.add("out");
    const num = bunEl.querySelector(".bun-num");
    if (num) num.textContent = `${bunniesOut.size}/3`;
    playSound("bunny");
    say(bunniesOut.size === 3
      ? "🐰 Все три зайчика под ёлкой! Это пятый секрет!"
      : `🐰 Зайчик выпрыгнул из-за шарика! Рядом с пеньком уже ${bunniesOut.size} из 3.`);
    if (bunniesOut.size === 3 && !bunnySecretDone) {
      bunnySecretDone = true;
      bunniesG.classList.add("done");
      playSound("secret");
      say("🐰🐰🐰 Все зайцы в сборе — секрет разгадан!");
    }
    renderProgress();
    checkFinale();
  };
  if (reduce || !ballR.width || !bunR.width) { finish(); return; }
  const hop = document.createElement("div");
  hop.className = "hopper";
  hop.textContent = "🐰";
  const sx = ballR.left + ballR.width / 2;
  const sy = ballR.top + ballR.height / 2;
  const ex = bunR.left + bunR.width / 2;
  const ey = bunR.top + bunR.height / 2;
  hop.style.left = sx + "px";
  hop.style.top = sy + "px";
  document.body.appendChild(hop);
  const dx = ex - sx;
  const dy = ey - sy;
  const anim = hop.animate([
    { transform: "translate(-50%,-50%) scale(0.5)", opacity: 1 },
    { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 - 110}px)) scale(1.15)`, opacity: 1, offset: 0.55 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`, opacity: 1 }
  ], { duration: 650, easing: "cubic-bezier(0.34,1.3,0.64,1)" });
  anim.onfinish = () => { hop.remove(); finish(); };
}

function touchBunny(el) {
  const id = el.dataset.bunny;
  if (!bunniesOut.has(id)) return;
  bunniesOut.delete(id);
  el.classList.remove("out");
  const num = el.querySelector(".bun-num");
  if (num) num.textContent = "";
  playSound("pop");
  say("Зайчик спрятался обратно в шарик 🐇");
  renderProgress();
}

function onPress(el, fn) {
  el.addEventListener("click", (e) => { e.stopPropagation(); fn(el); });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(el); }
  });
}
document.querySelectorAll(".toy.secret").forEach((el) => onPress(el, touchSecret));
document.querySelectorAll(".toy.bunny-ball").forEach((el) => onPress(el, touchBunnyBall));
document.querySelectorAll(".toy:not(.secret):not(.bunny-ball)").forEach((el) => onPress(el, (t) => {
  activate(t);
  say("Шарик звенит 🔔 Попробуй другие — секреты ближе, чем кажется!");
}));
document.querySelectorAll(".bunny").forEach((el) => onPress(el, touchBunny));

/* ===== снег (только 5 секунд после снежного секрета) + салют из 🍭 ===== */
const canvas = document.getElementById("fx");
const ctx = canvas.getContext("2d");
let snow = [];
let candies = [];
let snowActive = false;
let snowTimer = null;

function resizeFx() {
  const r = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(r.width * dpr));
  canvas.height = Math.max(1, Math.floor(r.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeFx);

function startSnowfall() {
  const r = canvas.parentElement.getBoundingClientRect();
  snow = Array.from({ length: 220 }, () => ({
    x: Math.random() * r.width,
    y: Math.random() * r.height,
    r: 1 + Math.random() * 2.4,
    s: 0.6 + Math.random() * 1.6,
    o: 0.4 + Math.random() * 0.5
  }));
  snowActive = true;
  if (snowTimer) clearTimeout(snowTimer);
  snowTimer = setTimeout(() => { snowActive = false; }, 5000);
}

/* все конфетки одинаковые 🍭, летят из центра открытки */
function launchCandyBurst() {
  const r = canvas.parentElement.getBoundingClientRect();
  const cx = r.width / 2 + (Math.random() - 0.5) * 40;
  const cy = r.height * 0.4 + (Math.random() - 0.5) * 40;
  for (let p = 0; p < 16; p++) {
    const a = (Math.PI * 2 * p) / 16 + Math.random() * 0.35;
    const v = 1.4 + Math.random() * 2.6;
    candies.push({
      x: cx, y: cy,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 1, decay: 0.008 + Math.random() * 0.009,
      emoji: "🍭",
      size: 20 + Math.random() * 12,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.15
    });
  }
}

/* большой салют 10 секунд — только когда найдены ВСЕ секреты */
function startGrandSalute() {
  if (saluteRunning) { say("Салют уже идёт! 🎆"); return; }
  saluteRunning = true;
  playSound("firework");
  say("🎆 Конфетный салют! Все секреты найдены!");
  const burst = setInterval(launchCandyBurst, 450);
  launchCandyBurst();
  setTimeout(() => { clearInterval(burst); saluteRunning = false; }, 10000);
}

function tickFx() {
  const r = canvas.parentElement.getBoundingClientRect();
  ctx.clearRect(0, 0, r.width, r.height);
  if (snowActive) {
    ctx.fillStyle = "#fff";
    for (const f of snow) {
      f.y += f.s;
      f.x += Math.sin(f.y / 30) * 0.4;
      if (f.y > r.height + 5) { f.y = -5; f.x = Math.random() * r.width; }
      ctx.globalAlpha = f.o;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  candies = candies.filter((p) => p.life > 0);
  for (const p of candies) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.035; p.rot += p.vr; p.life -= p.decay;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.font = `${p.size}px serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.emoji, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  requestAnimationFrame(tickFx);
}

fwBtn.addEventListener("click", () => startGrandSalute());

/* ===== финал: все 5 секретов -> плашка сразу, салют через 4 секунды ===== */
function checkFinale() {
  if (secretsCount() === 5 && !grandDone) {
    grandDone = true;
    finaleEl.classList.add("show");
    fwBtn.classList.add("show");
    say(`✨ ${NAME}, все чудеса найдены! С Новым годом! ✨`);
    setTimeout(startGrandSalute, 4000);
  }
}

renderProgress();
resizeFx();
requestAnimationFrame(tickFx);
}
