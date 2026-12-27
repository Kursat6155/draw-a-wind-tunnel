// Incompressible lattice Boltzmann (D2Q9, He & Luo 1997, two relaxation times) flow in a channel past any shape.
// No page access here, so Node and a Web Worker can both run it.
//
// Lattice units: cell = step = 1. The channel has nx columns and ny rows of cells;
// walls lie half a cell outside the first and last row. Flow goes left to right.

const CX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
const CY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
const LIMIT = 0.09; // square of the highest speed that the method handles well
const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];

export class Channel {
  // solid: Uint8Array(nx * ny), 1 inside the obstacle.
  // wallDistance(x, y, dx, dy): optional; fraction 0..1 of the link from a fluid cell
  // to the exact surface. Without it the surface lies halfway (staircase shape).
  constructor({ nx, ny, viscosity, meanSpeed, solid, wallDistance = null }) {
    Object.assign(this, { nx, ny, viscosity, meanSpeed });
    const n = nx * ny;
    this.f = Array.from({ length: 9 }, () => new Float64Array(n));
    this.g = Array.from({ length: 9 }, () => new Float64Array(n));
    this.rho = new Float64Array(n).fill(1);
    this.ux = new Float64Array(n);
    this.uy = new Float64Array(n);
    this.inlet = Float64Array.from({ length: ny }, (_, j) => {
      const s = (j + 0.5) / ny;
      return 6 * meanSpeed * s * (1 - s);
    });
    this.steps = 0;
    this.limited = 0; // cells above the speed limit in the last step
    this.drag = 0;
    this.lift = 0;
    this.setSolid(solid ?? new Uint8Array(n), wallDistance);
    for (let c = 0; c < n; c += 1) {
      this.ux[c] = this.solid[c] ? 0 : this.inlet[(c / nx) | 0];
      this.equilibrium(c, 1, this.ux[c], 0);
    }
  }

  equilibrium(c, rho, ux, uy) {
    const u2 = 1.5 * (ux * ux + uy * uy);
    for (let i = 0; i < 9; i += 1) {
      const cu = 3 * (CX[i] * ux + CY[i] * uy);
      this.f[i][c] = W[i] * (rho + cu + 0.5 * cu * cu - u2);
    }
  }

  setSolid(solid, wallDistance = null) {
    const { nx, ny } = this;
    if (this.solid) {
      for (let c = 0; c < nx * ny; c += 1) {
        if (this.solid[c] && !solid[c]) {
          this.rho[c] = 1;
          this.ux[c] = this.uy[c] = 0;
          this.equilibrium(c, 1, 0, 0);
        }
      }
    }
    this.solid = Uint8Array.from(solid);
    const links = [];
    for (let j = 0; j < ny; j += 1) {
      for (let x = 0; x < nx; x += 1) {
        const c = j * nx + x;
        if (solid[c]) continue;
        for (let i = 1; i < 9; i += 1) {
          const [a, b] = [x + CX[i], j + CY[i]];
          if (a < 0 || a >= nx || b < 0 || b >= ny || !solid[b * nx + a]) continue;
          const q = wallDistance ? wallDistance(x, j, CX[i], CY[i]) : 0.5;
          const behind = c - CY[i] * nx - CX[i];
          const ok = x - CX[i] >= 0 && x - CX[i] < nx && j - CY[i] >= 0 && j - CY[i] < ny && !solid[behind];
          links.push(c, i, ok ? q : 0.5, behind);
        }
      }
    }
    this.links = Float64Array.from(links);
  }

