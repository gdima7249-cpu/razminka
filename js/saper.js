/* Сапёр: безопасный первый ход, флажки, быстрое открытие, рекорды */
(function () {
  "use strict";
  var RZ = window.RZ;
  var LEVELS = {
    easy: { name: "Новичок", r: 9, c: 9, m: 10 },
    medium: { name: "Любитель", r: 16, c: 16, m: 40 },
    hard: { name: "Профи", r: 16, c: 30, m: 99 }
  };
  var $ = function (id) { return document.getElementById(id); };
  var el = $("mines");
  var L, level, mines, open, flag, count, started, over, opened, time, timerId, flagMode = false;
  var lpTimer = null, suppressClick = false, ptype = "mouse";

  function idx(r, c) { return r * L.c + c; }
  function neighbors(i) {
    var r = Math.floor(i / L.c), c = i % L.c, out = [];
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      var rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < L.r && cc >= 0 && cc < L.c) out.push(idx(rr, cc));
    }
    return out;
  }

  var bonus = RZ.reward?.(el.parentElement, "Открыть безопасную клетку", function () {
    if (!started || over) return;
    var safe = mines.findIndex(function (mine, i) { return !mine && !open[i] && !flag[i]; });
    if (safe >= 0) reveal(safe);
  });
  function saveGame() {
    if (!window.RZ_APP) return;
    if (over) RZ.Store.del("saper_game_" + level);
    else RZ.Store.set("saper_game_" + level, {mines, open, flag, started, time});
  }
  function startTimer() {
    clearInterval(timerId);
    timerId = setInterval(function () {
      if (document.hidden || over) return;
      time++;
      $("mtimer").textContent = "⏱ " + RZ.fmtTime(time);
      if (time % 5 === 0) saveGame();
    }, 1000);
  }
  function newGame(lv, resume) {
    if (bonus) bonus.hidden = true;
    level = lv || level || "easy"; L = LEVELS[level];
    var n = L.r * L.c;
    mines = new Array(n).fill(false); open = new Array(n).fill(false); flag = new Array(n).fill(false);
    count = new Array(n).fill(0); started = false; over = false; opened = 0; time = 0;
    clearInterval(timerId);
    var saved = resume && window.RZ_APP && RZ.Store.get("saper_game_" + level, null);
    if (saved && [saved.mines, saved.open, saved.flag].every(function (a) { return Array.isArray(a) && a.length === n; })) {
      mines = saved.mines; open = saved.open; flag = saved.flag;
      started = !!saved.started; time = saved.time || 0;
      opened = open.filter(Boolean).length;
      if (started) {
        for (var i = 0; i < n; i++) count[i] = neighbors(i).filter(function (j) { return mines[j]; }).length;
        startTimer();
      }
    }
    document.querySelectorAll(".tabs button").forEach(function (b) { b.classList.toggle("active", b.dataset.level === level); });
    RZ.Store.set("saper_level", level);
    $("faceBtn").textContent = "🙂";
    build(); paintAll(); updateInfo(); saveGame();
  }
  function placeMines(safe) {
    var forbid = {}; forbid[safe] = 1; neighbors(safe).forEach(function (j) { forbid[j] = 1; });
    var cand = [];
    for (var i = 0; i < mines.length; i++) if (!forbid[i]) cand.push(i);
    RZ.shuffle(cand);
    for (i = 0; i < L.m; i++) mines[cand[i]] = true;
    for (i = 0; i < mines.length; i++) count[i] = neighbors(i).filter(function (j) { return mines[j]; }).length;
  }
  function cellSize() {
    var w = Math.min(el.parentElement.clientWidth, 1068) - 4;
    var cs = Math.floor((w - 2 * (L.c - 1)) / L.c);
    return Math.max(level === "hard" ? 26 : 28, Math.min(38, cs));
  }
  function build() {
    el.style.gridTemplateColumns = "repeat(" + L.c + ", auto)";
    el.style.setProperty("--cs", cellSize() + "px");
    var h = "";
    for (var i = 0; i < L.r * L.c; i++) h += '<div class="m" data-i="' + i + '"></div>';
    el.innerHTML = h;
  }
  function paint(i) {
    var d = el.children[i], cls = "m", txt = "";
    if (open[i]) {
      cls += " open";
      if (mines[i]) { cls += " boom"; txt = "💣"; }
      else if (count[i]) { cls += " n" + count[i]; txt = count[i]; }
    } else if (flag[i]) {
      txt = "🚩";
      if (over && !mines[i]) { cls += " wrong"; txt = "❌"; }
    } else if (over && mines[i]) txt = "💣";
    d.className = cls; d.textContent = txt;
  }
  function paintAll() { for (var i = 0; i < mines.length; i++) paint(i); }
  function updateInfo() {
    if (bonus) bonus.hidden = !started || over || !mines.some(function (mine, i) { return !mine && !open[i] && !flag[i]; });
    var f = flag.filter(Boolean).length;
    $("minesLeft").textContent = "💣 " + (L.m - f);
    $("mtimer").textContent = "⏱ " + RZ.fmtTime(time);
    var best = RZ.Store.get("saper_best", {});
    $("bestLine").textContent = best[level] ? "Ваш рекорд на уровне «" + L.name + "»: " + RZ.fmtTime(best[level]) : "Правая кнопка мыши или долгое нажатие — поставить флажок.";
  }

  function reveal(i) {
    if (over || flag[i]) return;
    if (!started) {
      started = true; placeMines(i);
      startTimer();
    }
    if (open[i]) { chord(i); return; }
    if (mines[i]) { lose(i); return; }
    var stack = [i];
    while (stack.length) {
      var k = stack.pop();
      if (open[k] || flag[k]) continue;
      open[k] = true; opened++; paint(k);
      if (count[k] === 0) neighbors(k).forEach(function (j) { if (!open[j] && !mines[j]) stack.push(j); });
    }
    checkWin();
    saveGame();
    if (bonus) updateInfo();
  }
  function chord(i) {
    if (!count[i]) return;
    var nb = neighbors(i), f = nb.filter(function (j) { return flag[j]; }).length;
    if (f !== count[i]) return;
    nb.forEach(function (j) { if (!open[j] && !flag[j] && !over) reveal(j); });
  }
  function toggleFlag(i) {
    if (over || open[i]) return;
    flag[i] = !flag[i]; paint(i); updateInfo(); saveGame();
  }
  function lose(i) {
    over = true; clearInterval(timerId);
    saveGame();
    if (bonus) bonus.hidden = true;
    open[i] = true; paintAll();
    $("faceBtn").textContent = "😵";
    RZ.toast("Бум! Нажмите на смайлик, чтобы начать заново");
  }
  function checkWin() {
    if (opened !== mines.length - L.m) return;
    over = true; clearInterval(timerId);
    for (var i = 0; i < mines.length; i++) if (mines[i]) flag[i] = true;
    paintAll(); updateInfo();
    $("faceBtn").textContent = "😎";
    var best = RZ.Store.get("saper_best", {}), rec = !best[level] || time < best[level];
    if (rec) { best[level] = time; RZ.Store.set("saper_best", best); }
    var wins = RZ.Store.get("saper_wins", {}); wins[level] = (wins[level] || 0) + 1; RZ.Store.set("saper_wins", wins);
    RZ.goal("saper_win");
    $("winTitle").textContent = "Все мины найдены!";
    $("winText").innerHTML = "<p>Уровень «" + L.name + "», время: <b>" + RZ.fmtTime(time) + "</b></p>" +
      (rec ? "<p>🏆 <b>Новый рекорд!</b></p>" : "<p>Рекорд: " + RZ.fmtTime(best[level]) + "</p>") +
      "<p>Побед на этом уровне: " + wins[level] + "</p>" +
      "<p>+" + ({ easy: 2, medium: 4, hard: 8 })[level] + " очк.</p>" + window.RZTop.report("saper", ({ easy: 2, medium: 4, hard: 8 })[level]);
    window.RZTop.local("saper", ({ easy: 2, medium: 4, hard: 8 })[level]);
    updateInfo();
    setTimeout(function () { RZ.openModal("winModal"); }, 500);
  }

  /* ---------- Ввод: мышь и сенсор ---------- */
  el.addEventListener("pointerdown", function (e) {
    var d = e.target.closest(".m"); if (!d) return;
    ptype = e.pointerType || "mouse";
    if (ptype !== "mouse") {
      clearTimeout(lpTimer);
      lpTimer = setTimeout(function () {
        suppressClick = true; toggleFlag(+d.dataset.i);
        if (navigator.vibrate) navigator.vibrate(30);
      }, 400);
    }
    if (!over && e.button === 0) $("faceBtn").textContent = "😮";
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) {
    el.addEventListener(t, function () {
      clearTimeout(lpTimer);
      if (!over) $("faceBtn").textContent = "🙂";
    });
  });
  el.addEventListener("click", function (e) {
    var d = e.target.closest(".m"); if (!d) return;
    if (suppressClick) { suppressClick = false; return; }
    var i = +d.dataset.i;
    if (flagMode && !open[i]) toggleFlag(i); else reveal(i);
  });
  el.addEventListener("contextmenu", function (e) {
    e.preventDefault();
    var d = e.target.closest(".m"); if (!d) return;
    if (ptype === "mouse") toggleFlag(+d.dataset.i);
  });

  $("faceBtn").onclick = function () { newGame(); };
  $("flagBtn").onclick = function () {
    flagMode = !flagMode;
    this.classList.toggle("on", flagMode);
    this.setAttribute("aria-pressed", flagMode);
    this.textContent = "🚩 Флажок: " + (flagMode ? "вкл" : "выкл");
  };
  document.querySelectorAll(".tabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      if (window.RZ_APP && b.dataset.level === level) return;
      newGame(b.dataset.level, true);
    });
  });
  $("shareBtn").onclick = function () {
    RZ.copyText("Прошёл сапёра (уровень «" + L.name + "») за " + RZ.fmtTime(time) + ". Сможешь быстрее? " + location.origin + "/saper/");
  };
  $("againBtn").onclick = function () { RZ.closeModal("winModal"); newGame(); };
  var rt;
  window.addEventListener("resize", function () {
    clearTimeout(rt); rt = setTimeout(function () { el.style.setProperty("--cs", cellSize() + "px"); }, 150);
  });

  var saved = RZ.Store.get("saper_level", "easy");
  window.addEventListener("pagehide", saveGame);
  newGame(LEVELS[saved] ? saved : "easy", true);
})();
