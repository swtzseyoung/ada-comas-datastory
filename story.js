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

// --- The second time around: where each first answer went ---------------------------------------
// Replaces the bar chart (kept in the page for readers without JavaScript) with a flow chart.
// Counts: handoff/next_logs.json, same_visitor.table_first_by_second, in the order funny, somewhat, not.
{
  const figure = document.getElementById("c33t")?.closest("figure");
  if (figure) {
    const answers = ["Funny", "Somewhat funny", "Not funny"];
    const kinds = ["high", "mid", "low"];
    const counts = [[1536, 779, 607], [300, 3023, 2585], [158, 813, 29239]]; // [first][second]
    const total = 39040;
    const firstTotals = counts.map((row) => row.reduce((a, b) => a + b, 0));
    const secondTotals = answers.map((_, j) => counts.reduce((sum, row) => sum + row[j], 0));
    const readout = document.createElement("p");
    readout.className = "flow-say";
    readout.setAttribute("aria-live", "polite");
    readout.textContent = "Tap, point at or tab to a band to see its count.";

    const draw = (width, height, left, right, small) => {
      const svg = chart(width, height, "First and second answer when one visit rated both copies of a caption");
      svg.classList.add(small ? "chart-narrow" : "chart-wide", "flow-chart");
      const top = 40, gap = 26, bar = 12;
      const k = (height - top - 8 - 2 * gap) / total;
      const stack = (totals) => { let y = top; return totals.map((t) => { const at = y; y += t * k + gap; return at; }); };
      const leftAt = stack(firstTotals), rightAt = stack(secondTotals);
      const out = [...leftAt], into = [...rightAt];
      svg.append(label(small ? 0 : left + bar, top - 16, "First answer", "tick strong", small ? "start" : "end"),
                 label(small ? width : right, top - 16, "Second answer", "tick strong", small ? "end" : "start"));
      counts.forEach((row, i) => row.forEach((n, j) => {
        const h = n * k, ya = out[i], yb = into[j];
        out[i] += h; into[j] += h;
        const xa = left + bar, xb = right, xm = (xa + xb) / 2;
        const d = `M${xa} ${ya}C${xm} ${ya} ${xm} ${yb} ${xb} ${yb}L${xb} ${yb + h}C${xm} ${yb + h} ${xm} ${ya + h} ${xa} ${ya + h}Z`;
        const text = `First ${answers[i].toLowerCase()}, then ${answers[j].toLowerCase()}: ${number(n)} cases, `
          + `${Math.round((100 * n) / firstTotals[i])}% of those whose first answer was ${answers[i].toLowerCase()}`;
        const band = make("path", { d, class: `flow from-${kinds[i]}${i === j ? " same" : ""}`, tabindex: 0 }, make("title", {}, text));
        const show = () => { readout.textContent = `${text}.`; };
        band.addEventListener("pointerenter", show);
        band.addEventListener("focus", show);
        band.addEventListener("click", show);
        svg.append(band);
      }));
      [[leftAt, firstTotals, left, "end", -8], [rightAt, secondTotals, right, "start", bar + 8]].forEach(([at, totals, x, anchor, dx]) => {
        answers.forEach((name, i) => {
          const h = totals[i] * k, mid = at[i] + h / 2;
          svg.append(make("rect", { x, y: at[i], width: bar, height: h, class: `answer-${kinds[i]}` }),
                     label(x + dx, mid - 2, small && name === "Somewhat funny" ? "Somewhat" : name, "tick strong", anchor),
                     label(x + dx, mid + 15, number(totals[i]), "tick", anchor));
        });
      });
      return svg;
    };

    const intro = document.createElement("p");
    intro.className = "flow-sub";
    intro.textContent = "Each band follows one first answer to one second answer, and its width is the number of cases. Faded bands kept the same answer. Solid bands changed it.";
    figure.classList.add("alluvial");
    figure.querySelectorAll(":scope > svg, :scope > .key").forEach((old) => old.remove());
    figure.querySelector("h3").after(intro, draw(800, 430, 150, 638, false), draw(350, 470, 78, 260, true), readout);
  }
}

