// Reproduce the DFG benchmark "flow around a cylinder" (Schaefer & Turek 1996).
//   node tools/benchmark.mjs <2D-1|2D-2> <cells per diameter> [mean speed]
import { benchmarkChannel } from "../web/js/lbm.js";

const [which, cellsText, speedText] = process.argv.slice(2);
const D = Number(cellsText);
const steady = which === "2D-1";
const meanSpeed = Number(speedText ?? 0.05);
const sim = benchmarkChannel({ cells: D, reynolds: steady ? 20 : 100, meanSpeed });
const unit = D / meanSpeed; // steps for the mean flow to travel one diameter
const started = performance.now();
const warm = Math.round((steady ? 40 : 80) * unit);
const watch = steady ? 1 : Math.round(14 * unit);
for (let s = 0; s < warm; s += 1) sim.step();
const cd = [];
const cl = [];
for (let s = 0; s < watch; s += 1) {
  sim.step();
  const c = sim.coefficients(D);
  cd.push(c.cd);
  cl.push(c.cl);
}
const out = { case: which, cells: D, meanSpeed, cdMax: Math.max(...cd), clMax: Math.max(...cl) };
if (steady) {
  const y = 2 * D - 0.5;
  const at = (x) => {
    const [j, i] = [Math.floor(y), Math.floor(x)];
    const p = (a, b) => sim.rho[b * sim.nx + a] / 3;
    const [s, t] = [x - i, y - j];
    return (1 - t) * ((1 - s) * p(i, j) + s * p(i + 1, j)) + t * ((1 - s) * p(i, j + 1) + s * p(i + 1, j + 1));
  };
  // Pressure is sampled one cell off the surface and carried to it linearly.
  const [a, b] = [1.5 * D - 0.5, 2.5 * D - 0.5];
  const front = 2 * at(a - 1) - at(a - 2);
  const back = 2 * at(b + 1) - at(b + 2);
  out.dp = ((front - back) / meanSpeed ** 2) * 0.2 ** 2;
} else {
  const up = [];
  for (let k = 1; k < cl.length; k += 1) if (cl[k - 1] < 0 && cl[k] >= 0) up.push(k - cl[k] / (cl[k] - cl[k - 1]));
  out.strouhal = (D * (up.length - 1)) / (up.at(-1) - up[0]) / meanSpeed;
}
out.steps = sim.steps;
out.seconds = Math.round((performance.now() - started) / 1000);
console.log(JSON.stringify(out));
