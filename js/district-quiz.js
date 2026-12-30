(() => {
  "use strict";

  const ROUND_LENGTH = 10;

  function buildRound(cities, random, shuffle) {
    const counts = new Map();
    for (const [name] of cities) counts.set(name, (counts.get(name) || 0) + 1);
    const eligible = cities.filter(city => city[5] && city[2] && counts.get(city[0]) === 1);
    const districts = [...new Set(eligible.map(city => city[2]))];
    if (districts.length < 4 || eligible.length < ROUND_LENGTH) return [];

    const ordered = shuffle(eligible.slice(), random);
    const samples = districts.map(district => ordered.find(city => city[2] === district));
    const citiesInRound = samples.concat(ordered.filter(city => !samples.includes(city))).slice(0, ROUND_LENGTH);

    return shuffle(citiesInRound, random).map(([name, region, district]) => {
      const alternatives = shuffle(districts.filter(item => item !== district), random).slice(0, 3);
      return { name, region, district, options: shuffle([district, ...alternatives], random) };
    });
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { buildRound };
  if (typeof document === "undefined") return;

  const quiz = document.querySelector("[data-district-quiz]");
  const { RZ, CITIES } = window;
  if (!quiz || !RZ || !Array.isArray(CITIES)) return;

  const start = quiz.querySelector("[data-start]");
  const question = quiz.querySelector("[data-question]");
  const controls = quiz.querySelector("[data-answers]");
  const progress = quiz.querySelector("[data-progress]");
  const city = quiz.querySelector("[data-city]");
  const feedback = quiz.querySelector("[data-feedback]");
  const next = quiz.querySelector("[data-next]");
  const result = quiz.querySelector("[data-result]");
  const score = quiz.querySelector("[data-score]");
  const restart = quiz.querySelector("[data-restart]");
  const share = quiz.querySelector("[data-share]");
  const path = location.pathname.endsWith("/") ? location.pathname : location.pathname + "/";
  const initialSeed = location.hash.match(/^#quiz=v1-([a-f0-9]{8})$/)?.[1];

  let seed;
  let round;
  let index;
  let correct;
  let answered;
  let choice;
  let usedHint;

  function saveRound() {
    if (window.RZ_APP) RZ.Store.set("district_round", {seed, index, correct, choice, usedHint});
  }

  function revealHint() {
    const wrong = [...controls.children].filter(b => b.textContent !== round[index].district);
    wrong.slice(0, 2).forEach(b => { b.hidden = true; });
    bonus.hidden = true;
    usedHint = true;
    saveRound();
  }

  const bonus = RZ.reward?.(controls, "Убрать 2 неверных ответа", () => {
    if (answered) return;
    revealHint();
  });
  function showQuestion() {
    if (bonus) bonus.hidden = false;
    answered = false;
    usedHint = false;
    choice = null;
    const item = round[index];
    progress.textContent = `Вопрос ${index + 1} из ${round.length}`;
    city.textContent = item.name;
    feedback.textContent = "";
    next.hidden = true;
    next.textContent = index + 1 === round.length ? "Посмотреть результат" : "Следующий вопрос";
    controls.replaceChildren(...item.options.map(option => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = option;
      button.addEventListener("click", () => {
        if (answered) return;
        answered = true;
        choice = option;
        if (bonus) bonus.hidden = true;
        const right = option === item.district;
        if (right) correct++;
        saveRound();
        for (const choice of controls.children) {
          choice.setAttribute("aria-disabled", "true");
          if (choice.textContent === item.district) choice.dataset.answer = "correct";
        }
        if (!right) button.dataset.answer = "incorrect";
        feedback.textContent = `${right ? "Верно." : "Правильный ответ:"} ${item.district} федеральный округ. Регион — ${item.region}.`;
        next.hidden = false;
        next.focus();
      });
      return button;
    }));
    city.focus();
    saveRound();
  }

  function begin(setSeed) {
    seed = setSeed || Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, "0");
    round = buildRound(CITIES, RZ.rng("district-quiz-v1-" + seed), RZ.shuffle);
    if (!round.length) return;
    index = 0;
    correct = 0;
    start.hidden = true;
    result.hidden = true;
    question.hidden = false;
    showQuestion();
  }

  start.addEventListener("click", () => begin(initialSeed));
  restart.addEventListener("click", () => begin());
  next.addEventListener("click", () => {
    if (!answered) return;
    index++;
    if (index < round.length) {
      showQuestion();
      return;
    }
    question.hidden = true;
    if (window.RZ_APP) RZ.Store.del("district_round");
    score.textContent = `Результат: ${correct} из ${round.length}`;
    result.hidden = false;
    score.focus();
  });
  share.addEventListener("click", () => {
    const url = `${location.origin}${path}#quiz=v1-${seed}`;
    RZ.copyText(`Мой результат в викторине «Города России» — ${correct} из ${round.length}. Попробуй ответить на те же вопросы:\n${url}`);
  });

  if (initialSeed) start.textContent = "Пройти викторину друга";
  start.hidden = false;
  const saved = window.RZ_APP && !initialSeed && RZ.Store.get("district_round", null);
  if (saved && /^[a-f0-9]{8}$/.test(saved.seed) && Number.isInteger(saved.index) &&
      saved.index >= 0 && saved.index < ROUND_LENGTH) {
    seed = saved.seed;
    round = buildRound(CITIES, RZ.rng("district-quiz-v1-" + seed), RZ.shuffle);
    if (round.length === ROUND_LENGTH) {
      index = saved.index;
      correct = saved.correct - (saved.choice === round[index].district ? 1 : 0);
      start.hidden = true;
      question.hidden = false;
      showQuestion();
      if (saved.usedHint && bonus) revealHint();
      if (saved.choice) [...controls.children].find(b => b.textContent === saved.choice)?.click();
    }
  }
})();
