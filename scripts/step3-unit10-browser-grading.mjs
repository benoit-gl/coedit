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
