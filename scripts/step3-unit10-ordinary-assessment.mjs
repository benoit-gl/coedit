// Called only after the worker, semantic oracles and trace acquisition
// checks succeed. Work counters diagnose interruptions. They cannot decide
// whether feedback kept up with typing (verification plan §6.6).
export function ordinaryAssessment({
  tracing,
  registrations,
  rewrites,
  sweeps,
}) {
  const unexpected =
    registrations.some((row) => row.phase !== "first-after-reopen") ||
    rewrites.some(
      (row) =>
        row.registration !== "lower" ||
        row.phase !== "first-after-reopen" ||
        !row.nativeEntries[119] ||
        !row.nativeEntries[749].stack[1]?.name.endsWith("::insert_actor"),
    );
  const firstCount = (rows, order) =>
    rows.filter(
      (row) => row.registration === order && row.phase === "first-after-reopen",
    ).length;
  const expected =
    !unexpected &&
    firstCount(registrations, "lower") === 6 &&
    firstCount(registrations, "generated") === 6 &&
    firstCount(rewrites, "lower") === 6;
  const registrationPattern = !tracing
    ? "unobserved"
    : expected
      ? "expected"
      : "unexpected";
  const notes = [];
  if (sweeps.length) notes.push("Observed an ordinary work sweep.");
  if (registrationPattern === "unexpected")
    notes.push("Registration or rewrite differed from the first-use controls.");
  if (!tracing) notes.push("Native registration trace unavailable.");
  notes.push(
    "Assess sustained local feedback and queue drain with and without ordinary peer delivery.",
  );
  return {
    status: "blocked",
    detail: notes.join(" "),
    selectedChecks: sweeps.length ? "flagged" : "pass",
    registrationPattern,
  };
}
