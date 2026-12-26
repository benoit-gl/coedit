// Read only completed sustained journals. The original journal, including
// any unsuccessful or incomplete trial, remains the authority for the run.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { continuousFeedback } from "./step3-unit10-feedback.mjs";

const { positionals } = parseArgs({ allowPositionals: true });
if (!positionals.length) throw Error("Specify at least one sustained journal");
for (const file of positionals) {
  const report = JSON.parse(readFileSync(file, "utf8"));
  const { growth, method, subcases, environment } = report;
  const { bursts, ranks } = continuousFeedback(report);
  console.log(
    JSON.stringify({
      growth,
      environment,
      delivery: method.incoming,
      cadence: subcases[1].cadence,
      layout: subcases[1].nativeLayout,
      ranks,
      bursts,
    }),
  );
}
