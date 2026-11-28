/* Помощник для словесных игр: «слова из букв» и поиск по маске. */
(function () {
  "use strict";
  var RZ = window.RZ, D = window.RZDict;
  var $ = function (id) { return document.getElementById(id); };
  var DICT = null;
  var LIMIT = 200;

  function lettersOnly(s) { return D.norm(s).replace(/[^а-я]/g, ""); }

  function byLetters() {
    var raw = D.norm($("hLetters").value);
    var jokers = (raw.match(/[?*]/g) || []).length;
    var letters = raw.replace(/[^а-я]/g, "");
    var minL = +$("hMin").value || 2, exact = $("hAll").checked;
    if (letters.length + jokers < 2) return { msg: "Введите хотя бы 2 буквы" };
    var pool = D.counts(letters), out = [];
    var total = letters.length + jokers;
    for (var i = 0; i < DICT.length; i++) {
      var w = DICT[i];
      if (w.length < minL || w.length > total) continue;
      if (exact && w.length !== total) continue;
      if (D.fits(w, pool, jokers)) out.push(w);
    }
    return { words: out };
  }

  function byMask() {
    var mask = D.norm($("mMask").value).replace(/\s+/g, "");
    var has = lettersOnly($("mHas").value), not = lettersOnly($("mNot").value);
    var len = +$("mLen").value || 0;
    if (!mask && !len) return { msg: "Введите маску (например: к_р_в_) или выберите длину слова" };
    var re = null;
    if (mask) {
      var src = mask.split("").map(function (ch) {
        if (ch === "*") return "[а-я]*";
        if (/[_?.\-]/.test(ch)) return "[а-я]";
        if (/[а-я]/.test(ch)) return ch;
        return "";
      }).join("");
      re = new RegExp("^" + src + "$");
    }
    var out = [];
    for (var i = 0; i < DICT.length; i++) {
      var w = DICT[i];
      if (len && w.length !== len) continue;
      if (re && !re.test(w)) continue;
      var bad = false, k;
      for (k = 0; k < not.length && !bad; k++) if (w.indexOf(not[k]) >= 0 && (!mask || mask.indexOf(not[k]) < 0)) bad = true;
      if (bad) continue;
      if (has && !D.fits(has, D.counts(w), 0)) continue;
      out.push(w);
    }
    return { words: out };
  }

  function show(res, shown) {
    var box = $("hResult");
    if (res.msg) { box.innerHTML = "<p class='hint-text'>" + res.msg + "</p>"; return; }
    var words = res.words;
    if (!words.length) { box.innerHTML = "<p class='hint-text'>Ничего не нашлось. Проверьте буквы или уберите часть условий.</p>"; return; }
    var head = "<p class='h-total'>Найдено " + words.length + " " + RZ.plural(words.length, "слово", "слова", "слов") + ". Сначала самые употребительные.</p>";
    var part = words.slice(0, shown);
    var byLen = {};
    part.forEach(function (w) { (byLen[w.length] = byLen[w.length] || []).push(w); });
    var html = Object.keys(byLen).sort(function (a, b) { return b - a; }).map(function (L) {
      return "<div class='iz-group'><b>" + L + " " + RZ.plural(+L, "буква", "буквы", "букв") + "</b>" +
        byLen[L].map(function (w) { return "<span>" + w + "</span>"; }).join("") + "</div>";
    }).join("");
    if (words.length > shown) html += "<p style='text-align:center'><button class='btn' type='button' id='hMore'>Показать ещё</button></p>";
    box.innerHTML = head + html;
    var more = $("hMore");
    if (more) more.onclick = function () { show(res, shown + LIMIT * 2); };
  }

  function run() {
    if (!DICT) return;
    var mode = $("hForm").getAttribute("data-mode");
    var res = mode === "mask" ? byMask() : byLetters();
    show(res, LIMIT);
    RZ.goal("helper_" + mode);
  }

  document.addEventListener("DOMContentLoaded", function () {
    var form = $("hForm");
    $("hResult").innerHTML = "<p class='hint-text'>Загружаю словарь…</p>";
    D.load(function (list) {
      if (!list) { $("hResult").innerHTML = "<p class='hint-text'>Не удалось загрузить словарь. Обновите страницу.</p>"; return; }
      DICT = list;
      // параметры из адреса: ?b=буквы или ?m=маска
      var q = new URLSearchParams(location.search);
      if (q.get("b") && $("hLetters")) $("hLetters").value = q.get("b");
      if (q.get("m") && $("mMask")) $("mMask").value = q.get("m");
      if (q.get("b") || q.get("m")) run();
      else $("hResult").innerHTML = "";
    });
    form.addEventListener("submit", function (e) { e.preventDefault(); run(); });
  });
})();
