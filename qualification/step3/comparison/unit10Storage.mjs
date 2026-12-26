// Independent fixture expectations. Always request a layout at creation,
// then check the saved identity again after opening the fixture.
export const storageOptions = {
  "native-bytes": { type: "boolean", default: false },
  "all-bytes": { type: "boolean", default: false },
};

export function selectStorage(values) {
  if (values["all-bytes"] && values["native-bytes"])
    throw Error("Select one native byte layout");
  return values["all-bytes"] ? "all" : values["native-bytes"];
}

export function expectedLayout(mode) {
  if (mode === "all") return "step3-immutable-runs-command-bytes-v1";
  return mode
    ? "step3-immutable-runs-root-bytes-v1"
    : "step3-immutable-runs-deferred-pair-v1";
}
