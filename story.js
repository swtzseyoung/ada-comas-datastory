// Three small demonstrations. The article and every result are readable without this file.

// 1. Two rooms of 100 votes. The slider divides the second one, and its average stays at 2.
const split = document.querySelector("#split");
if (split) {
  const seats = ["low", "mid", "high"].flatMap((name) =>
    document.querySelector(`#demo-${name}`).getAttribute("d").match(/M[^M]+/g) ?? []);
  const result = document.querySelector("#demo-result");
  const draw = () => {
    const end = split.valueAsNumber;
    const middle = 100 - 2 * end;
    const cuts = { low: [0, end], mid: [end, end + middle], high: [end + middle, 100] };
    for (const [name, [from, to]] of Object.entries(cuts)) {
      document.querySelector(`#demo-${name}`).setAttribute("d", seats.slice(from, to).join(""));
    }
    split.setAttribute("aria-valuetext", `${end} not funny, ${middle} somewhat funny, ${end} funny. Both averages 2.00.`);
    document.querySelector("#demo-split").textContent = `${end}, ${middle} and ${end} votes`;
    const share = document.createElement("strong");
    share.textContent = `${2 * end} of 100 votes`;
    result.replaceChildren(share, ` would have to change to make the rooms match, a distance of ${2 * end}%.`);
  };
  split.addEventListener("input", draw);
  draw();
  document.querySelector("#demo-control").hidden = false;
}

