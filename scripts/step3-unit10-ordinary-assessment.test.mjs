import { expect, it } from "vitest";
import { ordinaryAssessment } from "./step3-unit10-ordinary-assessment.mjs";

const first = (registration) =>
  Array.from({ length: 6 }, () => ({
    registration,
    phase: "first-after-reopen",
    nativeEntries: {
      119: {},
      749: { stack: [{}, { name: "actor::insert_actor" }] },
    },
  }));
const rewrites = first("lower");
const controls = {
  tracing: true,
  registrations: [...rewrites, ...first("generated")],
  rewrites,
  sweeps: [],
};

it("leaves feedback open when the observed first-use controls match", () => {
  expect(ordinaryAssessment(controls)).toMatchObject({
    status: "blocked",
    registrationPattern: "expected",
    selectedChecks: "pass",
  });
});

it("retains sweep and repeated rewrite diagnostics without scoring feedback", () => {
  const observation = ordinaryAssessment({
    ...controls,
    sweeps: [{}],
    rewrites: [
      ...rewrites,
      { ...rewrites[0], phase: "following-after-reopen" },
    ],
  });
  expect(observation).toMatchObject({
    status: "blocked",
    registrationPattern: "unexpected",
    selectedChecks: "flagged",
  });
  expect(observation.detail).toContain("sweep");
  expect(observation.detail).toContain("rewrite");
});

it("distinguishes an untraced worker from an unexpected registration count", () => {
  const other = { ...controls, registrations: [], rewrites: [] };
  expect(ordinaryAssessment(other)).toMatchObject({
    status: "blocked",
    registrationPattern: "unexpected",
  });
  expect(ordinaryAssessment({ ...other, tracing: false })).toMatchObject({
    status: "blocked",
    registrationPattern: "unobserved",
  });
});
