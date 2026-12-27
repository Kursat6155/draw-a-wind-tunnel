import {
  AREA, CENTRE, D, NX, NY, PAYLOAD, decode, encode, fromShape, paint, solidOf, teardrop, weight,
} from "./tunnel.js";
import { BARE_CD, RECORD_CD } from "./record.js";

const $ = (id) => document.getElementById(id);
const PAGE = "https://kursat6155.github.io/draw-a-wind-tunnel/";
const VIEW = { x: 6, w: 10 * D }; // columns shown on the page
const canvas = $("tunnel");
const ctx = canvas.getContext("2d");
const image = document.createElement("canvas");
image.width = VIEW.w;
image.height = NY;

let material = new Uint8Array(NX * NY);
let field = null;
let undo = [];
let solid = solidOf(material);
let dirty = true;
let erase = false;
let job = 0;
let measuring = false;
let result = null;
let best = null;
let cursor = null;
let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;

const worker = new Worker("js/worker.js", { type: "module" });

const change = (cd) => {
  const x = 100 * (1 - cd / BARE_CD);
  return Math.abs(x) < 0.05 ? "the same drag as the bare payload" : `${Math.abs(x).toFixed(1)}% ${x > 0 ? "less" : "more"} drag than the bare payload`;
};

function draw() {
  if (dirty) {
    solid = solidOf(material);
    dirty = false;
  }
  const b = image.getContext("2d");
  const data = b.createImageData(VIEW.w, NY);
  for (let y = 0; y < NY; y += 1) {
    for (let x = 0; x < VIEW.w; x += 1) {
      const c = y * NX + x + VIEW.x;
      const w = field ? Math.max(-1, Math.min(1, field[c] * 11)) : 0;
      const t = Math.sqrt(Math.abs(w));
      const [r, g, bl] = w > 0 ? [207, 74, 20] : [20, 92, 170];
      data.data.set([250 + (r - 250) * t, 250 + (g - 250) * t, 247 + (bl - 247) * t, 255], 4 * (y * VIEW.w + x));
    }
  }
  b.putImageData(data, 0, 0);
  const ratio = Math.min(2, devicePixelRatio || 1);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round((width * NY) / VIEW.w);
  if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
  const s = width / VIEW.w;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(image, 0, 0, width, height);
  for (let y = 0; y < NY; y += 1) {
    for (let x = 0; x < VIEW.w; x += 1) {
      const c = y * NX + x + VIEW.x;
      if (!solid[c]) continue;
      ctx.fillStyle = PAYLOAD[c] ? "#f2b90f" : "#1b2530";
      ctx.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s) + 0.5, Math.ceil(s) + 0.5);
    }
  }
  ctx.strokeStyle = "#8a949e";
  ctx.lineWidth = ratio;
  ctx.setLineDash([5 * ratio, 5 * ratio]);
  ctx.strokeRect((AREA.x0 - VIEW.x) * s, AREA.y0 * s, (AREA.x1 - AREA.x0) * s, (AREA.y1 - AREA.y0) * s);
  ctx.setLineDash([]);
  if (cursor) {
    ctx.strokeStyle = "#1b2530";
    ctx.lineWidth = 1.5 * ratio;
    ctx.beginPath();
    ctx.arc((cursor[0] - VIEW.x + 0.5) * s, (cursor[1] + 0.5) * s, (radius() + 0.4) * s, 0, 2 * Math.PI);
    ctx.stroke();
  }
}

const radius = () => Number($("size").value);

function stroke(x, y) {
  dirty = true;
  paint(material, x, y, radius(), !erase);
  if ($("mirror").checked) paint(material, x, NY - 1 - y, radius(), !erase);
}

function changed() {
  dirty = true;
  measuring = false;
  result = null;
  worker.postMessage({ kind: "shape", material });
  history.replaceState(null, "", weight(material) ? `#${encode(material)}` : location.pathname + location.search);
  show();
}

function remember() {
  undo.push(material.slice());
  if (undo.length > 60) undo.shift();
}

function show(text) {
  $("undo").disabled = !undo.length;
  $("measure").disabled = measuring;
  $("measure").textContent = measuring ? "Measuring\u2026" : "Measure the drag";
  $("copy").disabled = !result;
  $("bar").hidden = !measuring;
  $("add").setAttribute("aria-pressed", !erase);
  $("erase").setAttribute("aria-pressed", erase);
  $("best").textContent = best ? `Your best: ${(100 * (1 - best / BARE_CD)).toFixed(1)}% less.` : "";
  if (text) $("status").innerHTML = text;
  else if (result) {
    const beaten = result.reliable && result.cd < RECORD_CD - 5e-5;
    $("status").innerHTML = `<strong>${change(result.cd)[0].toUpperCase()}${change(result.cd).slice(1)}.</strong> Drag coefficient ${result.cd.toFixed(4)}.`
      + (result.reliable ? "" : " Rough value: the flow gets too fast for this grid.")
      + (beaten ? ' That beats the record. <a id="submit">Send it in</a>.' : "");
    if (beaten) {
      const body = `Drag coefficient: ${result.cd.toFixed(4)}\nDesign: ${location.href}\n`;
      $("submit").href = `https://github.com/Kursat6155/draw-a-wind-tunnel/issues/new?title=${encodeURIComponent(`New record: ${result.cd.toFixed(4)}`)}&body=${encodeURIComponent(body)}`;
    }
  } else if (!measuring) {
    $("status").textContent = weight(material)
      ? "Shape changed. Measure it to get the official number."
      : "Draw a dark shape around the yellow payload. Can you lower its drag?";
  }
}

