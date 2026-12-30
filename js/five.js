/* «Слово из 5 букв»: угадать существительное за 6 попыток. Режимы: слово дня и бесконечный. */
(function () {
  "use strict";
  var RZ = window.RZ;
  var ANSWERS = (window.FIVE_ANSWERS || "").split(" ");
  var VALID = {};
  (window.FIVE_VALID || "").split(" ").forEach(function (w) { VALID[w] = 1; });
  ANSWERS.forEach(function (w) { VALID[w] = 1; });
  var ROWS = 6, LEN = 5;
  var KB = ["йцукенгшщзхъ", "фывапролджэ", "ячсмитьбю"];
  var $ = function (id) { return document.getElementById(id); };

  var mode = location.hash === "#endless" ? "endless" : "daily";
  var S; // { mode, key, answer, guesses:[], done, won }

  function dailyAnswer(key) {
    // порядок слов перемешан один раз фиксированным зерном, дальше — по номеру дня
    var order = RZ.shuffle(ANSWERS.slice(), RZ.rng("five-order-v1"));
    return order[(RZ.issueNumber(key) - 1 + order.length * 10) % order.length];
  }
  function newEndless() {
    var recent = RZ.Store.get("five_recent", []);
    var w, n = 0;
    do { w = ANSWERS[Math.floor(Math.random() * ANSWERS.length)]; n++; } while (recent.indexOf(w) >= 0 && n < 50);
    recent.push(w); if (recent.length > 200) recent.shift();
    RZ.Store.set("five_recent", recent);
    return { mode: "endless", answer: w, guesses: [], done: false, won: false };
  }
  function load() {
    if (mode === "daily") {
      var key = RZ.moscowKey();
      var st = RZ.Store.get("five_daily", null);
      S = (st && st.key === key) ? st : { mode: "daily", key: key, answer: dailyAnswer(key), guesses: [], done: false, won: false };
    } else {
      S = RZ.Store.get("five_endless", null);
      if (!S || S.done) S = newEndless();
    }
    cur = "";
    save(); render();
  }
  function save() { RZ.Store.set(S.mode === "daily" ? "five_daily" : "five_endless", S); }

  // оценка попытки с учётом повторяющихся букв
  function score(guess, answer) {
    var res = [], left = {}, i;
    for (i = 0; i < LEN; i++) {
      if (guess[i] === answer[i]) res[i] = "ok";
      else left[answer[i]] = (left[answer[i]] || 0) + 1;
    }
    for (i = 0; i < LEN; i++) {
      if (res[i]) continue;
      if (left[guess[i]]) { res[i] = "in"; left[guess[i]]--; } else res[i] = "no";
    }
    return res;
  }

  var cur = "";
  var hintButton, pendingHint, hintRequest = 0;

  function hiddenPosition() {
    for (var i = 0; i < LEN; i++) {
      if (!S.guesses.some(function (guess) { return guess[i] === S.answer[i]; })) return i;
    }
    return -1;
  }

  function setupHint() {
    if (!window.RZ_APP || !window.RZAndroid || !RZAndroid.showHintAd) return;
    hintButton = document.createElement("button");
    hintButton.type = "button";
    hintButton.className = "btn";
    $("board").insertAdjacentElement("afterend", hintButton);
    hintButton.onclick = function () {
      if (pendingHint || S.done || S.hint || hiddenPosition() < 0) return;
      pendingHint = { id: ++hintRequest, game: S };
      render();
      RZAndroid.showHintAd(pendingHint.id);
    };
    window.rzHintResult = function (id, result) {
      if (!pendingHint || pendingHint.id !== id) return;
      var game = pendingHint.game;
      pendingHint = null;
      if (game === S && !S.done && result === "rewarded") {
        var position = hiddenPosition();
        if (position >= 0) {
          S.hint = "Буква №" + (position + 1) + " — " + S.answer[position].toUpperCase();
          save();
        }
      } else if (result === "unavailable") {
        RZ.toast("Реклама недоступна. Попробуйте позже");
      } else if (result === "closed") {
        RZ.toast("Чтобы получить букву, досмотрите рекламу");
      }
      render();
    };
  }

  function render() {
    if (hintButton) {
      $("modeDaily").disabled = $("modeEndless").disabled = !!pendingHint;
      hintButton.hidden = S.done || (!S.hint && hiddenPosition() < 0);
      hintButton.disabled = !!pendingHint || !!S.hint;
      hintButton.textContent = S.hint || (pendingHint ? "Загружаем рекламу…" : "Открыть букву за просмотр рекламы");
    }
    var board = $("board"); board.innerHTML = "";
    for (var r = 0; r < ROWS; r++) {
      var row = document.createElement("div"); row.className = "five-row";
      var g = S.guesses[r], sc = g ? score(g, S.answer) : null;
      for (var c = 0; c < LEN; c++) {
        var cell = document.createElement("div"); cell.className = "five-cell";
        var ch = g ? g[c] : (r === S.guesses.length && !S.done ? (cur[c] || "") : "");
        cell.textContent = ch;
        if (sc) cell.classList.add(sc[c]);
        else if (ch) cell.classList.add("typed");
        row.appendChild(cell);
      }
      board.appendChild(row);
    }
    // раскраска клавиатуры
    var best = {};
    S.guesses.forEach(function (g) {
      var sc = score(g, S.answer);
      for (var i = 0; i < LEN; i++) {
        var p = { ok: 3, "in": 2, no: 1 }[sc[i]];
        if (!best[g[i]] || best[g[i]] < p) best[g[i]] = p;
      }
    });
    document.querySelectorAll("#kb button[data-k]").forEach(function (b) {
      var k = b.getAttribute("data-k");
      b.className = best[k] === 3 ? "ok" : best[k] === 2 ? "in" : best[k] === 1 ? "no" : "";
    });
    $("modeDaily").classList.toggle("active", mode === "daily");
    $("modeEndless").classList.toggle("active", mode === "endless");
    var st = RZ.dailyState("five");
    $("info").textContent = mode === "daily"
      ? "Слово дня · " + RZ.humanDate(RZ.moscowKey()) + (st.streak ? " · серия " + st.streak : "")
      : "Бесконечный режим · очки: " + window.RZTop.localStats("five").score;
    $("after").style.display = S.done ? "" : "none";
    if (S.done) {
      $("afterText").innerHTML = (S.won ? "Угадано! " : "Не угадано. ") + "Слово: <b>" + S.answer + "</b>";
      $("nextBtn").textContent = mode === "daily" ? "Играть дальше в бесконечном режиме" : "Следующее слово";
    }
  }
  function shake() {
    var row = $("board").children[S.guesses.length];
    if (!row) return;
    row.classList.remove("shake"); void row.offsetWidth; row.classList.add("shake");
  }
  function press(k) {
    if (S.done || pendingHint) return;
    if (k === "enter") return submit();
    if (k === "back") { cur = cur.slice(0, -1); return render(); }
    if (cur.length < LEN && /^[а-я]$/.test(k)) { cur += k; render(); }
  }
  function submit() {
    if (cur.length < LEN) { RZ.toast("Нужно 5 букв"); return shake(); }
    if (!VALID[cur]) { RZ.toast("Такого слова нет в словаре"); return shake(); }
    S.guesses.push(cur);
    var won = cur === S.answer;
    cur = "";
    if (won || S.guesses.length >= ROWS) finish(won);
    save(); render();
  }
  function finish(won) {
    S.done = true; S.won = won;
    var pts = won ? ROWS + 1 - S.guesses.length : 0;
    window.RZTop.local("five", pts);
    if (S.mode === "daily") RZ.markDaily("five", { won: won, tries: S.guesses.length });
    RZ.goal("five_" + (won ? "win" : "lose"));
    setTimeout(function () {
      $("winTitle").textContent = won ? "Угадано!" : "В этот раз не вышло";
      $("winText").innerHTML = "<p>Слово: <b style='text-transform:uppercase'>" + S.answer + "</b></p>" +
        "<p>" + (won ? "С " + S.guesses.length + "-й попытки · +" + pts + " " + RZ.plural(pts, "очко", "очка", "очков") : "Попробуйте следующее слово") + "</p>";
      RZ.openModal("winModal");
    }, 300);
  }
  function shareText() {
    var head = S.mode === "daily" ? "Слово дня " + RZ.humanDate(S.key) : "Слово из 5 букв";
    var lines = S.guesses.map(function (g) {
      return score(g, S.answer).map(function (x) { return x === "ok" ? "🟩" : x === "in" ? "🟨" : "⬜"; }).join("");
    });
    return head + " — " + (S.won ? S.guesses.length : "X") + "/6\n" + lines.join("\n") + "\nhttps://razminka.fun/5-bukv/";
  }

  document.addEventListener("DOMContentLoaded", function () {
    var kb = $("kb");
    KB.forEach(function (line, i) {
      var row = document.createElement("div"); row.className = "kb-row";
      if (i === 2) row.innerHTML = '<button type="button" class="wide" data-act="enter">Ввод</button>';
      line.split("").forEach(function (ch) {
        var b = document.createElement("button"); b.type = "button"; b.textContent = ch; b.setAttribute("data-k", ch);
        row.appendChild(b);
      });
      if (i === 2) row.insertAdjacentHTML("beforeend", '<button type="button" class="wide" data-act="back" aria-label="Стереть">⌫</button>');
      kb.appendChild(row);
    });
    kb.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      press(b.getAttribute("data-k") || b.getAttribute("data-act"));
    });
    document.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector(".modal-back.show")) return;
      var k = e.key.toLowerCase().replace("ё", "е");
      if (k === "enter") { e.preventDefault(); press("enter"); }
      else if (k === "backspace") press("back");
      else if (/^[а-я]$/.test(k)) press(k);
    });
    $("modeDaily").onclick = function () { if (pendingHint) return; mode = "daily"; history.replaceState(null, "", "#daily"); load(); };
    $("modeEndless").onclick = function () { if (pendingHint) return; mode = "endless"; history.replaceState(null, "", "#endless"); load(); };
    function next() {
      RZ.closeModal("winModal");
      if (mode === "daily") { mode = "endless"; history.replaceState(null, "", "#endless"); }
      else RZ.Store.set("five_endless", null);
      load();
    }
    $("nextBtn").onclick = next;
    $("againBtn").onclick = next;
    $("shareBtn").onclick = function () { RZ.copyText(shareText()); };
    setupHint();
    load();
  });
})();
