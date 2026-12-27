// The drag challenge: a fixed round payload, and material you may add around it.
import { Channel } from "./lbm.js";

export const D = 16; // payload diameter in cells
export const NX = 16 * D;
export const NY = 4 * D;
export const REYNOLDS = 100; // from the mean speed and the payload diameter
export const MEAN_SPEED = 0.1;
export const CENTRE = [3 * D - 0.5, NY / 2 - 0.5];
// Where material may go: 7 by 1.5 payload diameters. In narrower gaps the flow gets too fast
// for this grid and the calculation breaks down.
export const AREA = { x0: D, x1: 8 * D, y0: NY / 2 - 0.75 * D, y1: NY / 2 + 0.75 * D };
const UNIT = D / MEAN_SPEED; // steps for the mean flow to travel one diameter
export const WARM = 60 * UNIT;
export const AVERAGE = 40 * UNIT;

const forEachCell = (action) => {
  for (let y = 0; y < NY; y += 1) for (let x = 0; x < NX; x += 1) action(x, y, y * NX + x);
};

export const PAYLOAD = new Uint8Array(NX * NY);
forEachCell((x, y, c) => {
  PAYLOAD[c] = (x - CENTRE[0]) ** 2 + (y - CENTRE[1]) ** 2 < (D / 2) ** 2 ? 1 : 0;
});

export const allowed = (x, y) => x >= AREA.x0 && x < AREA.x1 && y >= AREA.y0 && y < AREA.y1;

export function paint(material, x, y, radius, add) {
  for (let j = Math.floor(y - radius); j <= y + radius; j += 1) {
    for (let i = Math.floor(x - radius); i <= x + radius; i += 1) {
      if ((i - x) ** 2 + (j - y) ** 2 <= radius * radius && allowed(i, j)) material[j * NX + i] = add ? 1 : 0;
    }
  }
}

export function fromShape(inside) {
  const material = new Uint8Array(NX * NY);
  forEachCell((x, y, c) => {
    const u = (x - CENTRE[0]) / D;
    const v = (y - CENTRE[1]) / D;
    if (allowed(x, y) && inside(u, v)) material[c] = 1;
  });
  return material;
}

// A round nose with straight sides that meet at a tail, `tail` diameters behind the centre.
export function teardrop(tail, forward = false) {
  const touch = 0.25 / tail; // where the tangent leaves the circle
  return fromShape((u0, v) => {
    const u = forward ? -u0 : u0;
    const half = Math.sqrt(0.25 - touch * touch);
    return u > touch && u < tail && Math.abs(v) < (half * (tail - u)) / (tail - touch);
  });
}

// Everything the outside flow cannot reach is solid, so closed pockets are filled.
export function solidOf(material) {
  const solid = new Uint8Array(NX * NY).fill(1);
  const open = (c) => solid[c] && !material[c] && !PAYLOAD[c];
  const queue = [0];
  solid[0] = 0;
  while (queue.length) {
    const c = queue.pop();
    const x = c % NX;
    for (const n of [x > 0 ? c - 1 : -1, x < NX - 1 ? c + 1 : -1, c - NX, c + NX]) {
      if (n >= 0 && n < NX * NY && open(n)) {
        solid[n] = 0;
        queue.push(n);
      }
    }
  }
  return solid;
}

export function createTunnel(material) {
  const sim = new Channel({
    nx: NX, ny: NY, meanSpeed: MEAN_SPEED, viscosity: (MEAN_SPEED * D) / REYNOLDS, solid: solidOf(material),
  });
  // A small fixed push breaks the symmetry, so that vortices start at the same moment every time.
  forEachCell((x, y, c) => {
    if (sim.solid[c] || x < 5 * D || x >= 6 * D) return;
    sim.uy[c] = 0.02;
    sim.equilibrium(c, 1, sim.ux[c], 0.02);
  });
  return sim;
}

// The official number: same start, same steps, only + - * / in the solver, so every
// computer gets the same result. `each` is called now and then and may stop the run.
export function* measurement(material) {
  const sim = createTunnel(material);
  let sum = 0;
  let peak = 0;
  let reliable = true;
  for (let s = 0; s < WARM + AVERAGE; s += 1) {
    sim.step();
    if (s >= WARM) {
      const { cd, cl } = sim.coefficients(D);
      if (sim.limited) reliable = false;
      sum += cd;
      peak = Math.max(peak, Math.abs(cl));
    }
    if (s % 200 === 199 && !Number.isFinite(sim.drag)) return { cd: NaN, cl: NaN, sim };
    if (s % 200 === 199) yield { progress: s / (WARM + AVERAGE), sim };
  }
  return { cd: sum / AVERAGE, cl: peak, reliable, sim };
}

export function measure(material) {
  const run = measurement(material);
  for (;;) {
    const { done, value } = run.next();
    if (done) return value;
  }
}

// Designs as short text: run lengths in base 36 over the allowed area.
export function encode(material) {
  const runs = [];
  let value = 0;
  let length = 0;
  for (let y = AREA.y0; y < AREA.y1; y += 1) {
    for (let x = AREA.x0; x < AREA.x1; x += 1) {
      const c = y * NX + x;
      const m = material[c] && !PAYLOAD[c] ? 1 : 0;
      if (m === value) length += 1;
      else {
        runs.push(length.toString(36));
        value = m;
        length = 1;
      }
    }
  }
  if (value) runs.push(length.toString(36));
  return runs.join(".");
}

export function decode(text) {
  const material = new Uint8Array(NX * NY);
  if (!text) return material;
  if (!/^[0-9a-z]{1,4}(\.[0-9a-z]{1,4})*$/.test(text)) return null;
  const width = AREA.x1 - AREA.x0;
  const size = width * (AREA.y1 - AREA.y0);
  let k = 0;
  let value = 0;
  for (const run of text.split(".")) {
    const length = parseInt(run, 36);
    if (k + length > size) return null;
    if (value) {
      for (let n = k; n < k + length; n += 1) {
        const c = (AREA.y0 + Math.floor(n / width)) * NX + AREA.x0 + (n % width);
        if (!PAYLOAD[c]) material[c] = 1;
      }
    }
    k += length;
    value = 1 - value;
  }
  return material;
}

export const weight = (material) => material.reduce((s, m, c) => s + (m && !PAYLOAD[c] ? 1 : 0), 0);
