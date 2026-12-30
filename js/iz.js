/* «Слова из слова»: составить как можно больше существительных из букв длинного слова. */
(function () {
  "use strict";
  var RZ = window.RZ, D = window.RZDict;
  var BASES = (window.BASE_WORDS || "").split(" ");
  var $ = function (id) { return document.getElementById(id); };
  var DICT = null, RANK = null;
  var S = null; // { base, all:[], found:[], pts, goal, finished }
  var cur = [];  // индексы букв базового слова

  function pointsFor(w) { return Math.max(1, w.length - 2); }
  function solve(base) {
    var pool = D.counts(base), out = [];
    for (var i = 0; i < DICT.length; i++) {
      var w = DICT[i];
      if (w.length < 3 || w.length >= base.length || w === base) continue;
      if (D.fits(w, pool, 0)) out.push(w);
    }
    return out; // уже по частотности
  }
  function newRound() {
    var recent = RZ.Store.get("iz_recent", []), b, n = 0;
    do { b = BASES[Math.floor(Math.random() * BASES.length)]; n++; } while (recent.indexOf(b) >= 0 && n < 60);
    recent.push(b); if (recent.length > 300) recent.shift();
    RZ.Store.set("iz_recent", recent);
    var all = solve(b);
    S = { base: b, all: all, found: [], pts: 0, goal: Math.min(10, Math.max(5, Math.ceil(all.length * 0.2))), finished: false };
    save();
  }
  function save() { RZ.Store.set("iz_state", S); }

  function missingWord() {
    return S.all.find(function (word) { return !S.found.includes(word); });
  }
  function render() {
    if (!S) return;
    if (window.RZ_APP) {
      S.draft = cur;
      save();
    }
    if (bonus) bonus.hidden = S.finished || !missingWord();
    var bw = $("izBase"); bw.innerHTML = "";
    S.base.split("").forEach(function (ch, i) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = ch; b.setAttribute("data-i", i);
      if (cur.indexOf(i) >= 0) b.className = "used";
      bw.appendChild(b);
    });
    $("izInput").textContent = cur.length ? cur.map(function (i) { return S.base[i]; }).join("") : " ";
    var n = S.found.length;
    $("izCount").textContent = "Найдено " + n + " из " + S.all.length;
    $("izScore").textContent = "Очки: " + (window.RZTop.localStats("iz").score + S.pts);
    var pct = Math.min(100, Math.round(n / S.goal * 100));
    $("izBar").style.width = pct + "%";
    $("izGoal").textContent = n >= S.goal ? "Цель выполнена — можно переходить к следующему слову или искать дальше" : "Цель: " + S.goal + " " + RZ.plural(S.goal, "слово", "слова", "слов");
    $("izNext").disabled = false;
    $("izNext").textContent = S.finished ? "Следующее слово →" : n >= S.goal ? "Следующее слово →" : "Сдаться и показать слова";
    var box = $("izFound"); box.innerHTML = "";
    var byLen = {};
    S.found.forEach(function (w) { (byLen[w.length] = byLen[w.length] || []).push(w); });
    Object.keys(byLen).sort(function (a, b) { return b - a; }).forEach(function (L) {
      var g = document.createElement("div"); g.className = "iz-group";
      g.innerHTML = "<b>" + L + " " + RZ.plural(+L, "буква", "буквы", "букв") + "</b>";
      byLen[L].sort().forEach(function (w) { var s = document.createElement("span"); s.textContent = w; g.appendChild(s); });
      box.appendChild(g);
    });
  }
  function flash(msg, cls) {
    var el = $("izMsg"); el.textContent = msg; el.className = "iz-msg " + (cls || "");
  }
  function tryWord(w) {
    w = D.norm(w).replace(/[^а-я]/g, "");
    if (!w) return;
    if (w.length < 3) return flash("Нужно минимум 3 буквы", "bad");
    if (w === S.base) return flash("Само слово не считается", "bad");
    if (!D.fits(w, D.counts(S.base), 0)) return flash("Таких букв в слове не хватает", "bad");
    if (S.found.indexOf(w) >= 0) return flash("«" + w + "» уже найдено", "");
    if (S.all.indexOf(w) < 0) return flash("«" + w + "» нет в словаре (нужны существительные в единственном числе)", "bad");
    S.found.push(w);
    var p = pointsFor(w); S.pts += p;
    flash("+" + p + " · " + w, "ok");
    if (S.found.length === S.goal) RZ.toast("Цель выполнена!");
    save();
  }
  function submitCur() {
    var w = cur.map(function (i) { return S.base[i]; }).join("");
    cur = [];
    var inp = $("izType"); if (inp.value) { w = inp.value; inp.value = ""; }
    tryWord(w); render();
  }
  function finishRound() {
    var won = S.found.length >= S.goal;
    if (!S.finished) {
      window.RZTop.local("iz", S.pts);
      RZ.goal(won ? "iz_win" : "iz_giveup");
      S.finished = true; save();
      if (bonus) bonus.hidden = true;
    }
    var missed = S.all.filter(function (w) { return S.found.indexOf(w) < 0; });
    $("winTitle").textContent = won ? "Отлично!" : "Вот какие слова были";
    $("winText").innerHTML = "<p>Слово <b>" + S.base + "</b>: найдено " + S.found.length + " из " + S.all.length + ", +" + S.pts + " " + RZ.plural(S.pts, "очко", "очка", "очков") + ".</p>" +
      (missed.length ? "<p class='iz-missed'><b>Не найдены:</b> " + missed.slice(0, 60).join(", ") + (missed.length > 60 ? " и ещё " + (missed.length - 60) : "") + "</p>" : "");
    RZ.openModal("winModal");
  }
  function next() {
    RZ.closeModal("winModal");
    newRound(); cur = []; flash(" "); render();
  }

  var bonus;
  document.addEventListener("DOMContentLoaded", function () {
    bonus = RZ.reward?.($("izInput"), "Открыть одно слово", function () {
      if (S.finished || !missingWord()) return;
      tryWord(missingWord());
      render();
    }, function () { return S && !S.finished && missingWord(); });
    if (bonus) bonus.hidden = true;
    flash("Загружаю словарь…");
    D.load(function (list, rank) {
      if (!list) { flash("Не удалось загрузить словарь. Обновите страницу.", "bad"); return; }
      DICT = list; RANK = rank;
      S = RZ.Store.get("iz_state", null);
      if (!S || S.finished || !S.all) newRound();
      if (window.RZ_APP && Array.isArray(S.draft)) cur = S.draft;
      flash(" "); render();
    });
    $("izBase").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b || !S) return;
      var i = +b.getAttribute("data-i");
      var k = cur.indexOf(i);
      if (k >= 0) cur.splice(k, 1); else cur.push(i);
      render();
    });
    $("izOk").onclick = function () { if (S) submitCur(); };
    $("izBack").onclick = function () { cur.pop(); render(); };
    $("izClear").onclick = function () { cur = []; render(); };
    $("izType").addEventListener("keydown", function (e) { if (e.key === "Enter" && S) { e.preventDefault(); submitCur(); } });
    $("izNext").onclick = function () { if (!S) return; if (S.finished) next(); else finishRound(); };
    $("againBtn").onclick = next;
    $("shareBtn").onclick = function () {
      RZ.copyText("Из слова «" + S.base + "» я составил " + S.found.length + " " + RZ.plural(S.found.length, "слово", "слова", "слов") + ". Сколько найдёшь ты? https://razminka.fun/slova-iz-slova/");
    };
  });
})();
