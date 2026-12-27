import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BARE_CD, RECORD_CD, RECORD_DESIGN } from "../web/js/record.js";
import { decode, measure } from "../web/js/tunnel.js";

test("the published record and the bare payload can be reproduced", () => {
  const record = measure(decode(RECORD_DESIGN));
  assert.equal(record.cd.toFixed(4), RECORD_CD.toFixed(4));
  assert.ok(record.reliable);
  assert.equal(measure(decode("")).cd.toFixed(4), BARE_CD.toFixed(4));
  assert.ok(readFileSync("README.md", "utf8").includes(`#${RECORD_DESIGN})`));
});
