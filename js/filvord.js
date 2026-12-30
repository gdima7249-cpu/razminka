/* Филворд: поле целиком заполнено словами, каждое слово — «змейка» из соседних клеток. */
(function () {
  "use strict";
  var RZ = window.RZ;
  var WORDS = {};
  (window.FIL_WORDS || "").split(" ").forEach(function (w) { (WORDS[w.length] = WORDS[w.length] || []).push(w); });
  var SIZES = { 5: { max: 6, pts: 3 }, 6: { max: 7, pts: 5 }, 7: { max: 8, pts: 8 } };
  var COLORS = 8;
  var $ = function (id) { return document.getElementById(id); };

  var N = 5, S = null; // S: { n, grid:[letters], words:[{w, cells:[idx]}], found:[bool], hints:[idx] }

  function neighbors(i, n) {
    var r = Math.floor(i / n), c = i % n, out = [];
    if (r > 0) out.push(i - n); if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1); if (c < n - 1) out.push(i + 1);
    return out;
  }
  // все пустые области должны быть не меньше 3 клеток, иначе их не заполнить словами
  function okComponents(used, n) {
    var seen = new Uint8Array(n * n);
    for (var i = 0; i < n * n; i++) {
      if (used[i] || seen[i]) continue;
      var stack = [i], size = 0; seen[i] = 1;
      while (stack.length) {
        var x = stack.pop(); size++;
        neighbors(x, n).forEach(function (y) { if (!used[y] && !seen[y]) { seen[y] = 1; stack.push(y); } });
      }
      if (size < 3) return false;
    }
    return true;
  }
  function freeCount(i, used, n) { return neighbors(i, n).filter(function (y) { return !used[y]; }).length; }

  function partition(n, maxLen) {
    for (var attempt = 0; attempt < 400; attempt++) {
      var used = new Uint8Array(n * n), paths = [], fail = false, left = n * n;
      while (left > 0 && !fail) {
        // начинаем с самой «зажатой» пустой клетки
        var start = -1, bestF = 9;
        for (var i = 0; i < n * n; i++) if (!used[i]) {
          var f = freeCount(i, used, n) + Math.random() * 0.9;
          if (f < bestF) { bestF = f; start = i; }
        }
        var placed = false;
        for (var tries = 0; tries < 12 && !placed; tries++) {
          var target = Math.min(left, 3 + Math.floor(Math.random() * (maxLen - 2)));
          if (left - target > 0 && left - target < 3) target = left;
          if (target > maxLen) target = maxLen;
          var path = [start]; used[start] = 1;
          while (path.length < target) {
            var last = path[path.length - 1];
            var cand = neighbors(last, n).filter(function (y) { return !used[y]; });
            if (!cand.length) break;
            cand.sort(function (a, b) { return freeCount(a, used, n) - freeCount(b, used, n) + (Math.random() - 0.5) * 1.5; });
            used[cand[0]] = 1; path.push(cand[0]);
          }
          if (path.length >= 3 && okComponents(used, n)) { paths.push(path); left -= path.length; placed = true; }
          else path.forEach(function (x) { used[x] = 0; });
        }
        if (!placed) fail = true;
      }
      if (!fail) return paths;
    }
    return null;
  }

  function generate(n) {
    for (var t = 0; t < 50; t++) {
      var paths = partition(n, SIZES[n].max);
      if (!paths) continue;
      var taken = {}, words = [], ok = true;
      var recent = {}; RZ.Store.get("fil_recent", []).forEach(function (w) { recent[w] = 1; });
      for (var p = 0; p < paths.length; p++) {
        var list = WORDS[paths[p].length];
        if (!list) { ok = false; break; }
        var w, k = 0;
        // сначала пробуем слова, которых не было в последних играх, потом — любые ещё не занятые
        do { w = list[Math.floor(Math.random() * list.length)]; k++; } while ((taken[w] || (recent[w] && k < 40)) && k < 60);
        if (taken[w]) { ok = false; break; }
        taken[w] = 1;
        words.push({ w: w, cells: paths[p] });
      }
      if (!ok) continue;
      var grid = new Array(n * n);
      words.forEach(function (o) { o.cells.forEach(function (c, i) { grid[c] = o.w[i]; }); });
      var hist = RZ.Store.get("fil_recent", []).concat(words.map(function (o) { return o.w; }));
      RZ.Store.set("fil_recent", hist.slice(-600)); // помним последние 600 слов, чтобы они не повторялись
      return { n: n, grid: grid, words: words, found: words.map(function () { return false; }), hints: [] };
    }
    return null;
  }

  /* ---------- Отрисовка ---------- */
  var owner = []; // клетка -> индекс найденного слова
  function remaining() {
    return S.words.filter(function (w, i) { return !S.found[i]; });
  }
  var bonus = RZ.reward?.($("fgrid"), "Показать целое слово", function () {
    var word = remaining()[0];
    if (!word) return;
    sel = word.cells.slice();
    paintSel();
    check(true);
    RZ.toast("Найдено слово «" + word.w + "»");
  });
  function render() {
    if (bonus) bonus.hidden = !remaining().length;
    var g = $("fgrid");
    g.style.setProperty("--n", S.n);
    g.innerHTML = "";
    owner = new Array(S.n * S.n);
    S.words.forEach(function (o, wi) { if (S.found[wi]) o.cells.forEach(function (c) { owner[c] = wi; }); });
    for (var i = 0; i < S.n * S.n; i++) {
      var d = document.createElement("div");
      d.className = "fc";
      d.setAttribute("data-i", i);
      d.textContent = S.grid[i];
      if (owner[i] !== undefined) d.classList.add("f" + (owner[i] % COLORS), "done");
      if (S.hints.indexOf(i) >= 0 && owner[i] === undefined) d.classList.add("hint");
      g.appendChild(d);
    }
    var cnt = S.found.filter(Boolean).length;
    $("fcount").textContent = "Найдено: " + cnt + " из " + S.words.length;
    $("fscore").textContent = "Очки: " + window.RZTop.localStats("filvord").score;
    var list = $("flist"); list.innerHTML = "";
    S.words.forEach(function (o, wi) {
      var li = document.createElement("li");
      if (S.found[wi]) { li.textContent = o.w; li.className = "f" + (wi % COLORS); }
      else { li.textContent = o.w.length + " " + RZ.plural(o.w.length, "буква", "буквы", "букв"); li.className = "unk"; }
      list.appendChild(li);
    });
    document.querySelectorAll("#sizeTabs button").forEach(function (b) { b.classList.toggle("active", +b.getAttribute("data-n") === S.n); });
    paintSel();
  }
  function cellEl(i) { return $("fgrid").children[i]; }
  function paintSel() {
    var kids = $("fgrid").children;
    for (var i = 0; i < kids.length; i++) kids[i].classList.remove("sel");
    sel.forEach(function (i) { cellEl(i).classList.add("sel"); });
    $("fsel").textContent = sel.length ? sel.map(function (i) { return S.grid[i]; }).join("") : " ";
  }
  function save() { RZ.Store.set("filvord_" + S.n, S); RZ.Store.set("filvord_n", S.n); }

  /* ---------- Выделение ---------- */
  var sel = [], dragging = false, moved = false;
  function adjacent(a, b) { return neighbors(a, S.n).indexOf(b) >= 0; }
  function canUse(i) { return owner[i] === undefined; }
  function extend(i) {
    if (!canUse(i)) return;
    var k = sel.indexOf(i);
    if (k >= 0) { if (k === sel.length - 2) { sel.pop(); paintSel(); } return; }
    if (!sel.length || adjacent(sel[sel.length - 1], i)) { sel.push(i); paintSel(); }
  }
  function check(final) {
    var word = sel.map(function (i) { return S.grid[i]; }).join("");
    for (var wi = 0; wi < S.words.length; wi++) {
      if (S.found[wi]) continue;
      var o = S.words[wi];
      if (o.w === word && o.cells.length === sel.length && o.cells.every(function (c) { return sel.indexOf(c) >= 0; })) {
        S.found[wi] = true; sel = []; save(); render();
        RZ.toast("«" + o.w + "»");
        if (S.found.every(Boolean)) win();
        return true;
      }
    }
    if (final) {
      if (sel.length >= 3) { var g = $("fgrid"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake"); }
      sel = []; paintSel();
    }
    return false;
  }
  function idxFromPoint(x, y) {
    var el = document.elementFromPoint(x, y);
    el = el && el.closest ? el.closest(".fc") : null;
    return el ? +el.getAttribute("data-i") : -1;
  }
  function bindGrid() {
    var g = $("fgrid");
    g.addEventListener("pointerdown", function (e) {
      var i = idxFromPoint(e.clientX, e.clientY); if (i < 0 || !canUse(i)) return;
      e.preventDefault();
      dragging = true; moved = false;
      // режим касаний: продолжаем выделение, если клетка соседняя
      if (sel.length && (adjacent(sel[sel.length - 1], i) || sel.indexOf(i) >= 0)) extend(i);
      else { sel = [i]; paintSel(); }
      try { g.setPointerCapture(e.pointerId); } catch (err) {}
    });
    g.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var i = idxFromPoint(e.clientX, e.clientY);
      if (i < 0 || i === sel[sel.length - 1]) return;
      moved = true; extend(i);
    });
    function up() {
      if (!dragging) return;
      dragging = false;
      if (moved) check(true); else check(false);
    }
    g.addEventListener("pointerup", up);
    g.addEventListener("pointercancel", function () { dragging = false; });
  }

  function win() {
    var pts = Math.max(1, SIZES[S.n].pts - S.hints.length);
    window.RZTop.local("filvord", pts);
    RZ.goal("filvord_win");
    S.done = true; save();
    $("winText").innerHTML = "<p>Все " + S.words.length + " слов найдены!</p><p>+" + pts + " " + RZ.plural(pts, "очко", "очка", "очков") + "</p>";
    setTimeout(function () { RZ.openModal("winModal"); }, 350);
  }
  function hint() {
    var free = [];
    S.words.forEach(function (o, wi) { if (!S.found[wi] && S.hints.indexOf(o.cells[0]) < 0) free.push(o.cells[0]); });
    if (!free.length) { RZ.toast("Первые буквы всех слов уже подсвечены"); return; }
    S.hints.push(free[Math.floor(Math.random() * free.length)]);
    save(); render();
    RZ.toast("Подсвечена первая буква одного слова");
  }
  function start(n, fresh) {
    var st = fresh ? null : RZ.Store.get("filvord_" + n, null);
    if (!st || st.done || !st.grid) st = generate(n);
    S = st; sel = []; save(); render();
  }

  document.addEventListener("DOMContentLoaded", function () {
    bindGrid();
    document.querySelectorAll("#sizeTabs button").forEach(function (b) {
      b.onclick = function () { start(+b.getAttribute("data-n"), false); };
    });
    if (bonus) $("hintBtn").hidden = true;
    else $("hintBtn").onclick = hint;
    $("newBtn").onclick = function () { start(S.n, true); };
    $("clearSel").onclick = function () { sel = []; paintSel(); };
    $("againBtn").onclick = function () { RZ.closeModal("winModal"); start(S.n, true); };
    $("shareBtn").onclick = function () {
      RZ.copyText("Я прошёл филворд " + S.n + "×" + S.n + " на «Разминке ума». Попробуй и ты: https://razminka.fun/filvord/");
    };
    var n = +RZ.Store.get("filvord_n", 5); if (!SIZES[n]) n = 5;
    start(n, false);
  });
})();