// 2. The illustrative contest. Same captions and rule as toy_config and UCBPolicy in
// src/simulation/comas_sim, with Math.random in place of the seeded generator.
const contest = JSON.parse(document.querySelector("#race-data")?.textContent ?? "null");
if (contest) {
  const { p, budget, batch, beta, top } = contest;
  const tally = { adaptive: [0, 0, 0], random: [0, 0, 0] }; // runs, decided, ahead on both
  const SVG = "http://www.w3.org/2000/svg";
  const el = (id) => document.querySelector(`#${id}`);

  const run = (rule) => {
    const votes = p.map(() => 0);
    const points = p.map(() => 0);
    const paths = p.map(() => [[0, 0]]);
    const averages = [[], []]; // of the two copies, from their first vote on
    for (let used = 0; used < budget; used += batch) {
      const given = p.map(() => 0);
      if (rule === "random") {
        for (let i = 0; i < batch; i++) given[Math.floor(Math.random() * p.length)]++;
      } else {
        const ranked = p.map((_, i) => ({
          i, tie: Math.random(),
          index: votes[i] ? points[i] / votes[i] + beta * Math.sqrt(2 * Math.log1p(used) / votes[i]) : Infinity,
        })).sort((a, b) => (b.index === a.index ? a.tie - b.tie : b.index - a.index)).slice(0, top);
        ranked.forEach(({ i }, k) => { given[i] = Math.floor(batch / top) + (k < batch % top ? 1 : 0); });
      }
      given.forEach((n, i) => {
        for (let k = 0; k < n; k++) {
          const u = Math.random();
          points[i] += u < p[i][0] ? 0 : u < p[i][0] + p[i][1] ? 0.5 : 1;
        }
        votes[i] += n;
        paths[i].push([used + batch, votes[i]]);
        if (i < 2 && votes[i]) averages[i].push([used + batch, 1 + 2 * points[i] / votes[i]]);
      });
    }
    const scores = [0, 1].map((i) => (votes[i] ? 1 + 2 * points[i] / votes[i] : NaN));
    const lead = scores[0] - scores[1];
    const decided = votes[0] !== votes[1] && Math.abs(lead) > 1e-12;
    const ahead = decided && Math.sign(lead) === Math.sign(votes[0] - votes[1]);
    const t = tally[rule];
    t[0]++; t[1] += decided; t[2] += ahead;
    return { votes, scores, paths, averages, decided, ahead };
  };

  const node = (tag, attributes, content) => {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attributes)) n.setAttribute(k, v);
    if (content !== undefined) n.textContent = content;
    return n;
  };

  const drawRun = ({ votes, scores, paths, averages }) => {
    const { left, right, top: ceiling, bottom } = contest.box;
    const limit = Math.max(votes[0], votes[1]) * 1.25;
    const x = (t) => left + t / budget * (right - left);
    const y = (v) => bottom - v / limit * (bottom - ceiling);
    const order = [...p.keys()].reverse(); // the two copies are drawn last, on top
    el("race-lines").replaceChildren(...order.map((i) => {
      const d = `M${paths[i].filter((_, k) => k % 3 === 0 || k === paths[i].length - 1)
        .map(([t, v]) => `${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join("L")}`;
      return node("path", { class: ["race-a", "race-b"][i] ?? "race-other", d });
    }));
    const ends = [0, 1].map((i) => ({ i, y: y(votes[i]) })).sort((a, b) => a.y - b.y);
    if (ends[1].y - ends[0].y < 34) {
      const middle = (ends[0].y + ends[1].y) / 2;
      ends[0].y = middle - 17;
      ends[1].y = middle + 17;
    }
    el("race-labels").replaceChildren(...ends.flatMap(({ i, y: at }) => [
      node("text", { class: "note strong", x: right + 6, y: at }, `Copy ${"AB"[i]}`),
      node("text", { class: "value", x: right + 6, y: at + 15 }, votes[i].toLocaleString("en")),
    ]));

    // Below, the average score of the two copies. Same box and label spacing as race() in svg_charts.py.
    const { top: high, bottom: low, low: least, high: most } = contest.scoreBox;
    const level = (s) => low - (s - least) / (most - least) * (low - high);
    el("race-scores").replaceChildren(...[1, 0].filter((i) => averages[i].length).map((i) => {
      const d = `M${averages[i].filter((_, k) => k % 3 === 0 || k === averages[i].length - 1)
        .map(([t, s]) => `${x(t).toFixed(1)} ${level(s).toFixed(1)}`).join("L")}`;
      return node("path", { class: ["race-a", "race-b"][i], d });
    }));
    const marks = [0, 1].filter((i) => averages[i].length).map((i) => ({ i, y: level(scores[i]) })).sort((a, b) => a.y - b.y);
    if (marks.length === 2 && marks[1].y - marks[0].y < 17) {
      const middle = (marks[0].y + marks[1].y) / 2;
      marks[0].y = middle - 8.5;
      marks[1].y = middle + 8.5;
    }
    el("score-labels").replaceChildren(...marks.map(({ i, y: at }) =>
      node("text", { class: "note strong", x: right + 6, y: at + 4 }, `${"AB"[i]}  ${scores[i].toFixed(2)}`)));
    // Keep the chart's text alternative in step with what is drawn.
    const desc = el("race-lines").closest("svg").querySelector("desc");
    desc.textContent = desc.textContent.replace(/Copy A ends with [\d,]+ votes and copy B with [\d,]+\./,
      `Copy A ends with ${votes[0]} votes and copy B with ${votes[1]}.`);
  };

  const report = (rule, last) => {
    const [runs, decided, ahead] = tally[rule];
    const scores = last.scores.map((s) => s.toFixed(2));
    const total = decided ? `Over ${runs} ${runs === 1 ? "run" : "runs"}, the copy with more votes had the higher score in ${ahead} of ${decided} without a tie (${Math.round(100 * ahead / decided)}%).` : "";
    el("race-status").textContent = `Copy A ended on ${scores[0]} from ${last.votes[0]} votes, copy B on ${scores[1]} from ${last.votes[1]}. ${total}`;
  };

  const go = (n) => {
    const rule = document.querySelector("input[name=rule]:checked").value;
    let last;
    for (let i = 0; i < n; i++) last = run(rule);
    drawRun(last);
    report(rule, last);
  };
  // A new rule starts a new contest, so the chart and the text always describe the selected rule.
  document.querySelectorAll("input[name=rule]").forEach((input) => input.addEventListener("change", () => go(1)));
  el("race-one").addEventListener("click", () => go(1));
  el("race-many").addEventListener("click", () => go(100));
  el("race-controls").hidden = false;
}

// 3. Guess first, then see the model's label. Nothing is stored or sent anywhere.
// The model's label is one reading of the pair, so the page compares answers and never marks them right or wrong.
const verdict = document.querySelector("#guess-status");
const meaning = { same: "the same joke", related: "the same topic but another joke", different: "different jokes" };
const answered = new Map();
const guesses = document.querySelectorAll(".guess");
guesses.forEach((item, n) => {
  const name = item.querySelector(".kind span").textContent;
  const quiz = document.createElement("fieldset");
  quiz.className = "quiz";
  const legend = document.createElement("legend");
  legend.textContent = `${name}: do the two captions tell the same joke?`;
  quiz.append(legend);
  for (const [value, label] of [["same", "Same joke"], ["related", "Same topic only"], ["different", "Different jokes"]]) {
    const wrap = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = `guess-${n}`;
    input.value = value;
    input.addEventListener("change", () => {
      item.classList.remove("hiding");
      answered.set(item, value);
      const model = item.dataset.answer;
      const same = value === model ? "the same reading as yours" : "a different reading from yours";
      let text = `${name}: you said ${meaning[value]}. The model said ${meaning[model]}, ${same}.`;
      if (answered.size === guesses.length) {
        const agreed = [...answered].filter(([it, v]) => v === it.dataset.answer).length;
        text += ` Over all ${guesses.length} pairs, you and the model read ${agreed} the same way. Where you differ, neither answer is the official one: people disagree on pairs like these too.`;
      }
      verdict.textContent = text;
    });
    wrap.append(input, ` ${label}`);
    quiz.append(wrap);
  }
  item.querySelector(".captions").after(quiz);
  item.classList.add("hiding");
});

// 4. The opening: rate the caption before comparing with the two crowds.
const rate = document.querySelector(".you-rate");
if (rate) {
  const said = document.querySelector(".you-said");
  const [a, b] = [...document.querySelectorAll(".copy strong")].map((x) => parseFloat(x.textContent));
  const words = { 1: "not funny", 2: "somewhat funny", 3: "funny" };
  rate.querySelectorAll("input").forEach((input) => input.addEventListener("change", () => {
    const v = Number(input.value);
    const near = Math.abs(v - a) < Math.abs(v - b) ? "copy A" : Math.abs(v - a) > Math.abs(v - b) ? "copy B" : "both copies equally";
    said.textContent = `You said ${words[v]} (${v}). Your rating is closest to ${near}. The words were identical, yet the two crowds ended ${Math.abs(a - b).toFixed(2)} points apart.`;
  }));
  rate.hidden = false;
}

// 5. The reference average used by the agreement measure: switch the chart.
const centres = document.querySelector(".centre-controls");
if (centres) {
  centres.querySelectorAll("input").forEach((input) => input.addEventListener("change", () => {
    document.querySelectorAll(".centre-chart").forEach((chart) => { chart.hidden = chart.dataset.centre !== input.value; });
  }));
  centres.hidden = false;
}
