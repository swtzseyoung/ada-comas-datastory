// The charts and small experiments of the story. The data is in data.js.

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const narrow = matchMedia("(max-width: 700px)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const number = (n) => n.toLocaleString("en");
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// --- Motion -----------------------------------------------------------------------------------
// Everything moves once, when it comes into view. Readers who ask their system for less motion,
// and printed pages, get the finished charts straight away.

const moves = !calm.matches && "IntersectionObserver" in window;
document.documentElement.classList.toggle("motion", moves);
const waiting = new Map(); // element -> what to do when it is first seen
const watcher = moves && new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (entry.isIntersecting) arrive(entry.target);
}), { rootMargin: "0px 0px -22% 0px" });
function arrive(element, instantly = false) {
  const act = waiting.get(element);
  if (!act) return;
  waiting.delete(element);
  watcher.unobserve(element);
  act(instantly);
}
// Call `act` when the element is first seen. `act(true)` has to jump to the end.
function whenSeen(element, act) {
  if (!moves) { act(true); return; }
  waiting.set(element, act);
  watcher.observe(element);
}
addEventListener("beforeprint", () => [...waiting.keys()].forEach((element) => arrive(element, true)));

// Run `paint` with t from 0 to 1. Returns a function that stops it.
function animate(length, paint) {
  let frame;
  const start = performance.now();
  const tick = (now) => {
    const t = clamp((now - start) / length, 0, 1);
    paint(t);
    if (t < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeBoth = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const stacks = (points) => points.map(([x, y]) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`).join("");

// Make an SVG element. Children can be elements or text.
function make(tag, attributes = {}, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}
const label = (x, y, text, cls = "", anchor = "start") => make("text", { x, y, class: cls, "text-anchor": anchor }, text);
const line = (x1, y1, x2, y2, cls) => make("line", { x1, y1, x2, y2, class: cls });
const chart = (width, height, title) => make("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": title });

// Position of the pointer in the units of the chart.
function pointer(svg, event) {
  const box = svg.getBoundingClientRect();
  const view = svg.viewBox.baseVal;
  return [(event.clientX - box.left) / box.width * view.width, (event.clientY - box.top) / box.height * view.height];
}

// --- Two crowds: a half circle with one seat per vote -----------------------------------------

function seats(n) {
  let rows = 1;
  const radii = (k) => Array.from({ length: k }, (_, i) => 1 + (k * 0.6) + i); // the hole grows with the room
  const room = (k) => radii(k).reduce((sum, r) => sum + Math.floor(Math.PI * r) + 1, 0);
  while (room(rows) < n) rows++;
  const rs = radii(rows);
  const total = rs.reduce((a, b) => a + b, 0);
  const sizes = rs.map((r) => Math.floor(n * r / total));
  for (let i = rows - 1, left = n - sizes.reduce((a, b) => a + b, 0); left > 0; left--, i = (i || rows) - 1) sizes[i]++;
  const all = sizes.flatMap((size, i) => Array.from({ length: size }, (_, j) => {
    const angle = size > 1 ? Math.PI * (1 - j / (size - 1)) : Math.PI / 2;
    return { angle, x: rs[i] * Math.cos(angle), y: -rs[i] * Math.sin(angle) };
  }));
  return { all: all.sort((a, b) => b.angle - a.angle), radius: rs.at(-1) };
}

function drawRoom(target, counts, name) {
  const { all, radius } = seats(counts.reduce((a, b) => a + b, 0));
  const R = radius + 0.5;
  const svg = make("svg", { viewBox: `${-R} ${-R} ${2 * R} ${R + 0.5}`, role: "img",
    "aria-label": `${name}: ${counts[0]} not funny, ${counts[1]} somewhat funny, ${counts[2]} funny` });
  let from = 0;
  const parts = counts.map((count, i) => {
    const seated = all.slice(from, from + count).map((s) => `M${s.x.toFixed(2)} ${s.y.toFixed(2)}h0`);
    const path = make("path", { class: `s${i}`, "stroke-width": 0.8 });
    svg.append(path);
    from += count;
    return { path, seated, before: from - count };
  });
  // Seat the first part of the crowd, from left to right.
  const fill = (share) => parts.forEach(({ path, seated, before }) =>
    path.setAttribute("d", seated.slice(0, Math.max(0, Math.round(share * from) - before)).join("")));
  fill(1);
  target.replaceChildren(svg);
  return fill;
}

const PIZZA = { a: [746, 1003, 758], b: [82, 12, 4] };
const crowds = [drawRoom($("#room-a"), PIZZA.a, "Copy A"), drawRoom($("#room-b"), PIZZA.b, "Copy B")];
if (moves) crowds.forEach((fill) => fill(0));
whenSeen($("#room-a"), (instantly) => {
  if (instantly) crowds.forEach((fill) => fill(1));
  else animate(1600, (t) => crowds.forEach((fill) => fill(easeBoth(t))));
});

// The photographers' flashes around the cartoon: once on arrival, and once for the reader's vote.
function snap() {
  const cartoon = $(".cartoon");
  cartoon.classList.remove("snap");
  void cartoon.offsetWidth; // lets the animation start again
  cartoon.classList.add("snap");
}
if (moves) setTimeout(snap, 500);

// The reader rates the caption, and the people who said the same stay lit.
$("#rate").hidden = false;
$$("input[name=you]").forEach((input) => input.addEventListener("change", () => {
  const mine = Number(input.value);
  for (const id of ["#room-a", "#room-b"]) {
    $(id).querySelectorAll("path").forEach((path, i) => path.classList.toggle("dim", i !== mine));
  }
  const share = (c) => `${Math.round(100 * c[mine] / c.reduce((a, b) => a + b, 0))}%`;
  const word = ["not funny", "somewhat funny", "funny"][mine];
  $("#you-said").textContent = `You said ${word}. So did ${share(PIZZA.a)} of copy A’s crowd and ${share(PIZZA.b)} of copy B’s.`;
}));
// A click also moves down to the two crowds. Arrow keys stay where they are.
$$("input[name=you]").forEach((input) => input.addEventListener("click", (event) => {
  if (!event.detail) return;
  if (moves) snap();
  setTimeout(() => $(".verdicts").scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "start" }), moves ? 550 : 0);
}));

// --- One pair in detail, used under the two dot charts ----------------------------------------

function showPair(target, [contest, caption, votesA, votesB, a, b]) {
  const quote = document.createElement("div");
  const q = document.createElement("q");
  q.textContent = caption;
  const from = document.createElement("p");
  from.className = "from";
  from.textContent = `Contest ${contest}, gap of ${Math.abs(a - b).toFixed(2)} points`;
  quote.append(q, from);

  const x = (score) => 12 + (score - 1) / 2 * 296;
  const svg = chart(320, 96, `One copy scored ${a.toFixed(2)} from ${votesA} votes, the other ${b.toFixed(2)} from ${votesB} votes`);
  svg.append(line(x(1), 48, x(3), 48, "axis"));
  for (const s of [1, 2, 3]) svg.append(line(x(s), 44, x(s), 52, "axis"));
  const text = (score, votes, y) => {
    const anchor = score > 2.3 ? "end" : score < 1.35 ? "start" : "middle";
    const at = anchor === "start" ? x(score) - 7 : anchor === "end" ? x(score) + 7 : x(score);
    return label(at, y, `${score.toFixed(2)} from ${number(votes)} votes`, "bold", anchor);
  };
  svg.append(
    make("circle", { cx: x(b), cy: 48, r: 7, class: "col-b" }), make("circle", { cx: x(a), cy: 48, r: 7, class: "col-a" }),
    text(a, votesA, 28), text(b, votesB, 76),
    label(x(3), 94, "3 funny", "quiet", "end"), label(x(1), 94, "1 not funny", "quiet"));
  target.replaceChildren(quote, svg);
}

const pizza = PAIRS.findIndex((p) => p[1].includes("pizza with extra paparazzi"));

// --- Chart 1: every dot is a pair, stacked by its gap -----------------------------------------

// Where each pair sits when pairs are stacked by their gap.
function stackByGap(pairs, { bin, across, step, x, base }) {
  const filled = new Map();
  return pairs.map((p) => {
    const b = Math.floor(Math.abs(p[4] - p[5]) / bin + 1e-9);
    const k = filled.get(b) ?? 0;
    filled.set(b, k + 1);
    return [x(b * bin) + step / 2 + (k % across) * step, base - 4 - Math.floor(k / across) * step];
  });
}

let picked = pizza;
let gapsLanded = !moves;
function drawGaps() {
  const small = narrow.matches;
  const W = small ? 350 : 928, H = small ? 500 : 400, base = H - 42;
  const bin = small ? 0.04 : 0.02;
  const across = 3;
  const step = small ? 4 : 5.4;
  const x = (gap) => 4 + gap / 1.04 * (W - 8);
  const svg = chart(W, H, "Dot plot of the gap between two identical captions. Most pairs sit near zero. Half are under 0.068 points, one in ten is over 0.203, and a few reach 1 point.");

  const dots = stackByGap(PAIRS, { bin, across, step, x, base });
  svg.append(line(0, base, W, base, "axis"));
  for (const t of [0, 0.2, 0.4, 0.6, 0.8, 1]) svg.append(label(x(t), base + 18, String(t), "quiet", t ? "middle" : "start"));
  svg.append(label(W, base + 37, "Points between the two scores", "quiet", "end"));
  // Light: the closer half. Black: the one in ten furthest apart.
  const groups = [["near", -1, 0.068], ["usual", 0.068, 0.203], ["far", 0.203, 9]].map(([cls, lo, hi]) => {
    const path = make("path", { class: cls, "stroke-width": step - 1, "stroke-linecap": "round", fill: "none" });
    svg.append(path);
    return { path, members: PAIRS.map((_, i) => i).filter((i) => { const gap = Math.abs(PAIRS[i][4] - PAIRS[i][5]); return gap >= lo && gap < hi; }) };
  });
  // The dots fall into place, the lowest rows first.
  const fall = (t) => groups.forEach(({ path, members }) => path.setAttribute("d", stacks(members.flatMap((i) => {
    const [cx, cy] = dots[i];
    const own = clamp(t * 2.2 - (1 - cy / base) * 0.8 - (i % 17) / 42, 0, 1);
    return own ? [[cx, cy - (1 - easeOut(own)) * (cy + 20)]] : [];
  }))));
  fall(gapsLanded ? 1 : 0);

  const note = (step, gap, y, bold, rest) => svg.append(make("g", { class: `mark mark-${step}` },
    line(x(gap), y - 12, x(gap), base, "axis"), label(x(gap) + 7, y, bold, "bold halo"), label(x(gap) + 7, y + 18, rest, "halo")));
  note(1, 0.068, 14, "Half of the pairs", "are closer than 0.068");
  note(2, 0.203, small ? 190 : 150, "One in ten", "is further apart than 0.203");
  const [px, py] = dots[pizza];
  svg.append(make("g", { class: "mark mark-3" }, line(px, py - 8, px, py - 44, "axis"), label(px, py - 52, "The pizza joke", "bold", "middle")));

  const ring = make("circle", { class: "picked mark mark-3", r: 6.5 });
  svg.append(ring);
  const range = $("#gap-range");
  const pick = (i) => {
    picked = i;
    ring.setAttribute("cx", dots[i][0]);
    ring.setAttribute("cy", dots[i][1]);
    range.value = i;
    range.setAttribute("aria-valuetext", `${PAIRS[i][1]} Gap ${Math.abs(PAIRS[i][4] - PAIRS[i][5]).toFixed(2)}`);
    showPair($("#gap-card"), PAIRS[i]);
  };
  nearest(svg, dots, pick);
  range.max = PAIRS.length - 1;
  range.oninput = () => pick(range.valueAsNumber);
  range.parentElement.hidden = false;
  $("#gap-chart").replaceChildren(svg);
  pick(picked);
  landGaps = (instantly) => {
    gapsLanded = true;
    if (instantly) fall(1); else animate(2200, fall);
  };
}
let landGaps;

// Call `pick` with the dot closest to the pointer, if one is close.
function nearest(svg, dots, pick) {
  let last = -1;
  const find = (event) => {
    const [mx, my] = pointer(svg, event);
    let best = -1, distance = 24 ** 2;
    dots.forEach(([x, y], i) => {
      const d = (x - mx) ** 2 + (y - my) ** 2;
      if (d < distance) { best = i; distance = d; }
    });
    if (best >= 0 && best !== last) pick(last = best);
  };
  svg.addEventListener("pointermove", find);
  svg.addEventListener("pointerdown", find);
}

// --- Chart 2: does the copy with more votes score higher? -------------------------------------

const UNTIED = PAIRS.filter((p) => p[2] !== p[3] && p[4] !== p[5]);
let votesSpread = !moves;
let spreadVotes;
let pickedVotes = UNTIED.findIndex((p) => p === PAIRS[pizza]);
function drawVotes() {
  const small = narrow.matches;
  const W = small ? 350 : 928, H = small ? 420 : 460;
  const left = 34, top = 30, bottom = H - 44, lowest = -0.44, highest = 1.05;
  const most = Math.max(...UNTIED.map((p) => p[2] / p[3])) * 1.1;
  const x = (ratio) => left + 8 + Math.log(ratio) / Math.log(most) * (W - left - 14);
  const y = (d) => bottom - (d - lowest) / (highest - lowest) * (bottom - top);
  const svg = chart(W, H, "Each dot is a pair. Across: how many times more votes one copy got. Up: how much higher that copy scored. Nearly all dots are above zero, and they rise with the vote ratio.");
  svg.append(make("rect", { x: left, y: y(0), width: W - left, height: bottom - y(0), class: "below" }));
  for (const t of [0.25, 0.5, 0.75, 1]) svg.append(line(left, y(t), W, y(t), "grid"), label(left - 6, y(t) + 5, `+${t}`.replace("0.", "."), "quiet", "end"));
  svg.append(label(left - 6, y(0) + 5, "0", "quiet", "end"), label(0, 14, "Points by which it scored higher", "quiet"));
  for (const t of [1, 2, 5, 10, 20, 50]) if (t < most) svg.append(label(x(t), bottom + 19, t === 1 ? "Equal" : `${t}×`, "quiet", t === 1 ? "start" : "middle"));
  svg.append(label(W, bottom + 38, "Votes of one copy, compared with the other", "quiet", "end"));
  const dots = UNTIED.map((p) => [x(p[2] / p[3]), y(p[4] - p[5])]);
  const circles = dots.map(([cx, cy], i) => make("circle", { cx, cy, r: small ? 2.6 : 3.4,
    ...(UNTIED[i][4] > UNTIED[i][5] ? { fill: "#e3a900", stroke: "#6b5000", "stroke-width": 0.7, "fill-opacity": 0.75 } : {}) }));
  svg.append(...circles);
  // The dots start in the stacks of the chart before, and fly to their place here.
  const start = stackByGap(UNTIED, { bin: small ? 0.04 : 0.02, across: 3, step: small ? 3.2 : 4.6, x: (gap) => left + 4 + gap / 1.04 * (W - left - 8), base: y(0) });
  const fly = (t) => circles.forEach((circle, i) => {
    const own = easeBoth(clamp(t * 1.5 - i / UNTIED.length * 0.5, 0, 1));
    circle.setAttribute("cx", start[i][0] + (dots[i][0] - start[i][0]) * own);
    circle.setAttribute("cy", start[i][1] + (dots[i][1] - start[i][1]) * own);
  });
  svg.append(line(left, y(0), W, y(0), "axis"));
  const wins = UNTIED.filter((p) => p[4] > p[5]).length;
  svg.append(label(left + 10, y(0.86), `${wins} pairs`, "bold halo"), label(left + 10, y(0.86) + 18, small ? "more votes, higher score" : "The copy with more votes scored higher", "halo"));
  svg.append(label(W - 8, y(-0.2), `${UNTIED.length - wins} pairs`, "bold", "end"), label(W - 8, y(-0.2) + 18, small ? "more votes, lower score" : "The copy with more votes scored lower", "", "end"));
  const ring = make("circle", { class: "picked", r: 7 });
  svg.append(ring);
  const pick = (i) => {
    pickedVotes = i;
    ring.setAttribute("cx", dots[i][0]);
    ring.setAttribute("cy", dots[i][1]);
    showPair($("#votes-card"), UNTIED[i]);
  };
  nearest(svg, dots, pick);
  $("#votes-chart").replaceChildren(svg);
  pick(pickedVotes);
  if (!votesSpread) { fly(0); ring.style.opacity = 0; }
  spreadVotes = (instantly) => {
    votesSpread = true;
    const done = () => { ring.style.opacity = 1; };
    if (instantly) { fly(1); done(); return; }
    setTimeout(() => animate(1900, (t) => { fly(t); if (t === 1) done(); }), 450);
  };
}

// --- Chart 3: a made-up contest the reader can run --------------------------------------------

// One contest. Returns the votes after every batch, and the final scores of the two copies.
function runContest(rule) {
  const { p, budget, batch, beta, top } = TOY;
  const votes = p.map(() => 0), points = p.map(() => 0), frames = [];
  for (let used = 0; used < budget; used += batch) {
    const given = p.map(() => 0);
    if (rule === "random") {
      for (let i = 0; i < batch; i++) given[Math.floor(Math.random() * p.length)]++;
    } else {
      p.map((_, i) => ({ i, tie: Math.random(),
        index: votes[i] ? points[i] / votes[i] + beta * Math.sqrt(2 * Math.log1p(used) / votes[i]) : Infinity }))
        .sort((a, b) => (b.index === a.index ? a.tie - b.tie : b.index - a.index)).slice(0, top)
        .forEach(({ i }, k) => { given[i] = Math.floor(batch / top) + (k < batch % top ? 1 : 0); });
    }
    given.forEach((n, i) => {
      for (let k = 0; k < n; k++) {
        const u = Math.random();
        points[i] += u < p[i][0] ? 0 : u < p[i][0] + p[i][1] ? 0.5 : 1;
      }
      votes[i] += n;
    });
    frames.push({ votes: [...votes], scores: [0, 1].map((i) => (votes[i] ? 1 + 2 * points[i] / votes[i] : 1)) });
  }
  const { scores } = frames.at(-1);
  const tied = votes[0] === votes[1] || Math.abs(scores[0] - scores[1]) < 1e-12;
  return { frames, tied, ahead: !tied && (scores[0] > scores[1]) === (votes[0] > votes[1]) };
}

const rule = () => $("input[name=rule]:checked").value;
const ORDER = [...Array(14).keys()].map((i) => i + 2).concat([0, 1], [...Array(14).keys()].map((i) => i + 16)); // the copies stand in the middle
let contest, playing = 0;
function drawContest() {
  const small = narrow.matches;
  const W = small ? 350 : 928, H = small ? 330 : 380, base = H - 48, top = 24;
  const tallest = Math.max(1500, ...contest.frames.at(-1).votes) * 1.02;
  const y = (v) => base - v / tallest * (base - top);
  const width = (W - 8) / 30;
  const svg = chart(W, H, "Votes received by 30 captions. Copies A and B stand in the middle.");
  for (const t of [500, 1000, 1500]) svg.append(line(0, y(t), W, y(t), "grid"), label(0, y(t) - 5, t === 1500 ? "1,500 votes" : number(t), "quiet"));
  const bars = ORDER.map((i, k) => make("rect", { x: 4 + k * width + (small ? 1 : 3), width: width - (small ? 2 : 6), class: i === 0 ? "col-a" : i === 1 ? "col-b" : "col" }));
  svg.append(...bars, line(0, base, W, base, "axis"));
  const middle = 4 + 15 * width;
  const notes = [0, 1].map((i) => {
    const anchor = i ? "start" : "end", at = middle + (i ? 4 : -4);
    const score = label(at, base + 40, "", "", anchor);
    svg.append(label(at, base + 20, i ? "Copy B" : "Copy A", "bold", anchor), score);
    return score;
  });
  $("#run-chart").replaceChildren(svg);
  return ({ votes, scores }) => {
    ORDER.forEach((i, k) => { bars[k].setAttribute("y", y(votes[i])); bars[k].setAttribute("height", base - y(votes[i])); });
    notes.forEach((note, i) => { note.textContent = `${number(votes[i])} votes, score ${scores[i].toFixed(2)}`; });
  };
}

function report() {
  const { votes, scores } = contest.frames.at(-1);
  const [more, less] = votes[0] >= votes[1] ? [0, 1] : [1, 0];
  const digits = Math.abs(scores[0] - scores[1]) < 0.01 ? 3 : 2;
  const name = (i) => `copy ${"AB"[i]}`;
  $("#run-status").textContent = contest.tied
    ? "A tie this time. The two copies ended with the same votes or the same score."
    : `Same joke, yet ${name(more)} got ${number(votes[more])} votes and ${name(less)} got ${number(votes[less])}. ${contest.ahead ? "The one with more votes also scored higher" : "This time the one with fewer votes scored higher"}: ${scores[contest.ahead ? more : less].toFixed(digits)} against ${scores[contest.ahead ? less : more].toFixed(digits)}.`;
}

function play(animate) {
  cancelAnimationFrame(playing);
  contest = runContest(rule());
  const paint = drawContest();
  if (!animate || calm.matches) { paint(contest.frames.at(-1)); report(); return; }
  $("#run-status").textContent = "Votes are coming in…";
  const start = performance.now(), length = 3500;
  const tick = (now) => {
    const t = clamp((now - start) / length, 0, 1);
    paint(contest.frames[Math.floor(t * (contest.frames.length - 1))]);
    if (t < 1) playing = requestAnimationFrame(tick); else report();
  };
  playing = requestAnimationFrame(tick);
}

const tallies = {};
function runMany() {
  const name = rule();
  tallies[name] = Array.from({ length: 100 }, () => runContest(name));
  $("#tally").replaceChildren(...["adaptive", "random"].filter((r) => tallies[r]).map((r) => {
    const runs = tallies[r].filter((c) => !c.tied).sort((a, b) => b.ahead - a.ahead);
    const row = document.createElement("div");
    row.className = "tally-row";
    const text = document.createElement("p");
    const bold = document.createElement("strong");
    bold.textContent = r === "adaptive" ? "Votes to the leaders: " : "Votes to any caption: ";
    text.append(bold, `the copy with more votes scored higher in ${runs.filter((c) => c.ahead).length} of ${runs.length} contests without a tie.`);
    const boxes = document.createElement("div");
    boxes.setAttribute("aria-hidden", "true");
    boxes.append(...runs.map((c) => { const i = document.createElement("i"); if (!c.ahead) i.className = "no"; return i; }));
    row.append(text, boxes);
    return row;
  }));
  $("#run-many").textContent = tallies.adaptive && tallies.random ? "Run 100 more" : "Now run it 100 times";
}

$("#run .controls").hidden = false;
$("#run .tally").hidden = false;
$("#run-one").addEventListener("click", () => play(true));
$("#run-many").addEventListener("click", runMany);
$$("input[name=rule]").forEach((input) => input.addEventListener("change", () => play(true)));

// --- Chart 4: fourteen days, one dot per vote -------------------------------------------------

let day = 11;
let daysShown = moves ? 0 : 14; // how many days have been counted so far, for the scroll
let countDays;
function drawDays() {
  const small = narrow.matches;
  const W = small ? 350 : 928, step = small ? 2.9 : 4.2, across = small ? 7 : 14;
  const tall = Math.ceil(1228 / across) * step, top = 26, base = top + tall + 4, H = base + (small ? 92 : 78);
  const width = W / 14;
  const svg = chart(W, H, "Votes per day. Copy A gets 24 votes in eleven days, then 1,228, 1,001 and 254. Copy B gets 88 in eleven days, then 6, 2 and 2.");
  const band = make("rect", { y: top - 8, width, height: H - top - 14, class: "day-band" });
  svg.append(band);
  const block = (votes, i, direction) => Array.from({ length: votes }, (_, k) =>
    `M${(i * width + (width - (across - 1) * step) / 2 + (k % across) * step).toFixed(1)} ${(base + direction * (step + Math.floor(k / across) * step)).toFixed(1)}h0`).join("");
  const paths = [];
  for (const [key, direction] of [["a", -1], ["b", 1]]) {
    const path = make("path", { class: `dots-${key}`, "stroke-width": step - 0.7, "stroke-linecap": "round" });
    svg.append(path);
    paths.push({ path, votes: DAYS[key].votes, direction });
  }
  // Show the votes of the first `n` days. The last day can be partly counted.
  const count = (n) => paths.forEach(({ path, votes, direction }) =>
    path.setAttribute("d", votes.map((v, i) => block(Math.round(v * clamp(n - i, 0, 1)), i, direction)).join("")));
  count(daysShown);
  let stop = () => {};
  countDays = (n) => {
    stop();
    const from = daysShown;
    stop = animate(Math.abs(n - from) > 5 ? 1500 : 1100, (t) => { daysShown = from + (n - from) * easeBoth(t); count(daysShown); });
  };
  svg.append(line(0, base, W, base, "axis"));
  for (let i = 0; i < 14; i++) if (!small || [0, 4, 8, 11, 13].includes(i)) svg.append(label((i + 0.5) * width, H - 24, i || small ? String(i + 1) : "Day 1", "quiet", "middle"));
  if (small) svg.append(label(0, H - 6, "Day of the contest", "quiet"));
  svg.append(label(0, base - (small ? 30 : 22), "Copy A", "bold halo"), label(0, base + (small ? 40 : 32), "Copy B", "bold halo"));
  svg.lastChild.style.fill = "#1c5fa8";
  const range = $("#days-range");
  const pick = (i) => {
    day = i;
    band.setAttribute("x", i * width);
    range.value = i + 1;
    const sum = (key) => DAYS[key].votes.slice(0, i + 1).reduce((a, b) => a + b, 0);
    $("#days-status").textContent = `Day ${i + 1}: copy A got ${number(DAYS.a.votes[i])} votes and copy B ${number(DAYS.b.votes[i])}. So far A averages ${DAYS.a.score[i].toFixed(1)} from ${number(sum("a"))} votes, B ${DAYS.b.score[i].toFixed(1)} from ${number(sum("b"))}.`;
  };
  const point = (event) => { const i = clamp(Math.floor(pointer(svg, event)[0] / width), 0, 13); if (i !== day) pick(i); };
  svg.addEventListener("pointermove", point);
  svg.addEventListener("pointerdown", point);
  range.oninput = () => pick(range.valueAsNumber - 1);
  range.parentElement.hidden = false;
  $("#days-chart").replaceChildren(svg);
  pick(day);
  pickDay = pick;
}
let pickDay;

// --- Same average, different rooms ------------------------------------------------------------

function drawSplit() {
  const real = $("input[name=rooms]:checked").value === "real";
  const end = $("#split").valueAsNumber;
  const a = real ? [65, 40, 0] : [0, 100, 0];
  const b = real ? [72, 16, 10] : [end, 100 - 2 * end, end];
  drawRoom($("#split-a"), a, "First room");
  drawRoom($("#split-b"), b, "Second room");
  $("#split-a-score").textContent = real ? "1.38" : "2.00";
  $("#split-b-score").textContent = real ? "1.37" : "2.00";
  $("#split-a-note").textContent = real ? "Copy A, 105 votes" : "Everyone agrees";
  $("#split-b-note").textContent = real ? "Copy B, 98 votes" : `${b[0]}, ${b[1]} and ${b[2]} votes`;
  $("#split-walk").hidden = real;
  $("#split-status").textContent = real
    ? "“My theory is evolving”, contest 612. One copy has ten “funny” votes, the other none. Among 3,713 pairs with nearly equal scores, this is the most extreme: 22% of the votes in one room would have to change to match the other."
    : `The average never moves. But ${2 * end} of 100 votes would have to change to make the rooms match.`;
}
$("#split").addEventListener("input", drawSplit);
$$("input[name=rooms]").forEach((input) => input.addEventListener("change", drawSplit));
$("#split-mode").hidden = false;
drawSplit();

// --- Same joke or not? The reader answers before seeing the model's label and the scores ------

const KINDS = { same: "Same joke", related: "Same topic, other joke", different: "Different jokes" };
const QUIZ = [
  { label: "same", captions: [["I love autumn when their colors turn to plaid.", 1.72, 1488], ["I love fall, when the people turn to plaid.", 1.27, 73]] },
  { label: "related", captions: [["They’re adorable until they carve their initials into you.", 1.61, 909], ["I wish I could carve our initials in one of them.", 1.54, 462]] },
  { label: "different", captions: [["Don’t you just love all the plaid colors in the Fall?", 1.23, 64], ["Are they falling in love or loving in Fall?", 1.33, 101]] },
];
$("#quiz").innerHTML = `<ol>${QUIZ.map((pair, n) => `<li>
  <div>${pair.captions.map(([text]) => `<q>${text}</q><p class="tag"></p>`).join("")}</div>
  <fieldset class="choices"><legend>Do they tell the same joke?</legend>${Object.entries(KINDS).map(([value, name]) =>
    `<label><input type="radio" name="quiz-${n}" value="${value}"><span>${name}</span></label>`).join("")}</fieldset>
  <p class="answer" role="status"></p></li>`).join("")}</ol>`;
$$("#quiz li").forEach((item, n) => item.addEventListener("change", (event) => {
  const { label: model, captions } = QUIZ[n];
  item.querySelectorAll(".tag").forEach((tag, i) => { tag.innerHTML = `<b>${captions[i][1].toFixed(2)}</b> from ${number(captions[i][2])} votes`; });
  const agree = event.target.value === model;
  item.querySelector(".answer").textContent = `${agree ? "The language model agrees with you" : `The language model said “${KINDS[model].toLowerCase()}”`}. Their scores are ${Math.abs(captions[0][1] - captions[1][1]).toFixed(2)} points apart.${agree ? "" : " People disagree on pairs like these too."}`;
}));

// --- Chart 5: agreement by kind of pair -------------------------------------------------------

function drawAgreement() {
  const small = narrow.matches;
  const rows = [["Same words", 0.54, 0.49, 0.59], ["Same joke, reworded", 0.22, 0.15, 0.29], ["Same topic, other joke", 0.07, 0.02, 0.13], ["Different jokes", 0.02, -0.07, 0.12], ["Two random captions", -0.01, -0.01, 0]];
  const W = small ? 350 : 928, left = small ? 0 : 200, gap = small ? 56 : 46, H = rows.length * gap + 34;
  const x = (v) => left + 10 + (v + 0.1) / 0.75 * (W - left - 20);
  const svg = chart(W, H, rows.map((r) => `${r[0]}: ${r[1]}, interval ${r[2]} to ${r[3]}`).join(". "));
  for (const t of [0, 0.2, 0.4, 0.6]) svg.append(line(x(t), 0, x(t), H - 28, t ? "grid" : "axis"), label(x(t), H - 8, String(t), "quiet", "middle"));
  rows.forEach(([name, value, lo, hi], i) => {
    const y = i * gap + (small ? 38 : 24);
    svg.append(small ? label(0, y - 16, name, "bold halo") : label(0, y + 5, name, "bold"), make("g", { class: "agree-row", style: `--from: ${(x(0) - x(value)).toFixed(0)}px; --wait: ${i * 90}ms` },
      make("line", { x1: x(lo), x2: x(hi), y1: y, y2: y, stroke: "#000", "stroke-width": 2 }),
      make("circle", { cx: x(value), cy: y, r: 7 }),
      label(Math.max(x(hi), x(value) + 7) + 8, y + 5, value.toFixed(2).replace("-", "−"), "halo")));
  });
  $("#agree-chart").replaceChildren(svg);
}

function drawAll() {
  drawGaps();
  drawVotes();
  drawDays();
  drawAgreement();
  play(false);
}
narrow.addEventListener("change", drawAll);
drawAll();

// --- Scenes -----------------------------------------------------------------------------------

// A pinned chart with cards. `enter(i)` is called when card i becomes the current one, -1 before the first.
function scene(scrolly, enter) {
  const pinned = scrolly.querySelector(".pinned");
  const cards = [...scrolly.querySelectorAll(".steps p")];
  let current = null;
  scrolly.classList.add("moving");
  const place = () => {
    const top = Math.max(8, (innerHeight - pinned.offsetHeight) / 2);
    pinned.style.top = `${top}px`;
    // The chart stays until the last card has left the screen, so what follows sits right under it.
    cards.at(-1).style.marginBottom = `${top + pinned.offsetHeight}px`;
    const line = innerHeight * 0.8;
    let now = -1;
    cards.forEach((card, i) => { if (card.getBoundingClientRect().top < line) now = i; });
    // Past the last card the whole chart is shown again, ready to explore.
    if (cards.at(-1).getBoundingClientRect().bottom < innerHeight * 0.1) now = cards.length;
    if (now !== current) enter(current = now);
  };
  return place;
}

const onScroll = [];
const bar = $(".progress");
onScroll.push(() => {
  const story = $("#story").getBoundingClientRect();
  bar.style.transform = `scaleX(${clamp(scrollY / Math.max(1, scrollY + story.bottom - innerHeight), 0, 1)})`;
});

if (moves) {
  const gaps = $("#gap-scrolly");
  onScroll.push(scene(gaps, (i) => { gaps.dataset.step = i < 0 ? 0 : i; }));
  const days = $("#days-scrolly");
  onScroll.push(scene(days, (i) => {
    const until = [0, 11, 12, 14, 14][i + 1];
    countDays(until);
    if (until) pickDay(until - 1);
  }));
  $$(".spot-art > *").forEach((shape) => shape.setAttribute("pathLength", 1));
}
whenSeen($("#gap-chart"), (instantly) => landGaps(instantly));
whenSeen($("#votes-chart"), (instantly) => spreadVotes(instantly));
whenSeen($("#run-chart"), (instantly) => { if (!instantly) play(true); });
$$(".prose strong, .bars, .wipe, .spot-art, #agree-chart").forEach((element) => whenSeen(element, () => element.classList.add("seen")));
addEventListener("beforeprint", () => { if (moves) { $("#gap-scrolly").dataset.step = 4; daysShown = 14; drawDays(); } });

let queued = false;
const update = () => { queued = false; onScroll.forEach((act) => act()); };
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
addEventListener("scroll", queue, { passive: true });
addEventListener("resize", queue);
update();