// --- Attention by contest: one bar per contest, rising from the equal share of 10% ---------------
// Shares: handoff/story_verification.json, top_tenth_vote_share (per mille). The static chart in the
// page stays for readers without JavaScript.
{
  const figure = document.getElementById("c13t")?.closest("figure");
  if (figure) {
    const raw = [510,159,511,164,512,170,513,170,514,234,515,182,516,190,517,212,518,202,519,224,520,238,521,240,522,240,523,231,524,187,526,154,527,156,528,132,529,162,530,170,531,206,532,157,533,168,534,181,535,168,536,165,537,173,538,186,539,173,541,183,542,162,543,157,544,178,545,174,546,172,547,184,548,174,549,172,550,174,551,216,552,168,553,162,554,226,555,157,556,204,557,161,558,194,559,339,560,433,561,453,562,305,563,273,564,394,565,267,566,308,567,441,568,428,569,367,570,361,571,475,572,303,573,478,574,492,575,612,576,314,577,586,578,581,579,445,580,560,581,294,582,475,583,489,584,508,585,410,586,500,587,427,588,388,589,422,590,471,591,784,592,804,593,400,594,424,595,378,596,272,597,601,598,460,599,617,600,766,601,395,602,519,603,510,604,323,605,444,606,244,607,446,608,414,609,438,610,483,611,435,612,454,613,410,614,429,615,432,616,477,617,435,618,506,619,365,620,478,621,444,622,201,623,468,624,458,625,497,626,440,627,486,628,470,629,459,630,500,631,491,632,533,633,490,634,479,635,114,636,108,637,111,638,113,639,111,640,109,641,114,642,110,643,112,644,110,645,115,646,110,647,110,648,113,649,114,650,114,651,111,652,114,653,113,654,112,655,114,656,114,657,111,658,113,659,114,660,448,661,395,662,526,663,444,664,490,665,550,666,399,667,496,668,502,669,428,670,499,671,571,672,471,673,479,674,504,675,480,676,488,677,508,678,423,679,433,680,445,681,486,682,500,683,531,684,513,685,494,686,452,687,440,688,559,689,534,690,180,691,450,692,527,693,565,694,488,695,359,696,500,697,567,698,470,699,576,700,493,701,530,702,522,703,534,704,567,705,547,706,543,707,434,708,509,709,512,710,484,711,551,712,505,713,439,714,483,715,551,716,234,717,462,718,565,719,479,720,489,721,546,722,463,723,511,724,534,725,487,726,458,727,469,728,492,729,514,730,206,731,450,732,539,733,438,734,403,735,437,736,458,737,422,738,469,739,494,740,395,741,287,742,170,743,152,744,198,745,367,746,356,747,394,748,358,749,416,750,394,751,399,752,481,753,321,754,384,755,368,756,340,757,394,758,390,759,309,760,380,761,329,762,430,763,361,764,374,765,329,766,402,767,388,768,402,769,389,770,387,771,354,772,370,773,351,774,367,775,358,776,357,777,372,778,345,779,406,780,384,781,345,782,390,783,346,784,483,785,290,786,399,787,336,788,389,789,301,790,455,791,349,792,357,793,387,794,372,795,374,796,391,797,406,798,406,799,398,800,332,801,305,802,390,803,353,804,332,805,329,806,382,807,319,808,423,809,334,810,312,811,354,812,372,813,350,814,354,815,334,816,382,817,303,818,296,819,363,820,313,821,340,822,335,823,290,824,340,825,353,826,337,827,361,828,370,829,346,830,378,831,481,832,323,833,338,834,423,835,454,836,455,837,310,838,304,839,350,840,300,841,355,842,340,843,340,844,331,845,336,846,414,847,276,848,308,849,307,850,179,851,293,852,290,853,306,854,343,855,329,856,398,857,286,858,339,859,312,860,308,861,308,862,336,863,342,864,294,865,273,866,357,867,319,868,299,869,291,870,307,871,305,872,348,873,347,874,326,875,322,876,291,877,321,878,366,879,336,880,302,881,291,882,331,883,317,884,340,885,300,886,317,887,280,888,339,889,298,890,319,891,367,892,357,893,414,894,312,895,352];
    const rows = [];
    for (let i = 0; i < raw.length; i += 2) rows.push({ contest: raw[i], share: raw[i + 1] / 1000 });
    const groups = [
      { key: "first", name: "First rule, 542–558", test: (c) => c >= 542 && c <= 558 },
      { key: "second", name: "Refined rule, 559–586", test: (c) => c >= 559 && c <= 586 },
      { key: "even", name: "Nearly even, 635–659", test: (c) => c >= 635 && c <= 659 },
      { key: "other", name: "Other contests", test: () => true },
    ];
    rows.forEach((row) => { row.group = groups.find((g) => g.test(row.contest)).key; });
    const readout = document.createElement("p");
    readout.className = "flow-say";
    readout.setAttribute("aria-live", "polite");
    readout.textContent = "Point at or tap a bar to see its contest.";

    const draw = (width, small) => {
      const height = small ? 300 : 330, left = small ? 36 : 46, right = width - 6, top = 30, base = height - 64;
      const lo = 505, hi = 900;
      const x = (c) => left + ((c - lo) / (hi - lo)) * (right - left);
      const y = (s) => base - (s / 0.85) * (base - top);
      const svg = chart(width, height, "Share of votes that went to the top tenth of captions in each contest");
      svg.classList.add(small ? "chart-narrow" : "chart-wide", "attention-chart");
      [0, 0.2, 0.4, 0.6, 0.8].forEach((s) => svg.append(line(left, y(s), right, y(s), "grid"),
        label(left - 8, y(s) + 5, `${Math.round(s * 100)}%`, "tick", "end")));
      const w = Math.max(0.8, (x(1) - x(0)) * 0.72);
      rows.forEach((row) => {
        const bar = make("rect", { x: x(row.contest) - w / 2, y: y(row.share), width: w, height: Math.max(0.5, y(0.1) - y(row.share)),
          class: `att att-${row.group}`, "data-group": row.group }, make("title", {}, `Contest ${row.contest}: ${Math.round(row.share * 100)}%`));
        if (row.share < 0.1) { bar.setAttribute("y", y(0.1)); bar.setAttribute("height", y(row.share) - y(0.1)); }
        const show = () => { readout.textContent = `Contest ${row.contest}: the top tenth of captions got ${Math.round(row.share * 100)}% of the votes.`; };
        bar.addEventListener("pointerenter", show);
        bar.addEventListener("click", show);
        svg.append(bar);
      });
      svg.append(make("line", { x1: left, y1: y(0.1), x2: right, y2: y(0.1), class: "att-equal" }),
                 label(right, y(0.1) + 18, small ? "10%: equal shares" : "10%: every caption gets the same", "note halo", "end"),
                 line(left, base, right, base, "axis"));
      [510, 600, 700, 800, 895].forEach((c) => svg.append(label(x(c), base + 18, String(c), "tick", c === 895 ? "end" : "middle")));
      const peak = rows.reduce((a, b) => (b.share > a.share ? b : a));
      svg.append(line(x(peak.contest), y(peak.share) - 4, x(peak.contest) + 18, y(peak.share) - 4, "att-lead"),
                 label(x(peak.contest) + 22, y(peak.share), `Contest ${peak.contest}: ${Math.round(peak.share * 100)}%`, "note strong halo"));
      const evenMid = x(647);
      svg.append(line(evenMid, y(0.12), evenMid, y(0.22), "att-lead"),
                 label(evenMid - 4, y(0.25), "Nearly even", "note strong halo", "start"));
      const b0 = x(542), b1 = x(619), by = base + 34;
      svg.append(make("path", { d: `M${b0} ${by - 6}V${by}H${b1}V${by - 6}`, class: "att-bracket" }),
                 label(small ? b0 : (b0 + b1) / 2, by + 18, small ? "10,258 of 10,260 pairs" : "10,258 of the 10,260 identical pairs", "note strong", small ? "start" : "middle"));
      svg.append(label(right, by + 18, "Contest number", "label", "end"));
      return svg;
    };

    const chips = document.createElement("div");
    chips.className = "att-chips";
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Highlight a group of contests");
    const pick = (key) => {
      figure.dataset.only = key;
      chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.key === key)));
    };
    [{ key: "all", name: "All" }, ...groups].forEach((g) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.key = g.key;
      button.innerHTML = g.key === "all" ? "All" : `<i class="att-${g.key}"></i>${g.name}`;
      button.addEventListener("click", () => pick(g.key));
      chips.append(button);
    });
    figure.classList.add("attention");
    figure.querySelectorAll(":scope > svg").forEach((old) => old.remove());
    figure.querySelector("h3").after(chips, draw(800, false), draw(350, true), readout);
    pick("all");
  }
}
