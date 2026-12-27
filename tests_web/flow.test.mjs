import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { Channel, benchmarkChannel, circleDistance } from "../web/js/lbm.js";
import {
  AREA, NX, NY, PAYLOAD, createTunnel, decode, encode, paint, solidOf, teardrop, weight,
} from "../web/js/tunnel.js";

const near = (a, b, rel) => assert.ok(Math.abs(a / b - 1) < rel, `${a} vs ${b}`);

test("empty channel keeps the exact parabolic profile", () => {
  const [nx, ny, meanSpeed, viscosity] = [80, 20, 0.05, 0.05];
  const sim = new Channel({ nx, ny, meanSpeed, viscosity });
  for (let s = 0; s < 6000; s += 1) sim.step();
  for (let j = 0; j < ny; j += 1) {
    const s = (j + 0.5) / ny;
    const c = j * nx + 40;
    assert.ok(Math.abs(sim.ux[c] - 6 * meanSpeed * s * (1 - s)) < 2e-4 * meanSpeed * 20, `row ${j}`);
    assert.ok(Math.abs(sim.uy[c]) < 1e-5);
  }
  // Pressure drop of plane Poiseuille flow: 12 mu U / H^2 per unit length.
  const p = (x) => sim.rho[10 * nx + x] / 3;
  near((p(20) - p(60)) / 40, (12 * viscosity * meanSpeed) / ny ** 2, 0.01);
});

test("benchmark 2D-1 (steady, Re 20): drag and lift near the published range", () => {
  const sim = benchmarkChannel({ cells: 10, reynolds: 20, meanSpeed: 0.1 });
  for (let s = 0; s < 6000; s += 1) sim.step();
  const { cd, cl } = sim.coefficients(10);
  near(cd, 5.58, 0.01); // published 5.57 to 5.59
  near(cl, 0.0107, 0.1); // published 0.0104 to 0.0110
});

test("force on the obstacle balances the channel: pressure drop minus wall friction", () => {
  const sim = benchmarkChannel({ cells: 10, reynolds: 20, meanSpeed: 0.1 });
  for (let s = 0; s < 6000; s += 1) sim.step();
  const { nx, ny } = sim;
  const viscosity = sim.viscosity;
  const flux = (x) => {
    let total = 0;
    for (let j = 0; j < ny; j += 1) total += sim.rho[j * nx + x] / 3 + sim.ux[j * nx + x] ** 2;
    return total;
  };
  let friction = 0;
  for (let x = 5; x < 150; x += 1) {
    for (const [a, b] of [[0, 1], [ny - 1, ny - 2]]) {
      const [u1, u2] = [sim.ux[a * nx + x], sim.ux[b * nx + x]];
      friction += viscosity * (3 * u1 - u2 / 3); // one-sided slope at half a cell
    }
  }
  near((flux(5) - flux(149)) - friction, sim.drag, 0.03);
});

test("distance to a circle along a link is exact", () => {
  const distance = circleDistance(10, 10, 3);
  assert.ok(Math.abs(distance(6, 10, 1, 0) * 1 - 1) < 1e-12);
  assert.ok(Math.abs(distance(6.5, 10, 1, 0) - 0.5) < 1e-12);
});

test("designs survive encoding, and the payload is never part of them", () => {
  const m = teardrop(2);
  paint(m, 90, 25, 3, true);
  const back = decode(encode(m));
  assert.equal(encode(back), encode(m));
  assert.equal(weight(back), weight(m));
  assert.deepEqual(solidOf(back), solidOf(m));
  assert.ok(back.every((v, c) => !v || !PAYLOAD[c]));
  for (const bad of ["zzzz.zzzz", "A", "1..2", "<b>", "99999"]) assert.equal(decode(bad), null, bad);
  assert.equal(weight(decode("")), 0);
});

test("closed pockets become solid", () => {
  const m = new Uint8Array(NX * NY);
  for (let k = 0; k < 9; k += 1) for (const [x, y] of [[80 + k, 24], [80 + k, 32], [80, 24 + k], [88, 24 + k]]) m[y * NX + x] = 1;
  const inside = 28 * NX + 84;
  assert.equal(solidOf(m)[inside], 1);
  m[24 * NX + 84] = 0;
  assert.equal(solidOf(m)[inside], 0);
});

test("paint stays inside the allowed area", () => {
  const m = new Uint8Array(NX * NY);
  for (const [x, y] of [[0, 0], [NX - 1, NY - 1], [AREA.x0, AREA.y0], [AREA.x1, AREA.y1]]) paint(m, x, y, 5, true);
  m.forEach((v, c) => {
    if (!v) return;
    const [x, y] = [c % NX, Math.floor(c / NX)];
    assert.ok(x >= AREA.x0 && x < AREA.x1 && y >= AREA.y0 && y < AREA.y1);
  });
});

test("the tunnel stays stable when the shape changes while it runs", () => {
  const sim = createTunnel(teardrop(3));
  for (let s = 0; s < 800; s += 1) sim.step();
  sim.setSolid(solidOf(new Uint8Array(NX * NY)));
  for (let s = 0; s < 800; s += 1) sim.step();
  const wall = new Uint8Array(NX * NY);
  for (let y = AREA.y0; y < AREA.y1; y += 1) wall[y * NX + AREA.x0] = 1;
  sim.setSolid(solidOf(wall));
  let limited = 0;
  for (let s = 0; s < 1500; s += 1) {
    sim.step();
    limited += sim.limited;
  }
  assert.ok(limited > 0, "a wall this high must trip the safety valve");
  assert.ok(Number.isFinite(sim.drag) && sim.ux.every((u) => Math.abs(u) < 1));
});

test("a normal shape never touches the safety valve", () => {
  const sim = createTunnel(teardrop(2));
  let limited = 0;
  for (let s = 0; s < 4000; s += 1) {
    sim.step();
    limited += sim.limited;
  }
  assert.equal(limited, 0);
});

test("the page, README and results agree", { skip: !existsSync("results/benchmark.json") }, () => {
  const { runs } = JSON.parse(readFileSync("results/benchmark.json"));
  for (const file of ["README.md", "web/index.html"]) {
    const text = readFileSync(file, "utf8");
    for (const v of Object.values(runs.at(-1).shown)) assert.ok(text.includes(v), `${file} lacks ${v}`);
  }
});
