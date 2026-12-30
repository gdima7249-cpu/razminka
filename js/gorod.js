/* «Угадай город»: два бесконечных режима и «Город дня»
 *  - map:   по карте — расстояние и направление до загаданного города, 6 попыток
 *  - day:   «Город дня» — как по карте, но город один на всех и меняется в 00:00 по Москве
 *  - hints: по подсказкам — подсказки открываются по одной, чем меньше подсказок, тем больше очков
 * Все подсказки берутся из данных js/cities.js (набор hflabs/city), ничего не придумывается. */
(function () {
  "use strict";
  var RZ = window.RZ, C = window.CITIES, TOP = window.RZTop;
  var MAX_MAP = 6;
  var dailyOpened = false;
  var $ = function (id) { return document.getElementById(id); };
  var norm = function (s) { return s.toLowerCase().replace(/ё/g, "е").replace(/[\s\-]+/g, " ").trim(); };

  var counts = {};
  C.forEach(function (c) { counts[c[0]] = (counts[c[0]] || 0) + 1; });
  function label(i) { var c = C[i]; return counts[c[0]] > 1 ? c[0] + " (" + c[1] + ")" : c[0]; }
  var POOL = [];
  C.forEach(function (c, i) { if (c[5]) POOL.push(i); });
  // «Город дня»: порядок городов перемешан один раз фиксированным зерном, дальше — по номеру дня
  var DAY_ORDER = RZ.shuffle(POOL.slice(), RZ.rng("gorod-day-v1"));
  function dayTarget(key) { return DAY_ORDER[(RZ.issueNumber(key) - 1 + DAY_ORDER.length * 10) % DAY_ORDER.length]; }
  function isMapLike(m) { return m === "map" || m === "day"; }
  var MOSCOW = C.findIndex(function (c) { return c[0] === "Москва"; });

  /* ---------- География ---------- */
  var R = 6371, rad = Math.PI / 180;
  function dist(a, b) {
    var la1 = C[a][3] * rad, la2 = C[b][3] * rad, dl = (C[b][4] - C[a][4]) * rad, dp = la2 - la1;
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return Math.round(2 * R * Math.asin(Math.sqrt(h)));
  }
  function bearing(a, b) {
    var la1 = C[a][3] * rad, la2 = C[b][3] * rad, dl = (C[b][4] - C[a][4]) * rad;
    var y = Math.sin(dl) * Math.cos(la2), x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dl);
    return (Math.atan2(y, x) / rad + 360) % 360;
  }
  var ARROWS = ["⬆️", "↗️", "➡️", "↘️", "⬇️", "↙️", "⬅️", "↖️"];
  var DIRS = ["север", "северо-восток", "восток", "юго-восток", "юг", "юго-запад", "запад", "северо-запад"];
  var DIRS_FROM = ["к северу", "к северо-востоку", "к востоку", "к юго-востоку", "к югу", "к юго-западу", "к западу", "к северо-западу"];
  function sector(b) { return Math.round(b / 45) % 8; }
  function square(d) { return d === 0 ? "🟩" : d < 300 ? "🟨" : d < 1000 ? "🟧" : "🟥"; }
  function km(d) { return d.toLocaleString("ru-RU") + " км"; }

  /* ---------- Подсказки для режима «по подсказкам» ---------- */
  function popText(p) {
    if (p >= 1000000) return "город-миллионник (больше 1 млн жителей)";
    if (p >= 500000) return "от 500 тыс. до 1 млн жителей";
    if (p >= 250000) return "от 250 до 500 тыс. жителей";
    if (p >= 100000) return "от 100 до 250 тыс. жителей";
    return "меньше 100 тыс. жителей";
  }
  function tzText(tz) {
    var n = parseInt(String(tz).replace("UTC", ""), 10);
    if (isNaN(n)) return null;
    var d = n - 3;
    return tz + (d === 0 ? " — как в Москве" : " (Москва " + (d > 0 ? "+" : "−") + Math.abs(d) + " ч)");
  }
  function hintsFor(t) {
    var c = C[t], h = [];
    h.push(["Федеральный округ", c[2]]);
    var tz = tzText(c[7]); if (tz) h.push(["Часовой пояс", tz]);
    if (c[8]) h.push(["Население", popText(c[8])]);
    if (c[6]) h.push(["Год основания", c[6] + " г."]);
    if (t === MOSCOW) h.push(["Расстояние от Москвы", "это и есть Москва 🙂"]);
    else { var d = dist(MOSCOW, t); h.push(["Расстояние от Москвы", d < 60 ? "меньше 60 км" : "≈ " + km(Math.round(d / 50) * 50) + " " + DIRS_FROM[sector(bearing(MOSCOW, t))]]); }
    h.push(["Регион", c[1] + (c[9] ? " — это его столица" : "")]);
    h.push(["Название", "начинается на «" + c[0].charAt(0) + "», " + c[0].replace(/[\s\-]/g, "").length + " " + RZ.plural(c[0].replace(/[\s\-]/g, "").length, "буква", "буквы", "букв")]);
    return h;
  }

  /* ---------- Карта из точек всех городов ---------- */
  function proj(lat, lon) { return [(lon - 100) * Math.cos(lat * rad) * 10, -lat * 10]; }
  var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  var dots = C.map(function (c) {
    var p = proj(c[3], c[4]);
    minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
    return p;
  });
  var PAD = 12;
  function drawMap() {
    var svg = $("map");
    svg.setAttribute("viewBox", (minX - PAD) + " " + (minY - PAD) + " " + (maxX - minX + PAD * 2) + " " + (maxY - minY + PAD * 2));
    var h = '<g class="dots">';
    dots.forEach(function (p) { h += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3"/>'; });
    svg.innerHTML = h + '</g><g id="marks"></g>';
  }
  function mark(i, cls, txt, r) {
    var p = dots[i];
    return '<circle class="mark ' + cls + '" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (r || 9) + '"/>' +
      '<text class="mark-n" x="' + p[0].toFixed(1) + '" y="' + (p[1] + 4).toFixed(1) + '">' + txt + '</text>';
  }
  function drawMarks() {
    var h = "";
    if (isMapLike(S.mode)) {
      S.guesses.forEach(function (g, n) {
        var d = dist(g, S.target);
        h += mark(g, d === 0 ? "ok" : d < 300 ? "near" : d < 1000 ? "mid" : "far", n + 1);
      });
    } else {
      S.guesses.forEach(function (g) { if (g !== S.target) h += mark(g, "far", "✗", 7); });
    }
    if (S.done && !S.won) h += mark(S.target, "ok", "★", 10);
    if (S.done && S.won && S.mode === "hints") h += mark(S.target, "ok", "★", 10);
    $("marks").innerHTML = h;
  }

  /* ---------- Состояние ---------- */
  var S;
  function newRound(mode) {
    var prev = RZ.Store.get("gorod_recent", []);
    var t, tries = 0;
    do { t = POOL[Math.floor(Math.random() * POOL.length)]; tries++; } while (prev.indexOf(t) >= 0 && tries < 50);
    prev.push(t); RZ.Store.set("gorod_recent", prev.slice(-40)); // не повторяем последние 40 городов
    S = { mode: mode, target: t, guesses: [], shown: 1, done: false, won: false, points: 0 };
    save();
  }
  function newDay() {
    var key = RZ.moscowKey();
    S = { mode: "day", key: key, target: dayTarget(key), guesses: [], shown: 1, done: false, won: false, points: 0 };
    save();
  }
  function save() { RZ.Store.set("gorod_" + S.mode, S); }
  function untilMidnight() {
    // сколько осталось до 00:00 по Москве
    var now = new Date(), msk = new Date(now.getTime() + (now.getTimezoneOffset() + 180) * 60000);
    var left = (24 * 3600) - (msk.getHours() * 3600 + msk.getMinutes() * 60 + msk.getSeconds());
    var h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60);
    return (h ? h + " ч " : "") + m + " мин";
  }
  function load(mode) {
    if (window.RZ_APP) RZ.Store.set("gorod_mode", mode);
    document.querySelectorAll(".tabs button").forEach(function (b) {
      var selected = b.dataset.mode === mode;
      b.classList.toggle("active", selected);
      b.setAttribute("aria-pressed", selected);
    });
    try { history.replaceState(null, "", mode === "map" ? location.pathname : "#" + mode); } catch (e) {}
    S = RZ.Store.get("gorod_" + mode, null);
    if (mode === "day") {
      if (!S || S.key !== RZ.moscowKey() || !C[S.target]) newDay();
      if (!S.done && !dailyOpened) {
        dailyOpened = true;
        RZ.goal("gorod_day_open");
      }
    }
    else if (!S || S.done || S.mode !== mode || !C[S.target]) newRound(mode);
    $("modeHelp").innerHTML = mode === "map"
      ? "Угадайте город за 6 попыток. Чем быстрее найдёте ответ, тем больше очков."
      : mode === "day"
      ? "<b>Город дня · " + RZ.humanDate(S.key) + "</b> — один город для всех. Новый в 00:00 по Москве."
      : bonus ? "Угадайте город за 6 попыток. Нажмите «Подсказка», чтобы узнать ещё один факт."
      : "Угадайте город по подсказкам. Каждая ошибка или кнопка «Ещё подсказка» открывает следующую. <b>Чем меньше подсказок — тем больше очков.</b>";
    render();
  }

  function maxPoints() { return isMapLike(S.mode) ? MAX_MAP : hintsFor(S.target).length; }
  var bonus = RZ.reward?.($("guessForm"), "Узнать начало названия", function () {
    if (S.done) return;
    if (S.mode === "hints") return moreHint();
    S.bonus = C[S.target][0].slice(0, 2).toUpperCase();
    save(); render();
  });
  function render() {
    if (bonus) {
      bonus.hidden = S.done || (S.mode === "hints" && S.shown >= hintsFor(S.target).length);
      if (S.mode === "hints") {
        bonus.dataset.label = "Узнать ещё один факт";
        bonus.refreshHint();
      } else if (S.bonus) {
        bonus.textContent = "Город начинается с «" + S.bonus + "»";
        bonus.disabled = true;
      } else {
        bonus.dataset.label = "Узнать начало названия";
        bonus.refreshHint();
      }
    }
    var st = TOP.localStats(S.mode);
    $("score").textContent = "Очки: " + st.score;
    $("streak").textContent = "Серия: " + st.streak;
    if (S.mode === "day") {
      var ds = RZ.dailyState("gorod");
      $("score").textContent = "№" + RZ.issueNumber(S.key);
      $("streak").textContent = "Дней подряд: " + ds.streak;
    }
    var isMap = isMapLike(S.mode);
    $("mapPanel").hidden = false;
    $("cityPrompt").textContent = !isMap ? "" : S.guesses.length
      ? "Назовите следующий город."
      : "Начните с любого города России. Покажем расстояние и направление до загаданного.";
    $("cityInput").placeholder = isMap && !S.guesses.length ? "Например, Москва" : "Название города";
    var last = S.guesses[S.guesses.length - 1];
    var feedback = S.mode === "day" && !S.done && last !== undefined
      ? label(last) + ": загаданный город в " + km(dist(last, S.target)) + " " + DIRS_FROM[sector(bearing(last, S.target))] + "."
      : "";
    if ($("dayFeedback").textContent !== feedback) $("dayFeedback").textContent = feedback;
    $("hintPanel").style.display = isMap ? "none" : "";
    $("guesses").style.display = isMap ? "" : "none";
    $("moreHint").style.display = bonus || isMap || S.done ? "none" : "";
    if (isMap) {
      $("tries").textContent = "Попытка " + Math.min(S.guesses.length + 1, MAX_MAP) + " из " + MAX_MAP;
      var h = "";
      for (var n = 0; n < MAX_MAP; n++) {
        var g = S.guesses[n];
        if (g === undefined) { h += '<li class="empty"><span class="g-n">' + (n + 1) + '</span></li>'; continue; }
        var d = dist(g, S.target), b = bearing(g, S.target), close = Math.max(0, Math.round(100 - d / 50));
        h += '<li class="' + (d === 0 ? "hit" : "") + '"><span class="g-n">' + (n + 1) + '</span><span class="g-name">' + label(g) + '</span>' +
          '<span class="g-dist">' + (d === 0 ? "🎯" : km(d)) + '</span>' +
          '<span class="g-dir" title="' + (d ? "на " + DIRS[sector(b)] : "") + '">' + (d === 0 ? "" : '<svg viewBox="0 0 24 24" style="transform:rotate(' + Math.round(b) + 'deg)"><path d="M12 3l6 9h-4v9h-4v-9H6z"/></svg>') + '</span>' +
          '<span class="g-bar"><i style="width:' + (d === 0 ? 100 : close) + '%"></i></span></li>';
      }
      $("guesses").innerHTML = h;
    } else {
      var hs = hintsFor(S.target), shown = S.done ? hs.length : S.shown;
      $("tries").textContent = "Подсказка " + Math.min(S.shown, hs.length) + " из " + hs.length + " · за угадывание: " + Math.max(1, hs.length + 1 - S.shown) + " очк.";
      $("hintPanel").innerHTML = hs.map(function (x, i) {
        var open = i < shown;
        return '<div class="hint-row' + (open ? " open" : "") + '"><span class="hn">' + (i + 1) + '</span><span class="hl">' + x[0] + '</span><b>' + (open ? x[1] : "🔒") + '</b></div>';
      }).join("") + (S.guesses.length ? '<p class="wrong-list">Не угадали: ' + S.guesses.filter(function (g) { return g !== S.target; }).map(label).join(", ") + '</p>' : "");
    }
    $("guessForm").hidden = S.done;
    $("doneBox").style.display = S.done ? "" : "none";
    if (S.done) {
      var t = C[S.target];
      if (S.mode === "day") {
        $("doneBox").innerHTML = (S.won ? "🎉 Город дня угадан за " + S.guesses.length + " из " + MAX_MAP + ": " : "Город дня — ") + "<b>" + t[0] + "</b> (" + t[1] + "). Новый через " + untilMidnight() + "." +
          '<button class="btn primary" type="button" id="shareDay">Поделиться</button> <button class="btn" type="button" id="nextBtn">Играть без ограничений →</button>';
        $("shareDay").onclick = function () { RZ.copyText(shareText()); };
        $("nextBtn").onclick = function () { load("map"); $("cityInput").focus(); };
      } else {
        $("doneBox").innerHTML = (S.won ? "🎉 Верно! Это " : "Загадан был город ") + "<b>" + t[0] + "</b> (" + t[1] + ")" + (S.won ? ", +" + S.points + " очк." : "") +
          '<button class="btn primary" type="button" id="nextBtn">Следующий город →</button>';
        $("nextBtn").onclick = function () { newRound(S.mode); render(); $("cityInput").focus(); };
      }
    }
    drawMarks();
  }

  function guess(i) {
    if (S.done || i < 0) return;
    if (S.guesses.indexOf(i) >= 0) { RZ.toast("Этот город уже был"); return; }
    S.guesses.push(i);
    if (S.mode === "day" && S.guesses.length === 1) RZ.goal("gorod_day_started");
    var right = i === S.target || dist(i, S.target) === 0;
    if (isMapLike(S.mode)) {
      if (right) { S.done = true; S.won = true; S.points = MAX_MAP + 1 - S.guesses.length; }
      else if (S.guesses.length >= MAX_MAP) S.done = true;
      else if (S.mode !== "day") RZ.toast(label(i) + ": " + km(dist(i, S.target)) + ", загаданный город — на " + DIRS[sector(bearing(i, S.target))]);
    } else {
      var total = hintsFor(S.target).length;
      if (right) { S.done = true; S.won = true; S.points = Math.max(1, total + 1 - S.shown); }
      else if (bonus) {
        if (S.guesses.length >= MAX_MAP) S.done = true;
        else RZ.toast("Не угадали. Осталось попыток: " + (MAX_MAP - S.guesses.length));
      }
      else if (S.shown >= total) S.done = true;
      else { S.shown++; RZ.toast("Нет, это не " + label(i) + ". Открыта новая подсказка"); }
    }
    if (S.done) finish();
    save(); render();
  }
  function moreHint() {
    if (S.done || S.mode !== "hints") return;
    if (S.shown >= hintsFor(S.target).length) { RZ.toast("Это последняя подсказка"); return; }
    S.shown++; save(); render();
  }
  function giveUp() {
    if (S.done) return;
    S.done = true; S.won = false; S.points = 0;
    finish(); save(); render();
  }

  function finish() {
    if (S.mode === "day") {
      // в «Городе дня» очки идут в общий счёт режима «по карте», плюс отмечаем день
      RZ.markDaily("gorod", { won: S.won, tries: S.guesses.length });
      RZ.goal(S.won ? "gorod_day_win" : "gorod_day_lose");
      if (S.guesses.length) RZ.goal("gorod_day_finished");
    }
    var st = TOP.local(S.mode === "day" ? "map" : S.mode, S.points);
    RZ.goal(S.won ? "gorod_win" : "gorod_lose");
    var t = C[S.target];
    $("winTitle").textContent = S.won ? "Город угадан! +" + S.points + " " + RZ.plural(S.points, "очко", "очка", "очков") : "Не в этот раз";
    var squares = isMapLike(S.mode) ? S.guesses.map(function (g) { return square(dist(g, S.target)); }).join("") : "";
    $("winText").innerHTML =
      "<p style='font-size:1.25rem;margin:.2em 0'><b>" + t[0] + "</b></p><p style='margin:.2em 0;color:var(--muted)'>" + t[1] + " · " + t[2] + " федеральный округ" +
      (t[6] ? " · основан в " + t[6] + " г." : "") + "</p>" +
      "<p><a href='https://yandex.ru/maps/?ll=" + t[4] + "," + t[3] + "&z=11' target='_blank' rel='noopener'>Посмотреть на карте</a></p>" +
      (squares ? "<p style='font-size:1.5rem;letter-spacing:2px;margin:.3em 0'>" + squares + "</p>" : "") +
      (S.mode === "day"
        ? "<p>Дней подряд: <b>" + RZ.dailyState("gorod").streak + "</b> · новый город дня через " + untilMidnight() + "</p>"
        : "<p>Всего очков: <b>" + st.score + "</b> · серия угаданных: <b>" + st.streak + "</b> (рекорд " + st.best + ")</p>" + TOP.report(S.mode, S.points));
    $("againBtn").textContent = S.mode === "day" ? "Играть без ограничений →" : "Следующий город →";
    setTimeout(function () { RZ.openModal("winModal"); }, 600);
  }
  function shareText() {
    if (S.mode === "day") {
      var sq = S.guesses.map(function (g) { return square(dist(g, S.target)); }).join("");
      return "Город дня №" + RZ.issueNumber(S.key) + " · " + (S.won ? S.guesses.length : "✗") + "/" + MAX_MAP + "\n" + sq + "\n" + location.origin + "/gorod/#day";
    }
    var t = S.mode === "map"
      ? "Угадал город по карте за " + S.guesses.length + "/" + MAX_MAP + ": " + S.guesses.map(function (g) { var d = dist(g, S.target); return square(d) + (d ? ARROWS[sector(bearing(g, S.target))] : "🎯"); }).join(" ")
      : "Угадал город по " + S.shown + " " + RZ.plural(S.shown, "подсказке", "подсказкам", "подсказкам") + " 🧭";
    var st = TOP.localStats(S.mode);
    return (S.won ? t : "Не угадал город 😅") + "\nМои очки: " + st.score + ". Сможешь больше?\n" + location.origin + "/gorod/" + (S.mode === "hints" ? "#hints" : "");
  }

  /* ---------- Поле ввода с подсказками ---------- */
  var inp = $("cityInput"), list = $("suggest"), sugg = [], active = 0;
  var NAMES = C.map(function (c) { return norm(c[0]); });
  function updateSuggest() {
    var q = norm(inp.value);
    sugg = [];
    if (q) {
      for (var i = 0; i < C.length && sugg.length < 8; i++) if (NAMES[i].indexOf(q) === 0) sugg.push(i);
      for (i = 0; i < C.length && sugg.length < 8; i++) if (NAMES[i].indexOf(q) > 0 && sugg.indexOf(i) < 0) sugg.push(i);
    }
    active = 0;
    list.innerHTML = sugg.map(function (i, n) {
      return '<li data-i="' + i + '" class="' + (n === 0 ? "act" : "") + '">' + C[i][0] + ' <small>' + C[i][1] + '</small></li>';
    }).join("");
    list.style.display = sugg.length ? "" : "none";
  }
  function choose(i) { inp.value = ""; updateSuggest(); guess(i); if (!S.done) inp.focus(); }
  inp.addEventListener("input", updateSuggest);
  inp.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!sugg.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : sugg.length - 1)) % sugg.length;
      list.querySelectorAll("li").forEach(function (li, n) { li.classList.toggle("act", n === active); });
      e.preventDefault();
    } else if (e.key === "Escape") { list.style.display = "none"; }
  });
  list.addEventListener("mousedown", function (e) {
    var li = e.target.closest("li"); if (li) { e.preventDefault(); choose(+li.dataset.i); }
  });
  $("guessForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if (sugg.length) { choose(sugg[active]); return; }
    var q = norm(inp.value), exact = NAMES.indexOf(q);
    if (exact >= 0) choose(exact); else if (q) RZ.toast("Такого города нет в списке");
  });
  document.addEventListener("click", function (e) { if (!e.target.closest(".city-field")) list.style.display = "none"; });

  /* ---------- Кнопки ---------- */
  document.querySelectorAll(".tabs button").forEach(function (b) { b.addEventListener("click", function () { load(b.dataset.mode); }); });
  if (!bonus) $("moreHint").onclick = moreHint;
  $("giveUp").onclick = giveUp;
  $("shareBtn").onclick = function () { RZ.copyText(shareText()); };
  $("againBtn").onclick = function () { RZ.closeModal("winModal"); if (S.mode === "day") { load("map"); return; } newRound(S.mode); render(); };

  drawMap();
  var lastMode = window.RZ_APP && !location.hash && RZ.Store.get("gorod_mode", "map");
  load(location.hash === "#hints" || lastMode === "hints" ? "hints" :
    location.hash === "#day" || lastMode === "day" ? "day" : "map");
  window.addEventListener("hashchange", function () { var m = location.hash === "#hints" ? "hints" : location.hash === "#day" ? "day" : "map"; if (m !== S.mode) load(m); });
  window.__gorod = { state: function () { return S; }, C: C, dist: dist, guess: guess, label: label, pool: POOL, hintsFor: hintsFor };
})();
