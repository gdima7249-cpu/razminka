/* Разминка ума — общий код: тема, реклама, метрика, хранилище, ежедневные даты */
(function () {
  "use strict";
  var CFG = window.SITE_CONFIG || { ads: {} };

  /* ---------- Хранилище (localStorage с защитой от ошибок) ---------- */
  var Store = {
    get: function (k, def) {
      try { var v = localStorage.getItem("rz_" + k); return v === null ? def : JSON.parse(v); }
      catch (e) { return def; }
    },
    set: function (k, v) {
      try { localStorage.setItem("rz_" + k, JSON.stringify(v)); } catch (e) {}
    },
    del: function (k) { try { localStorage.removeItem("rz_" + k); } catch (e) {} }
  };

  /* ---------- Даты по Москве (ежедневные задания меняются в 00:00 МСК) ---------- */
  function moscowKey(d) {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit" }).format(d || new Date());
    } catch (e) {
      var x = new Date((d || new Date()).getTime() + 3 * 3600 * 1000);
      return x.toISOString().slice(0, 10);
    }
  }
  function shiftKey(key, days) {
    var p = key.split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
    return d.toISOString().slice(0, 10);
  }
  var EPOCH = "2026-01-01";
  function issueNumber(key) {
    var a = key.split("-").map(Number), b = EPOCH.split("-").map(Number);
    return Math.round((Date.UTC(a[0], a[1] - 1, a[2]) - Date.UTC(b[0], b[1] - 1, b[2])) / 86400000) + 1;
  }
  var MONTHS = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
  function humanDate(key) {
    var p = key.split("-").map(Number);
    return p[2] + " " + MONTHS[p[1] - 1];
  }

  /* ---------- Детерминированный генератор случайных чисел ---------- */
  function hashStr(s) {
    var h = 1779033703 ^ s.length;
    for (var i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  }
  function rng(seed) {
    var a = typeof seed === "string" ? hashStr(seed) : seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rand) {
    rand = rand || Math.random;
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ---------- Серии ежедневных побед ---------- */
  // game: "sudoku" | "slovo"
  function markDaily(game, extra) {
    var today = moscowKey();
    var s = Store.get("daily_" + game, { last: null, streak: 0, best: 0, played: 0, days: {} });
    if (s.last === today) return s;
    s.streak = (s.last === shiftKey(today, -1)) ? s.streak + 1 : 1;
    s.best = Math.max(s.best, s.streak);
    s.played += 1;
    s.last = today;
    s.days = s.days || {};
    s.days[today] = extra || true;
    // храним только последние 60 дней
    var keys = Object.keys(s.days).sort();
    while (keys.length > 60) delete s.days[keys.shift()];
    Store.set("daily_" + game, s);
    return s;
  }
  function dailyState(game) {
    var s = Store.get("daily_" + game, { last: null, streak: 0, best: 0, played: 0, days: {} });
    var today = moscowKey();
    // серия «сгорела», если вчера не играли
    if (s.last !== today && s.last !== shiftKey(today, -1)) s.streak = 0;
    s.doneToday = s.last === today;
    s.today = s.days && s.days[today];
    return s;
  }

  /* ---------- Тема ---------- */
  function applyTheme(t) {
    if (t) document.documentElement.setAttribute("data-theme", t);
    else document.documentElement.removeAttribute("data-theme");
  }
  applyTheme(Store.get("theme", null));
  function toggleTheme() {
    var cur = document.documentElement.getAttribute("data-theme");
    if (!cur) cur = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    var next = cur === "dark" ? "light" : "dark";
    applyTheme(next); Store.set("theme", next);
  }

  /* ---------- Реклама РСЯ ---------- */
  var adsLoaded = false;
  var debug = CFG.debugAds || /[?&]ads=debug/.test(location.search);
  function loadAdsScript() {
    if (adsLoaded) return;
    adsLoaded = true;
    window.yaContextCb = window.yaContextCb || [];
    var s = document.createElement("script");
    s.src = "https://yandex.ru/ads/system/context.js";
    s.async = true;
    document.head.appendChild(s);
  }
  function renderAd(el) {
    var place = el.getAttribute("data-ad");
    var blockId = (CFG.ads || {})[place];
    if (!blockId) {
      if (debug) { el.classList.add("ad-debug"); el.textContent = "Реклама РСЯ: место «" + place + "» (впишите ID блока в js/config.js)"; }
      return;
    }
    if (el.getAttribute("data-rendered")) return;
    var id = "yandex_rtb_" + blockId + "_" + place;
    var box = document.createElement("div");
    box.id = id;
    el.appendChild(box);
    el.setAttribute("data-rendered", "1");
    loadAdsScript();
    var params = { blockId: blockId, renderTo: id };
    window.yaContextCb.push(function () {
      try { window.Ya.Context.AdvManager.render(params); } catch (e) {}
    });
  }
  function initAds(root) {
    var els = (root || document).querySelectorAll(".ad-slot[data-ad]");
    for (var i = 0; i < els.length; i++) {
      // «боковой» блок не грузим на узких экранах — его там не видно
      if (els[i].getAttribute("data-ad") === "side" && window.innerWidth < 900) continue;
      // блок в окне результата грузим только когда окно открыто
      if (els[i].hasAttribute("data-lazy")) continue;
      renderAd(els[i]);
    }
  }

  /* ---------- Яндекс Метрика ---------- */
  function initMetrika() {
    var id = String(CFG.metrikaId || "").replace(/\D/g, "");
    if (!id || window.ym) return; // счётчик уже вставлен в <head> страницы
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      k = e.createElement(t); a = e.getElementsByTagName(t)[0]; k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
    })(window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
    window.ym(Number(id), "init", { clickmap: true, trackLinks: true, accurateTrackBounce: true });
  }
  function goal(name) {
    var id = String(CFG.metrikaId || "").replace(/\D/g, "");
    if (id && window.ym) try { window.ym(Number(id), "reachGoal", name); } catch (e) {}
  }


  /* ---------- Список игр: меню «Игры» и блок «Сыграйте ещё» ----------
   * Новую игру достаточно добавить сюда — она появится в меню на всех страницах. */
  var GAMES = [
    { href: "/gorod/", title: "Угадай город", icon: "📍", color: "g-blue", desc: "По расстоянию и стрелке" },
    { href: "/gorod/#hints", title: "Город по подсказкам", short: "По подсказкам", icon: "🧭", color: "g-green", desc: "Округ, население, год…", menu: false },
    { href: "/sudoku/", title: "Судоку", icon: "🔢", color: "g-yellow", desc: "Три уровня сложности" },
    { href: "/slovo/", title: "Собери слово", icon: "🔤", color: "g-red", desc: "Анаграммы по темам" },
    { href: "/slova-iz-slova/", title: "Слова из слова", icon: "🧩", color: "g-orange", desc: "Найдите все слова" },
    { href: "/5-bukv/", title: "5 букв", icon: "🟩", color: "g-teal", desc: "Слово дня за 6 попыток" },
    { href: "/filvord/", title: "Филворд", icon: "🔠", color: "g-pink", desc: "Слова змейкой в сетке" },
    { href: "/saper/", title: "Сапёр", icon: "💣", color: "g-violet", desc: "Классика, 3 поля" },
    { href: "/slova-iz-bukv/", title: "Помощник", icon: "🔍", color: "g-gray", desc: "Слова из букв и по маске", tool: true }
  ];
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function currentGame() {
    var path = location.pathname;
    for (var i = 0; i < GAMES.length; i++) if (GAMES[i].href.split("#")[0] === path) return i;
    if (path === "/po-maske/") return GAMES.length - 1; // вторая страница помощника
    return -1;
  }
  function gamesMenu() {
    var wrap = document.querySelector(".site-header .wrap");
    if (!wrap || wrap.querySelector(".games-btn")) return;
    var cur = currentGame();
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "games-btn";
    btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "gamesMenu");
    btn.innerHTML = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="1" y="1" width="6" height="6" rx="1.5"/><rect x="9" y="1" width="6" height="6" rx="1.5"/><rect x="1" y="9" width="6" height="6" rx="1.5"/><rect x="9" y="9" width="6" height="6" rx="1.5"/></svg>Игры';
    var nav = wrap.querySelector(".nav"), theme = wrap.querySelector(".theme-btn");
    wrap.insertBefore(btn, theme || null);
    var items = GAMES.filter(function (g) { return g.menu !== false; });
    var menu = document.createElement("div");
    menu.className = "games-menu"; menu.id = "gamesMenu";
    menu.innerHTML = '<div class="wrap"><div class="pn"><nav class="gl" aria-label="Все игры">' +
      items.map(function (g) {
        var on = GAMES.indexOf(g) === cur;
        return '<a href="' + g.href + '"' + (on ? ' aria-current="page"' : "") + '><span class="e ' + g.color + '">' + g.icon + '</span>' + esc(g.short || g.title) + '</a>';
      }).join("") + '<a href="/"' + (location.pathname === "/" ? ' aria-current="page"' : "") + '><span class="e g-gray">🏠</span>Главная</a></nav></div></div>';
    wrap.parentNode.appendChild(menu);
    var back = document.createElement("div"); back.className = "games-back";
    document.body.appendChild(back);
    function set(open) {
      menu.classList.toggle("open", open); back.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    }
    btn.addEventListener("click", function (e) { e.stopPropagation(); set(!menu.classList.contains("open")); });
    back.addEventListener("click", function () { set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") set(false); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
  }
  function moreGames() {
    var cur = currentGame();
    if (cur < 0) return;
    var anchor = document.querySelector('.ad-slot[data-ad="bottom"]');
    if (!anchor) return;
    // три следующие по списку игры (без текущей и без второго режима того же города)
    var list = GAMES.filter(function (g, i) { return i !== cur && !g.tool && g.href.split("#")[0] !== GAMES[cur].href.split("#")[0]; });
    var start = 0;
    for (var k = 0; k < list.length; k++) if (GAMES.indexOf(list[k]) > cur) { start = k; break; }
    var pick = [0, 1, 2].map(function (n) { return list[(start + n) % list.length]; });
    var sec = document.createElement("section");
    sec.className = "more-games";
    sec.innerHTML = '<div class="sec-head"><h2>Сыграйте ещё</h2><a href="/">Все игры →</a></div><div class="tiles">' +
      pick.map(function (g) {
        return '<a class="tile" href="' + g.href + '"><div class="tile-art ' + g.color + '">' + g.icon + '</div><div class="tile-body"><h3>' + esc(g.title) + '</h3><p>' + esc(g.desc) + '</p></div></a>';
      }).join("") + '</div>';
    anchor.parentNode.insertBefore(sec, anchor.nextSibling);
  }

  /* ---------- Плашка про cookies ---------- */
  function cookieNotice() {
    if (Store.get("cookie_ok", false)) return;
    var d = document.createElement("div");
    d.className = "cookie";
    d.innerHTML = '<p>Сайт использует cookies и сервисы Яндекса (реклама, статистика). <a href="/privacy/">Подробнее</a></p><button class="btn primary" type="button">Понятно</button>';
    d.querySelector("button").onclick = function () { Store.set("cookie_ok", true); d.remove(); };
    document.body.appendChild(d);
  }

  /* ---------- Мелочи интерфейса ---------- */
  var toastTimer;
  function toast(msg) {
    var t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }
  function copyText(text) {
    if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) {
      navigator.share({ text: text }).catch(function () {});
      return;
    }
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); toast("Скопировано — отправьте другу!"); } catch (e) { toast("Не удалось скопировать"); }
      ta.remove();
    }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast("Скопировано — отправьте другу!"); }, fallback);
    else fallback();
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
  }
  function plural(n, one, few, many) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  }
  function openModal(id) {
    var m = document.getElementById(id);
    if (!m) return;
    m.classList.add("show");
    var lazy = m.querySelectorAll(".ad-slot[data-lazy]");
    for (var i = 0; i < lazy.length; i++) renderAd(lazy[i]);
  }
  function closeModal(id) { var m = document.getElementById(id); if (m) m.classList.remove("show"); }

  window.RZ = {
    Store: Store, moscowKey: moscowKey, shiftKey: shiftKey, issueNumber: issueNumber, humanDate: humanDate,
    rng: rng, shuffle: shuffle, markDaily: markDaily, dailyState: dailyState,
    toast: toast, copyText: copyText, fmtTime: fmtTime, plural: plural,
    openModal: openModal, closeModal: closeModal, goal: goal, renderAd: renderAd, games: GAMES
  };

  document.addEventListener("DOMContentLoaded", function () {
    gamesMenu();
    moreGames();
    var tb = document.querySelector(".theme-btn");
    if (tb) tb.addEventListener("click", toggleTheme);
    document.querySelectorAll(".modal-back").forEach(function (m) {
      m.addEventListener("click", function (e) { if (e.target === m) m.classList.remove("show"); });
    });
    var y = document.getElementById("year"); if (y) y.textContent = new Date().getFullYear();
    initAds();
    initMetrika();
    cookieNotice();
  });
})();