worker.onmessage = ({ data }) => {
  if (data.kind === "frame") {
    field = data.field;
    if (data.progress !== undefined && measuring) $("bar").value = data.progress;
    if (data.cd && !measuring) $("live").textContent = data.cd.toFixed(2);
    draw();
  } else if (data.kind === "result" && data.job === job && measuring) {
    measuring = false;
    if (!Number.isFinite(data.cd)) {
      show("The calculation broke down for this shape: the flow gets too fast for the grid. Try a smoother one.");
      return;
    }
    result = data;
    if (weight(material) && data.cd < BARE_CD && (best === null || data.cd < best)) best = data.cd;
    show();
  }
};

let last = null;
function position(e) {
  const r = canvas.getBoundingClientRect();
  return [Math.floor(((e.clientX - r.left) / r.width) * VIEW.w) + VIEW.x, Math.floor(((e.clientY - r.top) / r.height) * NY)];
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  remember();
  last = position(e);
  stroke(...last);
  draw();
};
canvas.onpointermove = (e) => {
  cursor = position(e);
  if (last) {
    const n = Math.max(Math.abs(cursor[0] - last[0]), Math.abs(cursor[1] - last[1]), 1);
    for (let k = 1; k <= n; k += 1) {
      stroke(Math.round(last[0] + ((cursor[0] - last[0]) * k) / n), Math.round(last[1] + ((cursor[1] - last[1]) * k) / n));
    }
    last = cursor;
  }
  draw();
};
canvas.onpointerup = canvas.onpointercancel = () => {
  if (last) changed();
  last = null;
};
canvas.onpointerleave = () => { cursor = null; draw(); };
canvas.onkeydown = (e) => {
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!move && e.key !== " " && e.key !== "Enter") return;
  e.preventDefault();
  cursor ??= [Math.round(CENTRE[0] + D), Math.round(CENTRE[1])];
  if (move) {
    cursor = [
      Math.min(AREA.x1 - 1, Math.max(AREA.x0, cursor[0] + move[0])),
      Math.min(AREA.y1 - 1, Math.max(AREA.y0, cursor[1] + move[1])),
    ];
    $("live-cursor").textContent = `Brush at ${cursor[0]}, ${cursor[1]}`;
  } else {
    remember();
    stroke(...cursor);
    changed();
  }
  draw();
};

const PRESETS = {
  bare: () => new Uint8Array(NX * NY),
  tail: () => teardrop(2),
  nose: () => teardrop(2, true),
  plate: () => fromShape((u, v) => u > 0 && u < 2 && Math.abs(v) < 0.07),
  box: () => fromShape((u, v) => Math.abs(u) < 0.6 && Math.abs(v) < 0.6),
};
$("preset").onchange = (e) => {
  if (!PRESETS[e.target.value]) return;
  remember();
  material = PRESETS[e.target.value]();
  e.target.value = "";
  changed();
};
$("add").onclick = () => { erase = false; show(result ? undefined : $("status").innerHTML); };
$("erase").onclick = () => { erase = true; show(result ? undefined : $("status").innerHTML); };
$("undo").onclick = () => { material = undo.pop(); changed(); };
$("pause").onclick = () => {
  paused = !paused;
  worker.postMessage({ kind: "running", value: !paused });
  $("pause").textContent = paused ? "Run" : "Pause";
};
$("measure").onclick = () => {
  job += 1;
  measuring = true;
  result = null;
  $("bar").value = 0;
  worker.postMessage({ kind: "measure", material, job });
  show("Restarting the tunnel and averaging the force\u2026");
};
$("copy").onclick = async () => {
  const text = `My shape has ${change(result.cd)}. Can you do better?\n${PAGE}${location.hash}`;
  try {
    await navigator.clipboard.writeText(text);
    $("copy").textContent = "Copied";
    setTimeout(() => { $("copy").textContent = "Copy my result"; }, 1500);
  } catch {
    $("share").hidden = false;
    $("share").value = text;
    $("share").select();
  }
};
addEventListener("resize", draw);

function load() {
  const design = decode(location.hash.slice(1));
  if (design) material = design;
  dirty = true;
  worker.postMessage({ kind: "shape", material });
  show(design ? undefined : "This link holds no valid shape. Draw your own.");
}
addEventListener("hashchange", () => { undo = []; load(); });
load();
if (paused) {
  $("pause").textContent = "Run";
  setTimeout(() => worker.postMessage({ kind: "running", value: false }), 2500);
}
draw();
