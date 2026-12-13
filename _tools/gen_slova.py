#!/usr/bin/env python3
"""Генерирует SEO-страницы /slova/... из data/slova.txt.
Запуск из корня репозитория: python3 _tools/gen_slova.py
Шаблон (шапка, подвал, счётчики) берётся из about/index.html."""
import json, re, shutil, pathlib, html
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = "https://razminka.fun"
LENGTHS = range(3, 11)          # страницы «слова из N букв»
LETTER_LENGTHS = range(4, 9)    # страницы «слова из N букв на букву X»
MIN_WORDS = 15                  # меньше слов — страницу не делаем
TR = dict(zip("абвгдежзийклмнопрстуфхцчшщэюя",
  ["a","b","v","g","d","e","zh","z","i","y","k","l","m","n","o","p","r","s","t","u","f","h","ts","ch","sh","sch","eh","yu","ya"]))

FILTER_PAGES = {
    "/slova/6-bukv/2-bukva-r/": (2, "Р"),
    "/slova/6-bukv/3-bukva-r/": (3, "Р"),
    "/slova/6-bukv/2-bukva-e/": (2, "Е"),
}

def word_filter(position, letter):
    cells = []
    for index in range(1, 7):
        fixed = f' value="{letter}" readonly' if index == position else ""
        cells.append(
            f'              <input data-letter type="text" aria-label="Буква {index}" '
            f'autocomplete="off" spellcheck="false"{fixed}>'
        )
    inputs = "\n".join(cells)
    return f"""        <section class="word-filter" data-word-filter aria-labelledby="word-filter-title" hidden>
          <h2 id="word-filter-title">Подбор по буквам</h2>
          <form autocomplete="off">
            <fieldset>
              <legend>Известные буквы по порядку</legend>
              <div class="word-filter__cells">
{inputs}
              </div>
            </fieldset>
            <div class="word-filter__required">
              <label for="word-filter-required">Содержит буквы</label>
              <input id="word-filter-required" data-required type="text" maxlength="24"
                     placeholder="Например, с, о" spellcheck="false">
            </div>
            <div class="word-filter__actions">
              <button type="reset">Сбросить</button>
              <a href="/slova-iz-slova/" data-play>Играть в «Слова из слова»</a>
            </div>
          </form>
          <p data-status role="status" aria-live="polite"></p>
          <ul data-results aria-label="Подходящие слова" tabindex="-1"></ul>
          <button type="button" data-show-all hidden>Показать все совпадения</button>
        </section>
"""

def plural(n, a, b, c):
    n = abs(n) % 100; n1 = n % 10
    if 10 < n < 20: return c
    if n1 == 1: return a
    if 2 <= n1 <= 4: return b
    return c

words = open(ROOT / "data/slova.txt", encoding="utf-8").read().split()
words = [w for w in words if re.fullmatch(r"[а-я]+", w)]
rank = {w: i for i, w in enumerate(words)}
bylen = defaultdict(list)
for w in words: bylen[len(w)].append(w)

tpl = (ROOT / "about/index.html").read_text(encoding="utf-8")
head_end = tpl.index("<main>")
foot_start = tpl.index("</main>")
HEAD = tpl[:head_end]
FOOT = tpl[foot_start:]
FOOT = re.sub(r'<script src="/js/dict\.js[^<]*</script><script src="/js/helper\.js[^<]*</script>', "", FOOT)
HEAD = HEAD.replace(' aria-current="page"', "")
HEAD = re.sub(r'<script type="application/ld\+json">.*?</script>\n', "", HEAD, flags=re.S)

