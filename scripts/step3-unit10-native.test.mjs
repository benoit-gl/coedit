import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

it("attributes column rewrites to registration of a lower-sorting writer", () => {
  // Isolate the debugger from Vitest and avoid inheriting any IDE breakpoints.
  const source = `
    import * as A from "@automerge/automerge";
    import { observeNativeEntries } from "./scripts/step3-unit10-native.mjs";
    const seed=A.from({value:1},{actor:"77".repeat(16)});
    const trace = await observeNativeEntries(()=>{});
    try {
      for(const actor of ["00","ff"]){
        let doc=A.load(A.save(seed),{actor:actor.repeat(16)});
        for(let i=0;i<2;i++){
          const {entries,result}=trace.record(()=>A.change(doc,d=>{d.value+=1;}));
          doc=result;
          console.log(JSON.stringify(entries));
        }
      }
    } finally { trace.close(); }
  `;
  const rows = execFileSync(
    process.execPath,
    ["--input-type=module", "-e", source],
    { encoding: "utf8" },
  )
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  expect(rows.map((row) => row[119]?.calls ?? 0)).toEqual([1, 0, 1, 0]);
  expect(rows.map((row) => Boolean(row[749]))).toEqual([
    true,
    false,
    false,
    false,
  ]);
  expect(rows[0][749].stack[1].name).toMatch(/::insert_actor$/);
});
