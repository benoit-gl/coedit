/* global window */
import { setTimeout as sleep } from "node:timers/promises";
import { performance } from "node:perf_hooks";

export async function drive(page, cdp, keys, cadence, run) {
  const clock = [];
  for (let i = 0; i < 9; i++) {
    const before = performance.now();
    const browser = await page.evaluate(() => window.performance.now());
    const after = performance.now();
    clock.push({ offset: browser - (before + after) / 2, rtt: after - before });
  }
  const calibration = clock.sort((a, b) => a.rtt - b.rtt)[0];
  const start = performance.now() + 50;
  // Keep the whole schedule on the trial even if the connection disappears
  // before finish. Only attempted keys have an issuance time.
  run.calibration = calibration;
  run.driver = keys.map(({ key, op, effect }, i) => ({
    key,
    op,
    effect,
    scheduledAt: start + i * cadence + calibration.offset,
  }));
  const pending = [];
  let failure;
  async function dispatch(input, row) {
    try {
      await cdp.send("Input.dispatchKeyEvent", input);
    } catch (error) {
      row[input.type + "Error"] = String(error);
      failure ??= Error("Input dispatch failed: " + String(error));
    }
  }
  for (const [i, { key, shift }] of keys.entries()) {
    const deadline = start + i * cadence;
    while (!failure && performance.now() < deadline)
      await sleep(Math.max(0, deadline - performance.now() - 1));
    if (failure) break;
    const row = run.driver[i];
    row.issuedAt = performance.now() + calibration.offset;
    const letter = key.length === 1;
    const code = letter ? "Key" + key.toUpperCase() : key;
    const virtual = letter
      ? key.toUpperCase().charCodeAt(0)
      : { ArrowLeft: 37, Backspace: 8, Delete: 46 }[key];
    const p = {
      key,
      code,
      windowsVirtualKeyCode: virtual,
      modifiers: shift ? 8 : 0,
    };
    pending.push(
      dispatch(
        {
          ...p,
          type: letter ? "keyDown" : "rawKeyDown",
          ...(letter ? { text: key, unmodifiedText: key } : {}),
        },
        row,
      ),
    );
    if (!failure) pending.push(dispatch({ ...p, type: "keyUp" }, row));
    // Observe an immediate rejection even when the next deadline has passed.
    await Promise.resolve();
  }
  await Promise.all(pending);
  if (failure) throw failure;
}
