import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const generator = fileURLToPath(new URL("../build/generate.js", import.meta.url));
// Use a fixed rotation row so the test does not depend on the live Beijing website.
const row = "轮换日期 2026年12月28日至2027年3月28日 4 和 9 5 和 0 1 和 6 2 和 7 3 和 8";
const preload = `globalThis.fetch = async () => new Response(${JSON.stringify(row)})`;

function generate(t, plateTail, tz) {
  const cwd = mkdtempSync(path.join(tmpdir(), "beijing-calendar-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  execFileSync(process.execPath, [
    "--import", `data:text/javascript,${encodeURIComponent(preload)}`, generator,
  ], {
    cwd,
    env: { ...process.env, PLATE_TAIL: plateTail, TZ: tz },
  });
  return readFileSync(path.join(cwd, "dist", `plate-${plateTail}.ics`), "utf8");
}

for (const tz of ["America/Los_Angeles", "Asia/Shanghai"]) {
  test(`tail 5 skips only the Spring Festival Tuesday in ${tz}`, (t) => {
    const ics = generate(t, "5", tz);
    assert.match(ics, /UID:plate-5-2026-12-28-2027-03-28@beijing-moto-calendar\r\n/);
    assert.match(ics, /DTSTART;TZID=Asia\/Shanghai:20261229T070000\r\n/);
    assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20270328T235959\r\n/);
    assert.deepEqual(ics.match(/^EXDATE[^\r\n]+/gm), [
      "EXDATE;TZID=Asia/Shanghai:20270209T070000",
    ]);
    assert.doesNotMatch(ics, /20270131T|20270214T/);
  });
}

test("an exception can remove the first recurrence on New Year's Day", (t) => {
  const ics = generate(t, "3", "UTC");
  assert.match(ics, /DTSTART;TZID=Asia\/Shanghai:20270101T070000\r\n/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=FR;/);
  assert.deepEqual(ics.match(/^EXDATE[^\r\n]+/gm), [
    "EXDATE;TZID=Asia/Shanghai:20270101T070000",
    "EXDATE;TZID=Asia/Shanghai:20270205T070000",
    "EXDATE;TZID=Asia/Shanghai:20270212T070000",
  ]);
});
