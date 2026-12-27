// Check a design from the game.   node tools/measure.mjs "<link or design text>"
import { decode, measure, weight } from "../web/js/tunnel.js";
import { BARE_CD, RECORD_CD } from "../web/js/record.js";

const text = (process.argv[2] ?? "").replace(/^.*#/, "");
const material = decode(text);
if (!material) {
  console.error("This is not a valid design.");
  process.exit(1);
}
const { cd, reliable } = measure(material);
console.log(`Drag coefficient ${cd.toFixed(4)}, ${(100 * (1 - cd / BARE_CD)).toFixed(1)}% less than the bare payload (${BARE_CD}).`);
console.log(`Added material: ${weight(material)} cells. Record: ${RECORD_CD}.`);
if (!reliable) console.log("Rough value: the flow gets too fast for this grid. It cannot be a record.");
else if (cd < RECORD_CD - 5e-5) console.log("New record!");