  step() {
    const { nx, ny, f, g, rho, ux, uy, solid } = this;
    // Collide. Two relaxation times with magic number 3/16 put flat walls exactly halfway.
    const tau = 3 * this.viscosity + 0.5;
    const usual = 1 / tau;
    const inner = 1 / (3 / 16 / (tau - 0.5) + 0.5);
    // Strips at both ends damp the odd modes that open boundaries would amplify.
    const strip = Math.round(ny / 8);
    this.limited = 0;
    const [f0, f1, f2, f3, f4, f5, f6, f7, f8] = f;
    for (let c = 0, x = 0; c < nx * ny; c += 1, x = x + 1 === nx ? 0 : x + 1) {
      if (solid[c]) continue;
      let om = x < strip || x >= nx - strip ? 1 : inner;
      let op = usual;
      const a0 = f0[c], a1 = f1[c], a2 = f2[c], a3 = f3[c], a4 = f4[c];
      const a5 = f5[c], a6 = f6[c], a7 = f7[c], a8 = f8[c];
      const r = a0 + a1 + a2 + a3 + a4 + a5 + a6 + a7 + a8;
      const u = a1 - a3 + a5 - a6 - a7 + a8;
      const v = a2 - a4 + a5 + a6 - a7 - a8;
      rho[c] = r;
      ux[c] = u;
      uy[c] = v;
      const u2 = u * u + v * v;
      // Safety valve: the method breaks down when the flow gets close to the speed of
      // sound (0.58). Above 0.3 the viscosity rises, and the cell is counted.
      if (!(u2 < LIMIT)) {
        op = 1 / (tau + 4 * Math.min(0.25, u2 - LIMIT));
        om = 1;
        this.limited += 1;
      }
      const base = r - 1.5 * u2;
      const s = 1 / 9;
      const d = 1 / 36;
      f0[c] = a0 - op * (a0 - (4 / 9) * base);
      let p = 0.5 * op * (a1 + a3 - 2 * s * (base + 4.5 * u * u));
      let m = 0.5 * om * (a1 - a3 - 6 * s * u);
      f1[c] = a1 - p - m;
      f3[c] = a3 - p + m;
      p = 0.5 * op * (a2 + a4 - 2 * s * (base + 4.5 * v * v));
      m = 0.5 * om * (a2 - a4 - 6 * s * v);
      f2[c] = a2 - p - m;
      f4[c] = a4 - p + m;
      const e = u + v;
      p = 0.5 * op * (a5 + a7 - 2 * d * (base + 4.5 * e * e));
      m = 0.5 * om * (a5 - a7 - 6 * d * e);
      f5[c] = a5 - p - m;
      f7[c] = a7 - p + m;
      const h = v - u;
      p = 0.5 * op * (a6 + a8 - 2 * d * (base + 4.5 * h * h));
      m = 0.5 * om * (a6 - a8 - 6 * d * h);
      f6[c] = a6 - p - m;
      f8[c] = a8 - p + m;
    }
    // Stream inside the box.
    for (let i = 0; i < 9; i += 1) {
      const shift = CY[i] * nx + CX[i];
      const x0 = Math.max(0, CX[i]);
      const x1 = nx + Math.min(0, CX[i]);
      for (let j = Math.max(0, CY[i]); j < ny + Math.min(0, CY[i]); j += 1) {
        const row = j * nx;
        g[i].set(f[i].subarray(row + x0 - shift, row + x1 - shift), row + x0);
      }
    }
    // No-slip channel walls: half-way bounce-back.
    const top = (ny - 1) * nx;
    for (let x = 0; x < nx; x += 1) {
      g[2][x] = f4[x];
      g[5][x] = f7[x];
      g[6][x] = f8[x];
      g[4][top + x] = f2[top + x];
      g[7][top + x] = f5[top + x];
      g[8][top + x] = f6[top + x];
    }
    // Obstacle: interpolated bounce-back (Bouzidi et al. 2001) and momentum exchange.
    let fx = 0;
    let fy = 0;
    const { links } = this;
    for (let k = 0; k < links.length; k += 4) {
      const c = links[k];
      const i = links[k + 1];
      const q = links[k + 2];
      const o = OPP[i];
      const out = f[i][c];
      const back = q < 0.5
        ? 2 * q * out + (1 - 2 * q) * f[i][links[k + 3]]
        : out / (2 * q) + (1 - 1 / (2 * q)) * f[o][c];
      g[o][c] = back;
      // Subtracting the rest-state weights removes the uniform background pressure.
      fx += CX[i] * (out + back - 2 * W[i]);
      fy += CY[i] * (out + back - 2 * W[i]);
    }
    this.drag = fx;
    this.lift = fy;
    this.openEnds();
    this.f = g;
    this.g = f;
    this.steps += 1;
  }

  // Left edge: bounce-back from a wall that moves with the inlet profile (Ladd 1994).
  // Right edge: anti-bounce-back, which fixes the pressure (Ginzburg et al. 2008).
  openEnds() {
    const { nx, ny, f, g, ux, uy } = this;
    for (let j = 0; j < ny; j += 1) {
      const a = j * nx;
      const b = a + nx - 1;
      for (const i of [3, 6, 7]) {
        const o = OPP[i];
        // Diagonal links cross the edge half a cell above or below the cell centre.
        const s = (j + 0.5 + CY[i] / 2) / ny;
        const speed = 6 * this.meanSpeed * s * (1 - s);
        g[o][a] = f[i][a] + 6 * W[i] * speed;
      }
      let u = 1.5 * ux[b] - 0.5 * ux[b - 1];
      let v = 1.5 * uy[b] - 0.5 * uy[b - 1];
      // Safety valve: flow that comes back in, or is too fast, would feed on itself.
      if (u < 0 || u * u + v * v > LIMIT) u = v = 0;
      for (const i of [1, 5, 8]) {
        const cu = CX[i] * u + CY[i] * v;
        g[OPP[i]][b] = -f[i][b] + 2 * W[i] * (1 + 4.5 * cu * cu - 1.5 * (u * u + v * v));
      }
    }
  }

  // Coefficients based on the mean speed and a reference length in cells.
  coefficients(length) {
    const scale = 2 / (this.meanSpeed * this.meanSpeed * length);
    return { cd: this.drag * scale, cl: this.lift * scale };
  }
}

// Exact distance from a cell centre to a circle along one lattice link, as a fraction.
export function circleDistance(cx, cy, radius) {
  return (x, y, dx, dy) => {
    const [px, py] = [x - cx, y - cy];
    const a = dx * dx + dy * dy;
    const b = px * dx + py * dy;
    const c = px * px + py * py - radius * radius;
    return Math.min(1, Math.max(1e-6, (-b - Math.sqrt(Math.max(0, b * b - a * c))) / a));
  };
}

// The DFG benchmark channel: 2.2 x 0.41 m, cylinder of diameter 0.1 m centred at (0.2, 0.2).
// Use a multiple of 10 cells, so that the channel height is a whole number of cells.
export function benchmarkChannel({ cells, reynolds, meanSpeed }) {
  const D = cells;
  const nx = Math.round(22 * D);
  const ny = Math.round(4.1 * D);
  const [cx, cy, r] = [2 * D - 0.5, 2 * D - 0.5, D / 2];
  const solid = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j += 1) {
    for (let x = 0; x < nx; x += 1) solid[j * nx + x] = (x - cx) ** 2 + (j - cy) ** 2 < r * r ? 1 : 0;
  }
  return new Channel({
    nx, ny, meanSpeed, solid,
    viscosity: (meanSpeed * D) / reynolds,
    wallDistance: circleDistance(cx, cy, r),
  });
}
