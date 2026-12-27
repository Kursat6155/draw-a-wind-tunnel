// The record to beat: the best of a small family of streamlined shapes.
//   node tools/house_record.mjs [nose tail p q halfWidth]
import { encode, fromShape, measure } from "../web/js/tunnel.js";

const [nose, tail, p, q, half] = process.argv.length > 6
  ? process.argv.slice(2).map(Number)
  : [1.3, 2.2, 1.5, 1.3, 0.49];
const shape = fromShape((u, v) => {
  const s = u < 0 ? -u / nose : u / tail;
  return s < 1 && Math.abs(v) < half * (1 - s ** (u < 0 ? p : q));
});
console.log(measure(shape).cd.toFixed(4), encode(shape));
