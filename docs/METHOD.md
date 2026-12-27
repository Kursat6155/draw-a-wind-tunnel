# How it works

Prerequisites: none for part 1, basic calculus for part 2, some numerical methods for parts 3 and 4.

## 1. The idea

The channel is divided into square cells. Each cell holds nine numbers: how much fluid rests there, and how much moves towards each of the eight neighbours. One time step does two things:

1. **Collide.** Inside each cell the nine numbers move a little towards a balanced mixture.
2. **Stream.** Each portion moves one cell in its direction. A portion that hits a surface turns back.

That is all. Nobody tells the program about vortices or drag. They come out of these two rules.

**Drag for free.** A portion that hits the shape and turns back has pushed the shape. Adding up all these pushes gives the force.

## 2. Why these rules give the flow of water or air

For slow flow, the averages over the nine directions obey the Navier–Stokes equations for an incompressible fluid:

$$\frac{\partial u}{\partial t} + (u\cdot\nabla)u = -\nabla p + \nu\nabla^2 u, \qquad \nabla\cdot u = 0$$

The speed of the collision sets the viscosity: $\nu = (\tau - 1/2)/3$ in cells and steps. The character of the flow depends on one number, $Re = UD/\nu$, with the mean speed $U$ and the diameter $D$. The game runs at $Re = 100$.

The drag coefficient compares the force $F$ per unit depth with the momentum of the flow: $C_d = 2F/(\rho U^2 D)$.

## 3. Choices that matter

| Choice | Reason |
| --- | --- |
| Incompressible equilibrium (He and Luo) | The standard form lets the density vary. In our first version this made the drag depend on the numerical speed: 6.15 at $U = 0.1$ and 5.67 at $U = 0.025$ on the same grid. With this form both speeds agree within 0.2%. |
| Two relaxation times | With one, the position of a wall shifts with the viscosity. The combination $\Lambda = 3/16$ puts flat walls exactly halfway between cells. |
| Curved surface by interpolation (Bouzidi) | A circle made of blocks has the wrong size and roughness. The benchmark runs use the exact distance to the circle on every link. The game uses blocks, because you draw with blocks. |
| Moving-wall inlet, constant-pressure outlet | Both come from the same bounce-back rule and need no extrapolation at the inlet. |
| Damped strips at both ends | With small viscosity the open ends amplified a grid-scale pattern until the run failed. Extra damping in a strip of one eighth of the channel height cures it. |
| Safety valve above speed 0.3 | The method fails when the flow comes close to the speed of sound, 0.58 in these units. Where someone draws a wall, the viscosity rises in the fast cells. The game then calls the result a rough value and does not accept it as a record. Ordinary shapes never reach this speed. |

## 4. What the benchmark shows, and what it does not

The geometry is a channel of 2.2 × 0.41 m with a cylinder of 0.1 m whose centre is 0.2 m from the inlet and the lower wall. It sits slightly below the middle, which gives a small lift even in steady flow.

All runs use a mean speed of 0.05 cells per step.

| Cells per diameter | Steady: drag | lift | pressure difference | Vortices: largest drag | largest lift | Strouhal |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 5.603 | 0.0109 | 0.1136 | 3.344 | 0.747 | 0.2928 |
| 20 | 5.589 | 0.0105 | 0.1157 | 3.321 | 1.012 | 0.2977 |
| 30 | – | – | – | 3.256 | 0.992 | 0.2995 |
| 40 | 5.581 | 0.0107 | 0.1168 | 3.252 | 1.007 | 0.2998 |
| **Published range** | 5.57 to 5.59 | 0.0104 to 0.0110 | 0.1172 to 0.1176 | 3.22 to 3.24 | 0.98 to 1.02 | 0.295 to 0.305 |

The steady values approach the range steadily as the grid gets finer. The largest drag of the vortex street is still slightly above its range on the finest grid.

The cell count per diameter must be a multiple of 10. Otherwise the channel height is not a whole number of cells, and the grid solves a slightly different problem. We fell into this trap: 16 cells gave a drag that seemed *better* than 20 cells, by accident.

The benchmark supports the solver, not every use of it. The game has another geometry, a coarser grid and blocky edges.

## Sources

- M. Schäfer, S. Turek, "Benchmark computations of laminar flow around a cylinder", *Notes on Numerical Fluid Mechanics* 52, 547–566 (1996).
- X. He, L.-S. Luo, "Lattice Boltzmann model for the incompressible Navier–Stokes equation", *Journal of Statistical Physics* 88, 927–944 (1997).
- M. Bouzidi, M. Firdaouss, P. Lallemand, "Momentum transfer of a Boltzmann-lattice fluid with boundaries", *Physics of Fluids* 13, 3452–3459 (2001).
- I. Ginzburg, F. Verhaeghe, D. d'Humières, "Two-relaxation-time lattice Boltzmann scheme", *Communications in Computational Physics* 3, 427–478 (2008).