def page(path, title, desc, h1, body, crumbs):
    h = HEAD
    foot = FOOT
    if path in FILTER_PAGES:
        body = word_filter(*FILTER_PAGES[path]) + body
        h = h.replace("</head>", '<link rel="stylesheet" href="/css/word-filter.css?v=1">\n</head>', 1)
        foot = foot.replace("</body>", '<script defer src="/js/word-filter.js?v=1"></script>\n</body>', 1)
    url = D + path
    h = re.sub(r"<title>[^<]*</title>", f"<title>{html.escape(title)}</title>", h)
    for k in ('name="description"', 'property="og:description"'):
        h = re.sub(rf'<meta {k} content="[^"]*">', f'<meta {k} content="{html.escape(desc)}">', h)
    h = re.sub(r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{html.escape(title)}">', h)
    h = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{url}">', h)
    h = re.sub(r'<meta property="og:url" content="[^"]*">', f'<meta property="og:url" content="{url}">', h)
    items = [{"@type": "ListItem", "position": i + 1, "name": n, "item": D + u} for i, (u, n) in enumerate(crumbs)]
    ld = '<script type="application/ld+json">' + json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": items}, ensure_ascii=False) + "</script>\n"
    h = h.replace("<!-- Yandex Autoplacement", ld + "<!-- Yandex Autoplacement", 1)
    bc = " › ".join(f'<a href="{u}">{html.escape(n)}</a>' for u, n in crumbs[:-1]) + f" › <span>{html.escape(crumbs[-1][1])}</span>"
    main = f"""<main>
  <div class="wrap">
    <div class="ad-slot" data-ad="top"></div>
    <div class="layout">
      <div>
        <nav class="crumbs" aria-label="Навигация">{bc}</nav>
        <div class="game-head"><h1>{html.escape(h1)}</h1></div>
{body}
        <div class="ad-slot" data-ad="bottom"></div>
      </div>
      <aside class="side"><div class="ad-slot" data-ad="side"></div></aside>
    </div>
  </div>
"""
    out = ROOT / path.strip("/") / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(h + main + foot, encoding="utf-8")
    return path

def chips(ws):
    return '<div class="wl-top">' + "".join(f"<span>{w}</span>" for w in ws) + "</div>"

def wlist(ws):
    return '<ul class="wl">' + "".join(f"<li>{w}</li>" for w in ws) + "</ul>"

def letters_nav(n, cur=None):
    out = []
    for ch, slug in TR.items():
        cnt = sum(1 for w in bylen[n] if w[0] == ch)
        if n in LETTER_LENGTHS and cnt >= MIN_WORDS:
            cls = ' aria-current="page"' if ch == cur else ""
            out.append(f'<a href="/slova/{n}-bukv/na-{slug}/"{cls}>{ch.upper()}</a>')
    return '<nav class="wl-letters" aria-label="Первая буква">' + "".join(out) + "</nav>" if out else ""

POS_LENGTHS = (5, 6)           # страницы «слова из N букв, где K-я буква X» (K от 2 до N)
ORD = {2: "вторая", 3: "третья", 4: "четвёртая", 5: "пятая", 6: "шестая"}

def pos_words(n, k, ch):
    return [w for w in bylen[n] if w[k - 1] == ch]

def pos_title(n, k, U):
    return f"Слова из {n} букв, которые заканчиваются на {U}" if k == n else f"Слова из {n} букв, где {ORD[k]} буква {U}"

def pos_nav(n, cur=None):
    if n not in POS_LENGTHS: return ""
    rows = []
    for k in range(2, n + 1):
        links = []
        for ch, slug in TR.items():
            if len(pos_words(n, k, ch)) >= MIN_WORDS:
                cls = ' aria-current="page"' if cur == (k, ch) else ""
                links.append(f'<a href="/slova/{n}-bukv/{k}-bukva-{slug}/"{cls}>{ch.upper()}</a>')
        label = "Последняя буква" if k == n else f"{k}-я буква"
        rows.append(f'<p class="wl-pos-label">{label}</p><nav class="wl-letters" aria-label="{label}">' + "".join(links) + "</nav>")
    return "".join(rows)

def len_nav(cur=None):
    return '<nav class="wl-letters wl-lens" aria-label="Длина слова">' + "".join(
        f'<a href="/slova/{n}-bukv/"' + (' aria-current="page"' if n == cur else "") + f">{n}</a>" for n in LENGTHS) + "</nav>"

def helper_block(n, first=None):
    return ('<p class="hint-text">Проверьте словарный запас в играх: <a href="/5-bukv/">«Угадай слово из 5 букв»</a>, '
            '<a href="/slova-iz-slova/">«Слова из слова»</a> и <a href="/filvord/">филворд</a>.</p>')

paths = []
HOME = ("/", "Разминка ума"); HUB = ("/slova/", "Слова по количеству букв")

# --- хаб ---
rows = "".join(f'<li><a href="/slova/{n}-bukv/">Слова из {n} букв</a> — {len(bylen[n])} {plural(len(bylen[n]),"слово","слова","слов")}</li>' for n in LENGTHS)
body = f"""        <section class="article prose">
          <p>Списки русских существительных в начальной форме, сгруппированные по количеству букв и по первой букве. Пригодятся для игры «5 букв», сканвордов, кроссвордов и игр в слова.</p>
          <ul>{rows}</ul>
          <p>Хотите проверить себя? Сыграйте в <a href="/5-bukv/">«Угадай слово из 5 букв»</a> или <a href="/slova-iz-slova/">«Слова из слова»</a>.</p>
        </section>"""
paths.append(page("/slova/", "Слова по количеству букв — списки существительных от 3 до 10 букв",
  "Списки русских существительных по количеству букв: слова из 3, 4, 5, 6, 7, 8, 9 и 10 букв, а также по первой букве. Для «5 букв», сканвордов и кроссвордов.",
  "Слова по количеству букв", body, [HOME, HUB]))

# --- длина ---
for n in LENGTHS:
    ws = bylen[n]; total = len(ws)
    top = ws[:40]
    show = sorted(ws[:600]) if total > 600 else sorted(ws)
    more = f" Ниже — {len(show)} самых употребительных в алфавитном порядке." if total > 600 else " Ниже — полный список в алфавитном порядке."
    lnav = letters_nav(n)
    body = f"""        {len_nav(n)}
        <section class="article prose">
          <p>В нашем словаре {total} {plural(total,"существительное","существительных","существительных")} из {n} букв в начальной форме (именительный падеж, единственное число).{more}</p>
          {"<h2>Слова из " + str(n) + " букв по первой букве</h2>" + lnav if lnav else ""}
          {"<h2>Слова из " + str(n) + " букв по букве на нужном месте</h2>" + pos_nav(n) if n in POS_LENGTHS else ""}
          <h2>Самые частые слова из {n} букв</h2>
          {chips(top)}
          <h2>Список слов из {n} букв</h2>
          {wlist(show)}
          {helper_block(n)}
          {'<p>Потренируйтесь в игре <a href="/5-bukv/">«Угадай слово из 5 букв»</a>: одно слово дня для всех и бесконечный режим.</p>' if n == 5 else '<p>Ещё игры со словами: <a href="/slova-iz-slova/">«Слова из слова»</a>, <a href="/filvord/">филворд</a>, <a href="/5-bukv/">«5 букв»</a>.</p>'}
        </section>"""
    paths.append(page(f"/slova/{n}-bukv/", f"Слова из {n} букв — список существительных",
      f"Существительные из {n} букв: {', '.join(top[:6])} и ещё {total-6}. Самые частые слова, полный список и поиск по первой букве. Для «5 букв», сканвордов и кроссвордов." if n==5 else
      f"Существительные из {n} букв: {', '.join(top[:6])} и ещё {total-6}. Самые частые слова, список и поиск по первой букве. Для сканвордов, кроссвордов и игр в слова.",
      f"Слова из {n} букв", body, [HOME, HUB, (f"/slova/{n}-bukv/", f"Слова из {n} букв")]))

# --- длина + первая буква ---
for n in LETTER_LENGTHS:
    for ch, slug in TR.items():
        ws = [w for w in bylen[n] if w[0] == ch]
        if len(ws) < MIN_WORDS: continue
        total = len(ws); U = ch.upper()
        top = ws[:24]
        body = f"""        {letters_nav(n, ch)}
        <section class="article prose">
          <p>{total} {plural(total,"существительное","существительных","существительных")} из {n} букв, которые начинаются на букву «{U}». Сначала — самые употребительные, затем полный список по алфавиту.</p>
          <h2>Самые частые слова из {n} букв на «{U}»</h2>
          {chips(top)}
          <h2>Все слова из {n} букв на букву «{U}»</h2>
          {wlist(sorted(ws))}
          {helper_block(n, ch)}
          <p>Слова другой длины на «{U}»: {" · ".join(f'<a href="/slova/{m}-bukv/na-{slug}/">из {m} букв</a>' for m in LETTER_LENGTHS if m != n and sum(1 for w in bylen[m] if w[0]==ch) >= MIN_WORDS)}. Все <a href="/slova/{n}-bukv/">слова из {n} букв</a>.</p>
          {'<p>Проверьте себя в игре <a href="/5-bukv/">«Угадай слово из 5 букв»</a>.</p>' if n == 5 else ''}
        </section>"""
        paths.append(page(f"/slova/{n}-bukv/na-{slug}/", f"Слова из {n} букв на букву {U} — список существительных",
          f"{total} {plural(total,'существительное','существительных','существительных')} из {n} букв, начинающихся на «{U}»: {', '.join(top[:5])} и другие. Частые слова и полный список по алфавиту.",
          f"Слова из {n} букв на букву «{U}»", body,
          [HOME, HUB, (f"/slova/{n}-bukv/", f"Слова из {n} букв"), (f"/slova/{n}-bukv/na-{slug}/", f"На букву {U}")]))


# --- длина + буква на позиции ---
for n in POS_LENGTHS:
    for k in range(2, n + 1):
        for ch, slug in TR.items():
            ws = pos_words(n, k, ch)
            if len(ws) < MIN_WORDS: continue
            total = len(ws); U = ch.upper(); t = pos_title(n, k, U)
            top = ws[:24]
            what = f"которые заканчиваются на «{U}»" if k == n else f"в которых {ORD[k]} буква — «{U}»"
            body = f"""        {pos_nav(n, (k, ch))}
        <section class="article prose">
          <p>{total} {plural(total,"существительное","существительных","существительных")} из {n} букв, {what}. Сначала — самые употребительные, затем полный список по алфавиту.</p>
          <h2>Самые частые</h2>
          {chips(top)}
          <h2>Все слова из {n} букв, {what}</h2>
          {wlist(sorted(ws))}
          <p>Слова из {n} букв <a href="/slova/{n}-bukv/">по первой букве и полный список</a>.</p>
          {helper_block(n)}
        </section>"""
            paths.append(page(f"/slova/{n}-bukv/{k}-bukva-{slug}/", t + " — список",
              f"{total} {plural(total,'существительное','существительных','существительных')} из {n} букв, {what}: {', '.join(top[:5])} и другие. Подсказка для игры «5 букв», сканвордов и кроссвордов.",
              t, body, [HOME, HUB, (f"/slova/{n}-bukv/", f"Слова из {n} букв"), (f"/slova/{n}-bukv/{k}-bukva-{slug}/", (f"На {U} в конце" if k == n else f"{k}-я буква {U}"))]))

(ROOT / "_tools/slova-paths.txt").write_text("\n".join(paths) + "\n", encoding="utf-8")
print(len(paths), "страниц")
