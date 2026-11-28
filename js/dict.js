/* Загрузка словаря существительных (/data/slova.txt, слова через пробел, от частых к редким).
 * Источник: OpenCorpora, CC BY-SA 3.0. */
(function () {
  "use strict";
  var list = null, rank = null, waiting = [];
  function load(cb) {
    if (list) return cb(list, rank);
    waiting.push(cb);
    if (waiting.length > 1) return;
    fetch("/data/slova.txt?v=1").then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.text();
    }).then(function (t) {
      list = t.trim().split(" ");
      rank = Object.create(null);
      for (var i = 0; i < list.length; i++) rank[list[i]] = i;
      waiting.forEach(function (f) { f(list, rank); }); waiting = [];
    }).catch(function () {
      waiting.forEach(function (f) { f(null, null); }); waiting = [];
    });
  }
  function counts(w) {
    var c = Object.create(null);
    for (var i = 0; i < w.length; i++) c[w[i]] = (c[w[i]] || 0) + 1;
    return c;
  }
  // можно ли составить слово w из букв (с учётом количества, «?» — любая буква)
  function fits(w, pool, jokers) {
    var used = Object.create(null), miss = 0;
    for (var i = 0; i < w.length; i++) {
      var ch = w[i]; used[ch] = (used[ch] || 0) + 1;
      if (used[ch] > (pool[ch] || 0)) { miss++; if (miss > (jokers || 0)) return false; }
    }
    return true;
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/ё/g, "е"); }
  window.RZDict = { load: load, counts: counts, fits: fits, norm: norm };
})();
