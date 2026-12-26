// Errors returned by an initialized fixture are evidence about the executed
// action. A thrown Playwright error means the browser did not return a result.
class FixtureActionError extends Error {}

export async function invokeFixture(page, method, input) {
  const result = await page.evaluate(
    async ({ method, input }) => {
      const api = globalThis.unit10;
      if (typeof api?.[method] !== "function") return { available: false };
      try {
        return { available: true, value: await api[method](input) };
      } catch (error) {
        return { available: true, error: String(error?.stack ?? error) };
      }
    },
    { method, input },
  );
  if (!result.available) throw Error("Mounted fixture unavailable: " + method);
  if ("error" in result)
    throw new FixtureActionError(method + ": " + result.error);
  return result.value;
}

export function interruptedTrial(error, pageErrors = []) {
  const status =
    error instanceof FixtureActionError || pageErrors.length
      ? "fail"
      : "blocked";
  return {
    status,
    ...(status === "blocked" ? { incomplete: true } : {}),
    detail: String(error),
    errors: [...pageErrors],
  };
}

export function markUnfinished(trials, reason) {
  for (const trial of trials) {
    if (!trial.status)
      Object.assign(trial, {
        status: "blocked",
        incomplete: true,
        detail: String(reason),
      });
  }
}

export function campaignStatus(trials) {
  if (trials.some((trial) => trial.status === "fail")) return "fail";
  if (!trials.length || trials.some((trial) => trial.status !== "pass"))
    return "blocked";
  return "pass";
}

// Vary one dimension at a time. Insert/delete pairs keep visible target text fixed.
export function growthProfile({ history = "0", blocks = "0" }) {
  const sizes = [history, blocks].map(Number);
  if (
    sizes.some((n) => !Number.isSafeInteger(n) || n < 0) ||
    sizes[0] % 2 ||
    (sizes[0] && sizes[1])
  )
    throw new Error(
      "Use an even --history or a nonnegative --blocks count, separately",
    );
  return { history: sizes[0], blocks: sizes[1] };
}

// Driver deadlines are aligned to the page clock. A blocked browser can queue
// inputs even when the driver issued every CDP event on schedule.
export function inputQueue(keys, driver) {
  if (
    keys.length !== driver.length ||
    keys.some(
      (k, i) =>
        k.key !== driver[i].key ||
        !Number.isFinite(k.keydownAt) ||
        !Number.isFinite(driver[i].scheduledAt),
    )
  )
    throw new Error("Cannot pair delivered keys with the input schedule");
  const deadlineToKeydownMs = keys.map(
    (k, i) => k.keydownAt - driver[i].scheduledAt,
  );
  return {
    deadlineToKeydownMs,
    maxPendingKeydowns: Math.max(
      0,
      ...driver.map(
        ({ scheduledAt }) =>
          driver.filter((r) => r.scheduledAt <= scheduledAt).length -
          keys.filter((k) => k.keydownAt <= scheduledAt).length,
      ),
    ),
  };
}

export async function collectTrial(page, run, timing) {
  if (timing) Object.assign(run, timing);
  return invokeFixture(page, "finish");
}

// Keep the completed schedule even if finish, key pairing or backlog
// accounting fails. A timing gap must not hide a failed semantic check.
export function finishTrial(run, record, summarize, runnerErrors) {
  Object.assign(run, record);
  if (run.driver) {
    try {
      run.backlog = summarize(record, run.driver);
    } catch (error) {
      run.incomplete = true;
      run.detail = String(error);
      runnerErrors.push(run.detail);
    }
  }
  if (run.incomplete && run.status === "pass") run.status = "blocked";
}

// An unobserved revision could have occupied any rank. Keep both extremes
// in the denominator; a null upper bound means no finite bound is available.
export function frameRanks(cases, repetitions) {
  const groups = new Map();
  for (const trial of cases.filter(
    (c) => c.mode === "pace" && !c.warmup && c.driver,
  )) {
    for (const key of trial.driver.filter((k) => k.effect)) {
      const group = [
        trial.cadence,
        trial.delay?.delivery ?? (trial.delayed ? 220 : 0),
        key.effect === "key-1" ? "first-type" : key.op,
      ].join("/");
      if (!groups.has(group)) groups.set(group, []);
      const received = trial.keys?.alice.find((k) => k.effect === key.effect);
      groups
        .get(group)
        .push(trial.status === "pass" ? received?.feedbackMs : undefined);
    }
  }
  return [...groups].map(([group, all]) => {
    const [cadence, delay] = group.split("/").map(Number);
    const cellComplete =
      cases.filter(
        (c) =>
          c.mode === "pace" &&
          !c.warmup &&
          c.status === "pass" &&
          c.cadence === cadence &&
          c.delay.delivery === delay,
      ).length === repetitions;
    return {
      cadenceDeliveryOperation: group,
      cellComplete,
      ...frameSummary(all, cellComplete),
    };
  });
}

export function frameSummary(all, cellComplete) {
  const values = all.filter(Number.isFinite).sort((a, b) => a - b);
  const missing = all.length - values.length;
  const rank = (p, targetMs, minN) => {
    const i = Math.ceil(all.length * p) - 1;
    const lowerMs = i < missing ? 0 : values[i - missing];
    const upperMs = values[i] ?? null;
    let assessment = "inconclusive";
    if (targetMs && cellComplete && all.length >= minN) {
      if (upperMs !== null && upperMs <= targetMs)
        assessment = "within target in observed sample";
      if (lowerMs > targetMs) assessment = "above target in observed sample";
    }
    return { targetMs, lowerMs, upperMs, assessment };
  };

  return {
    scheduled: all.length,
    observed: values.length,
    missing,
    p50: rank(0.5, undefined, 1),
    p90: rank(0.9, 50, 10),
    p99: rank(0.99, 75, 100),
  };
}
