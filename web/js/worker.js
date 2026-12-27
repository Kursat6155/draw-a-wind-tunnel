// Runs the flow away from the page, so drawing stays smooth.
import { D, NX, NY, createTunnel, measurement, solidOf } from "./tunnel.js";

let live = null;
let material = null;
let run = null;
let running = true;
let mean = NaN;
let job = 0;

function vorticity(sim) {
  const out = new Float32Array(NX * NY);
  const { ux, uy, solid } = sim;
  for (let y = 1; y < NY - 1; y += 1) {
    for (let x = 1; x < NX - 1; x += 1) {
      const c = y * NX + x;
      if (!solid[c]) out[c] = uy[c + 1] - uy[c - 1] - ux[c + NX] + ux[c - NX];
    }
  }
  return out;
}

function send(sim, extra) {
  const field = vorticity(sim);
  postMessage({ kind: "frame", field, ...extra }, [field.buffer]);
}

function loop() {
  const until = performance.now() + 24;
  if (run) {
    let last = null;
    while (performance.now() < until) {
      const { done, value } = run.next();
      if (done) {
        postMessage({ kind: "result", cd: value.cd, cl: value.cl, reliable: value.reliable, job });
        const failed = !Number.isFinite(value.cd);
        live = failed ? createTunnel(material) : value.sim;
        mean = value.cd;
        send(live, {});
        run = null;
        last = null;
        break;
      }
      last = value;
    }
    if (last) send(last.sim, { progress: last.progress });
  } else if (live && running) {
    let steps = 0;
    while (performance.now() < until && steps < 24) {
      live.step();
      const { cd } = live.coefficients(D);
      if (!Number.isFinite(cd)) {
        live = createTunnel(material);
        mean = NaN;
        break;
      }
      mean = Number.isFinite(mean) ? mean + (cd - mean) / 600 : cd;
      steps += 1;
    }
    send(live, { cd: mean });
  }
  setTimeout(loop, live && running && !run ? 6 : run ? 0 : 60);
}

onmessage = ({ data }) => {
  if (data.kind === "shape") {
    material = data.material;
    run = null;
    if (live) live.setSolid(solidOf(material));
    else live = createTunnel(material);
  } else if (data.kind === "measure") {
    material = data.material;
    job = data.job;
    run = measurement(material);
  } else if (data.kind === "running") running = data.value;
};
loop();
