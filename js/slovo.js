/* «Слово дня»: соберите слово из перемешанных букв */
(function () {
  "use strict";
  var RZ = window.RZ;
  var PER_DAY = 5;

  // Плоский список {w, cat}, без дублей
  var LIST = [], seen = {};
  Object.keys(window.WORDS).forEach(function (cat) {
    window.WORDS[cat].split(/\s+/).forEach(function (w) {
      w = w.trim().toLowerCase();
      if (w && !seen[w]) { seen[w] = 1; LIST.push({ w: w, cat: cat }); }
    });
  });
  // Фиксированная перестановка словаря: каждый день — следующие 5 слов, без повторов на весь круг
  var ORDER = RZ.shuffle(LIST.map(function (_, i) { return i; }), RZ.rng("slovo-order-v1"));

  function dailyWords(key) {
    var n = RZ.issueNumber(key), out = [];
    var start = ((n * PER_DAY) % ORDER.length + ORDER.length) % ORDER.length;
    for (var k = 0; k < PER_DAY; k++) out.push(LIST[ORDER[(start + k) % ORDER.length]]);
    out.sort(function (a, b) { return a.w.length - b.w.length; }); // от простого к сложному
    return out;
  }
  function scramble(w, rand) {
    var a = w.split(""), tries = 0;
    do { RZ.shuffle(a, rand); tries++; } while (a.join("") === w && tries < 20);
    return a;
  }

  var mode = "daily", S = null;
  var $ = function (id) { return document.getElementById(id); };

  function load(m) {
    mode = m;
    document.querySelectorAll(".tabs button").forEach(function (b) { b.classList.toggle("active", b.dataset.mode === m); });

    var today = RZ.moscowKey();
    if (m === "daily") {
      S = RZ.Store.get("slovo_daily", null);
      if (!S || S.date !== today) {
        var rand = RZ.rng("slovo-" + today);
        S = {
          date: today, idx: 0,
          words: dailyWords(today).map(function (x) { return { w: x.w, cat: x.cat, tiles: scramble(x.w, rand) }; }),
          results: []
        };
        startWord();
      }
    } else {
      S = RZ.Store.get("slovo_train", null);
      if (!S || !S.words) { S = { train: true, idx: 0, words: [], results: [], solved: 0, total: 0 }; nextTrain(); }
    }
    render();
    if (m === "daily" && S.idx >= S.words.length) showSummary(false);
  }
  function save() { RZ.Store.set(mode === "daily" ? "slovo_daily" : "slovo_train", S); }
  function cur() { return S.words[S.idx]; }
  function startWord() { S.picked = []; S.revealed = 0; }
  // Тренировка: «мешок» слов без повторов — слово снова попадётся только после того, как пройдены все остальные
  var BY_WORD = {};
  LIST.forEach(function (x) { BY_WORD[x.w] = x; });
  function nextTrain() {
    var bag = RZ.Store.get("slovo_bag", []).filter(function (w) { return BY_WORD[w]; });
    if (!bag.length) {
      var last = S && S.words && S.words[0] ? S.words[0].w : "";
      bag = RZ.shuffle(LIST.map(function (x) { return x.w; }).filter(function (w) { return w !== last; }));
    }
    var x = BY_WORD[bag.pop()];
    RZ.Store.set("slovo_bag", bag);
    S.words = [{ w: x.w, cat: x.cat, tiles: scramble(x.w) }];
    S.idx = 0; startWord();
  }

  // индексы плиток, «занятых» открытыми буквами
  function fixedTiles() {
    var wd = cur(), used = [], res = [];
    for (var p = 0; p < S.revealed; p++) {
      for (var t = 0; t < wd.tiles.length; t++) {
        if (used.indexOf(t) < 0 && wd.tiles[t] === wd.w[p]) { used.push(t); res.push(t); break; }
      }
    }
    return res;
  }

  var bonus = RZ.reward?.($("letters"), "Открыть до 2 букв", function () {
    if (!cur()) return;
    revealLetter();
    if (cur() && cur().w.length - S.revealed > 1) revealLetter();
  });
  function render() {
    if (bonus) bonus.hidden = !cur() || cur().w.length - S.revealed <= 1;
    // прогресс и очки
    if (mode === "daily") {
      $("issue").textContent = "Выпуск №" + RZ.issueNumber(S.date) + " · " + RZ.humanDate(S.date);
      var total = S.results.reduce(function (a, r) { return a + r.score; }, 0);
      $("score").textContent = "Очки: " + total;
      var ph = "";
      for (var i = 0; i < S.words.length; i++) {
        var r = S.results[i];
        ph += "<i class='" + (r ? (r.status === "ok" ? "ok" : "skip") : (i === S.idx ? "cur" : "")) + "'></i>";
      }
      $("progress").innerHTML = ph;
      $("progress").style.display = "";
    } else {
      $("issue").textContent = "Бесконечный режим";
      $("score").textContent = "Очки: " + window.RZTop.localStats("slovo").score + " · отгадано " + S.solved + " из " + S.total;
      $("progress").style.display = "none";
    }
    if (S.idx >= S.words.length) return;
    var wd = cur(), fx = fixedTiles();
    $("category").textContent = wd.cat + " · " + wd.w.length + " " + RZ.plural(wd.w.length, "буква", "буквы", "букв");
    var ah = "";
    for (var p = 0; p < wd.w.length; p++) {
      if (p < S.revealed) ah += "<div class='slot fixed'>" + wd.w[p] + "</div>";
      else {
        var t = S.picked[p - S.revealed];
        ah += "<div class='slot" + (t !== undefined ? " filled" : "") + "' data-p='" + (p - S.revealed) + "'>" + (t !== undefined ? wd.tiles[t] : "") + "</div>";
      }
    }
    $("answer").innerHTML = ah;
    $("answer").className = "answer";
    var lh = "";
    wd.tiles.forEach(function (ch, t) {
      var used = fx.indexOf(t) >= 0 || S.picked.indexOf(t) >= 0;
      lh += "<button type='button' data-t='" + t + "' class='" + (used ? "used" : "") + "'>" + ch + "</button>";
    });
    $("letters").innerHTML = lh;
  }

  function pick(t) {
    var wd = cur(); if (!wd) return;
    if (S.picked.indexOf(t) >= 0 || fixedTiles().indexOf(t) >= 0) return;
    S.picked.push(t);
    render();
    if (S.picked.length + S.revealed === wd.w.length) check();
    else save();
  }
  function check() {
    var wd = cur();
    var guess = wd.w.slice(0, S.revealed) + S.picked.map(function (t) { return wd.tiles[t]; }).join("");
    // слово-анаграмма из той же темы тоже засчитывается (например, «ракета» и «карета»)
    if (guess === wd.w || (BY_WORD[guess] && BY_WORD[guess].cat === wd.cat)) {
      $("answer").classList.add("solved");
      finishWord("ok", wd.w.length - S.revealed);
    } else {
      $("answer").classList.add("shake");
      setTimeout(function () { S.picked = []; save(); render(); }, 450);
    }
  }
  function finishWord(status, score) {
    if (bonus) bonus.hidden = true;
    var wd = cur();
    if (mode === "daily") {
      S.results[S.idx] = { status: status, score: Math.max(0, score), revealed: S.revealed, w: wd.w };
      S.idx++;
      startWord(); save();
      if (status === "skip") RZ.toast("Это было слово «" + wd.w.toUpperCase() + "»");
      setTimeout(function () {
        render();
        if (S.idx >= S.words.length) showSummary(true);
      }, status === "ok" ? 700 : 0);
    } else {
      S.total++;
      if (status === "ok" && S.revealed === 0) S.solved++;
      var pts = status === "ok" ? Math.max(0, score) : 0;
      S.points = (S.points || 0) + pts;
      window.RZTop.local("slovo", pts);
      window.RZTop.submit("slovo", pts, function (r) {
        var box = $("slovoTop"); if (!box) return;
        if (r.ok && r.me) box.innerHTML = "🏆 Ваше место в <a href='/top/'>топе недели</a>: <b>" + r.me.rank + "</b>";
        else if (r.needName && !box.querySelector("form")) window.RZTop.nameForm(box, function () { box.innerHTML = "Имя сохранено. <a href='/top/'>Топ игроков</a>"; });
        else if (r.error === "name_taken") window.RZTop.nameForm(box);
      });
      if (status === "skip") RZ.toast("Это было слово «" + wd.w.toUpperCase() + "»");
      else RZ.toast(S.revealed ? "Отгадано с подсказкой" : "Верно!");
      setTimeout(function () { nextTrain(); save(); render(); }, status === "ok" ? 700 : 0);
    }
  }

  function showSummary(fresh) {
    var total = S.results.reduce(function (a, r) { return a + r.score; }, 0);
    var max = S.words.reduce(function (a, w) { return a + w.w.length; }, 0);
    var st;
    if (fresh) { st = RZ.markDaily("slovo", { score: total }); RZ.goal("slovo_daily_done"); }
    else st = RZ.dailyState("slovo");
    var li = S.results.map(function (r) {
      return "<li><b>" + r.w + "</b><span>" + (r.status === "ok" ? (r.revealed ? "🟨 +" : "🟩 +") + r.score : "🟥 пропущено") + "</span></li>";
    }).join("");
    $("winTitle").textContent = "Слова дня отгаданы!";
    $("winText").innerHTML = "<p>Результат: <b>" + total + " из " + max + "</b> очков</p><ul class='summary'>" + li + "</ul>" +
      "<p>Серия: <b>" + st.streak + " " + RZ.plural(st.streak, "день", "дня", "дней") + "</b> подряд. Новые слова — завтра в 00:00 по Москве.</p>";
    $("againBtn").textContent = "Тренироваться дальше";
    $("letters").innerHTML = "";
    $("answer").innerHTML = "<div style='color:var(--muted)'>На сегодня всё! Результат: " + total + " из " + max + "</div>";
    $("category").textContent = "Готово";
    $("answer").insertAdjacentHTML("beforeend", "<div style='width:100%;margin-top:10px'><button class='btn primary' type='button' onclick='RZ.openModal(\"winModal\")'>Мой результат</button></div>");
    if (fresh) RZ.openModal("winModal");
  }
  function shareText() {
    var total = S.results.reduce(function (a, r) { return a + r.score; }, 0);
    var max = S.words.reduce(function (a, w) { return a + w.w.length; }, 0);
    var sq = S.results.map(function (r) { return r.status === "ok" ? (r.revealed ? "🟨" : "🟩") : "🟥"; }).join("");
    return "Слово дня №" + RZ.issueNumber(S.date) + ": " + sq + " " + total + "/" + max + "\n" + location.origin + "/slovo/";
  }

  /* ---------- События ---------- */
  $("letters").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-t]"); if (b) pick(+b.dataset.t);
  });
  $("answer").addEventListener("click", function (e) {
    var s = e.target.closest(".slot[data-p]"); if (!s || !cur()) return;
    var p = +s.dataset.p; if (p >= S.picked.length) return;
    S.picked.splice(p, 1); save(); render();
  });
  $("clearBtn").onclick = function () { if (!cur()) return; S.picked = []; save(); render(); };
  function revealLetter() {
    var wd = cur(); if (!wd) return;
    S.picked = []; S.revealed++;
    if (S.revealed >= wd.w.length) { finishWord("ok", 0); return; }
    save(); render();
  }
  if (bonus) $("revealBtn").hidden = true;
  else $("revealBtn").onclick = revealLetter;
  $("skipBtn").onclick = function () { if (cur()) finishWord("skip", 0); };
  $("shareBtn").onclick = function () {
    if (mode === "daily" && S.idx >= S.words.length) RZ.copyText(shareText());
    else RZ.copyText("Собираю слова из букв — попробуй тоже: " + location.origin + "/slovo/");
  };
  $("againBtn").onclick = function () { RZ.closeModal("winModal"); load("train"); };
  document.querySelectorAll(".tabs button").forEach(function (b) {
    b.addEventListener("click", function () { load(b.dataset.mode); });
  });
  document.addEventListener("keydown", function (e) {
    var wd = cur(); if (!wd || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Backspace") { if (S.picked.length) { S.picked.pop(); save(); render(); } e.preventDefault(); return; }
    var ch = (e.key || "").toLowerCase();
    if (ch === "ё") ch = "е";
    if (ch.length !== 1) return;
    var fx = fixedTiles();
    for (var t = 0; t < wd.tiles.length; t++) {
      if (wd.tiles[t] === ch && S.picked.indexOf(t) < 0 && fx.indexOf(t) < 0) { pick(t); return; }
    }
  });

  load("train");
  window.__slovo = { list: LIST, dailyWords: dailyWords, state: function () { return S; } };
})();
