/* Топ игроков: отправка результатов на api/top.php и показ таблицы.
 * Если PHP на хостинге нет (или сайт открыт через python http.server), общий рейтинг
 * недоступен — тогда показываем только личную статистику из браузера. */
(function () {
  "use strict";
  var RZ = window.RZ;
  var CFG = (window.SITE_CONFIG || {}).leaderboard || {};
  var URL_API = CFG.url || "/api/top.php";
  var ENABLED = CFG.enabled !== false;
  var MODES = { all: "Все игры", map: "Город по карте", hints: "Город по подсказкам", sudoku: "Судоку", slovo: "Слова", saper: "Сапёр", iz: "Слова из слова", five: "5 букв", filvord: "Филворд" };

  function player() {
    var p = RZ.Store.get("player", null);
    if (!p || !p.pid) {
      var a = new Uint8Array(12);
      (window.crypto || window.msCrypto).getRandomValues(a);
      p = { pid: Array.prototype.map.call(a, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""), name: "" };
      RZ.Store.set("player", p);
    }
    return p;
  }
  function setName(n) { var p = player(); p.name = n; RZ.Store.set("player", p); }
  function validName(n) { return /^[\p{L}\p{N} _.\-]{2,20}$/u.test(n); }

  // личная статистика (всегда, даже без сервера)
  function local(mode, points) {
    var s = RZ.Store.get("top_local", {});
    var m = s[mode] || { score: 0, games: 0, best: 0, streak: 0 };
    m.score += points; m.games++;
    m.streak = points > 0 ? m.streak + 1 : 0;
    m.best = Math.max(m.best, m.streak);
    s[mode] = m; RZ.Store.set("top_local", s);
    return m;
  }
  function localStats(mode) { return (RZ.Store.get("top_local", {})[mode]) || { score: 0, games: 0, best: 0, streak: 0 }; }

  var ERR = {
    name_taken: "Это имя уже занято другим игроком — выберите другое",
    bad_name: "Имя: от 2 до 20 букв или цифр",
    too_fast: "Слишком часто — результат не записан",
    day_cap: "Достигнут дневной лимит очков для рейтинга"
  };
  // очередь отправки (если имя ещё не задано — копим очки и отправим позже по одному раунду)
  function submit(mode, points, cb) {
    cb = cb || function () {};
    var p = player();
    if (!ENABLED) return cb({ offline: true });
    if (!p.name) {
      var q = RZ.Store.get("top_pending", []); q.push({ mode: mode, points: points }); RZ.Store.set("top_pending", q.slice(-30));
      return cb({ needName: true });
    }
    send(mode, points, cb);
  }
  function send(mode, points, cb) {
    var p = player();
    fetch(URL_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pid: p.pid, name: p.name, mode: mode, points: points }) })
      .then(function (r) { return r.json().catch(function () { return { error: "offline" }; }).then(function (j) { j.status = r.status; return j; }); })
      .then(function (j) {
        if (j.ok) cb({ ok: true, me: j.me });
        else if (j.status === 404 || j.status === 501 || j.error === "offline") cb({ offline: true });
        else cb({ error: j.error, message: ERR[j.error] || "Не удалось записать результат" });
      })
      .catch(function () { cb({ offline: true }); });
  }
  // после ввода имени отправляем накопленные раунды (по одному с паузой — сервер ограничивает частоту)
  function flushPending(cb) {
    var q = RZ.Store.get("top_pending", []);
    if (!q.length) return cb && cb({ ok: true });
    // объединяем по режиму, но не больше максимума за раунд — отправляем лучший результат
    var item = q.reduce(function (a, b) { return b.points > a.points ? b : a; });
    RZ.Store.set("top_pending", []);
    send(item.mode, item.points, cb || function () {});
  }
  function load(mode, period, cb) {
    if (!ENABLED) return cb({ offline: true });
    fetch(URL_API + "?mode=" + encodeURIComponent(mode) + "&period=" + period + "&pid=" + player().pid)
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { if (!j.top) throw 0; cb(j); })
      .catch(function () { cb({ offline: true }); });
  }

  /* Небольшая форма имени: вставляется в любой контейнер */
  function nameForm(container, onSaved) {
    var p = player();
    container.innerHTML =
      '<form class="name-form"><label>Ваше имя в топе игроков</label><div class="city-row">' +
      '<input maxlength="20" placeholder="Например: Знаток_Урала" value="' + (p.name || "").replace(/"/g, "&quot;") + '">' +
      '<button class="btn primary" type="submit">Сохранить</button></div><small class="name-msg"></small></form>';
    var f = container.querySelector("form"), inp = f.querySelector("input"), msg = f.querySelector(".name-msg");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var n = inp.value.trim().replace(/\s+/g, " ");
      if (!validName(n)) { msg.textContent = ERR.bad_name; return; }
      var old = player().name;
      setName(n);
      msg.textContent = "Сохраняем…";
      flushPending(function (r) {
        if (r.error === "name_taken") { setName(old); msg.textContent = r.message; return; }
        msg.textContent = r.offline ? "Имя сохранено. Общий рейтинг заработает на хостинге с PHP." : "Готово! Ваше имя: " + n;
        if (onSaved) onSaved(n);
      });
    });
  }

  /* Отправить результат и показать сообщение в окне результата (#topMsg / #nameBox) */
  function report(mode, points) {
    if (!ENABLED) return "";
    var msgHtml = "<div id='topMsg' class='top-msg'></div><div id='nameBox'></div>";
    setTimeout(function () { submit(mode, points, function (r) {
      var box = document.getElementById("topMsg"), nb = document.getElementById("nameBox"); if (!box) return;
      if (r.ok && r.me) box.innerHTML = "🏆 Ваше место в <a href='/top/'>топе недели</a>: <b>" + r.me.rank + "</b> (" + r.me.score + " очк.)";
      else if (r.needName) { box.textContent = "Чтобы попасть в топ игроков, укажите имя:"; nameForm(nb, function () { box.innerHTML = "Имя сохранено. <a href='/top/'>Топ игроков</a>"; nb.innerHTML = ""; }); }
      else if (r.offline) box.innerHTML = "<small>Общий топ игроков заработает, когда сайт будет на хостинге с PHP. <a href='/top/'>Моя статистика</a></small>";
      else if (r.message) { box.textContent = r.message; if (r.error === "name_taken") nameForm(nb); }
    }); }, 0);
    return msgHtml;
  }

  window.RZTop = { report: report, MODES: MODES, player: player, setName: setName, submit: submit, load: load, local: local, localStats: localStats, nameForm: nameForm };
})();
