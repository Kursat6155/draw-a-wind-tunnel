# Draw a Wind Tunnel: A Browser Game About Drag

A browser wind tunnel where you draw a shape and measure its drag with a checked flow solver.

### [▶ Play in your browser](https://kursat6155.github.io/draw-a-wind-tunnel/)

[![Vortices leave a round payload in turn. A tail is drawn behind it and the vortices disappear.](docs/img/game.gif)](https://kursat6155.github.io/draw-a-wind-tunnel/)

[![CI](https://github.com/Kursat6155/draw-a-wind-tunnel/actions/workflows/ci.yml/badge.svg)](https://github.com/Kursat6155/draw-a-wind-tunnel/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![No dependencies](https://img.shields.io/badge/dependencies-none-blue.svg)

A wind tunnel in your browser. Draw around the yellow payload, watch the vortices react, and measure the drag. **The solver behind it is checked against a published benchmark.**

## Record list

The bare payload has a drag coefficient of **3.1302**. Lower is better.

| Drag coefficient | Less than bare | Design | By |
| ---: | ---: | --- | --- |
| 2.3228 | 25.8% | [open](https://kursat6155.github.io/draw-a-wind-tunnel/#ga.1.a.4.2m.3.c.8.2e.5.e.b.28.7.e.f.22.8.g.i.1w.a.g.m.1q.c.g.p.1n.c.g.p.1p.a.g.m.1u.8.g.i.20.7.e.f.26.5.e.b.2d.3.c.8.2k.1.a.4) | house design, best of 18 simple shapes |
| 2.6459 | 15.5% | pointed tail, in the shape menu | example |

The house design is not optimal, so there is room above it. **Beat it and [send in your link](https://github.com/Kursat6155/draw-a-wind-tunnel/issues/new?template=new_record.md)**; your name goes on the list.

The number is the same on every computer. A measurement always starts from the same state, takes the same number of steps and uses only basic arithmetic. The result agrees to all 16 digits in Chrome, in WebKit (the engine of Safari) and in Node, so anyone can check a record:

```bash
node tools/measure.mjs "<link to the design>"
```

## Is the flow real?

The benchmark by Schäfer and Turek (1996) describes flow around a cylinder in a channel. Many research codes were run on it, and the authors published the range in which the true values lie. The same solver, on grids fitted to that problem, gives:

| Case | Quantity | This solver | Published range | |
| --- | --- | ---: | --- | --- |
| Steady flow (Re 20) | drag coefficient | 5.581 | 5.57 to 5.59 | inside |
|  | lift coefficient | 0.0107 | 0.0104 to 0.0110 | inside |
|  | pressure difference | 0.1168 | 0.1172 to 0.1176 | 0.4% outside |
| Vortex street (Re 100) | largest drag coefficient | 3.252 | 3.22 to 3.24 | 0.4% outside |
|  | largest lift coefficient | 1.007 | 0.98 to 1.02 | inside |
|  | vortex frequency (Strouhal) | 0.2998 | 0.295 to 0.305 | inside |

Four of six values lie inside the published range. The other two miss it by about 0.4%.

Reproduce one row with `node tools/benchmark.mjs 2D-2 20`. All runs are in [`results/benchmark.json`](results/benchmark.json), and the method is explained in [**How it works**](docs/METHOD.md).

## A question to start with

Everybody knows that the *tail* should be pointed. Load the pointed tail and the pointed nose and measure both: 2.646 against 2.655, almost the same. At this low speed the fluid is sticky enough that friction along the skin counts for a lot, and intuition from aeroplanes fails. One difference remains visible: only the tail stops the vortices.

## Limits

- **Slow, two-dimensional flow.** The Reynolds number is 100, about that of a pin in a light breeze. Around a car it is millions, and the flow is turbulent.
- **A narrow channel.** The walls are four payload diameters apart, which raises the drag. The numbers are not those of a shape in open air.
- **Blocky edges in the game.** The payload is 16 cells wide. Use the game's numbers to compare shapes with each other. The benchmark uses a finer grid and follows the true circle.

## Related projects

- [balance-the-shortest-pole](https://github.com/Kursat6155/balance-the-shortest-pole): balance a shrinking pole and compare with the proven limit for your reaction time
- [lightest-bridge](https://github.com/Kursat6155/lightest-bridge): draw a truss and compare it with the proven optimum
- [simulations-that-lie](https://github.com/Kursat6155/simulations-that-lie): two simulations, one with wrong physics; can you spot it?
- [pde-lab](https://github.com/Kursat6155/pde-lab): tested solvers for the wave and heat equations, checked against measurements
- [outguess-the-machine](https://github.com/Kursat6155/outguess-the-machine): guard three gates against an attacker that learns your habits
- [fewer-lines-more-power](https://github.com/Kursat6155/fewer-lines-more-power): switch off power lines and deliver more, with a proven maximum

## Related simulations

- [Fluid Flow](https://eigenarium.com/en/sim/fluid-flow/): flow around obstacles with more controls.

[Eigenarium](https://eigenarium.com/en/) is my free, open collection of interactive science simulations.

## Citation and author

Citation data is in [`CITATION.cff`](CITATION.cff). Written by [Kürşat Deniz](https://github.com/Kursat6155) ([kursatdeniz.me](https://kursatdeniz.me)). MIT licence.
