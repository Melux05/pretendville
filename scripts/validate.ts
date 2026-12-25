import { appendFileSync } from "node:fs";
import { readCompanies } from "./read-companies.ts";

const { companies, problems } = readCompanies();
const oneLine = (text: string) => text.replace(/\s+/g, " ");

for (const { file, message } of problems) {
  console.error(`✗ ${oneLine(file)}\n  ${oneLine(message)}`);
  if (process.env.GITHUB_ACTIONS) {
    // Shows the message right next to the file in the pull request.
    const escape = (text: string) => oneLine(text).replace(/%/g, "%25");
    console.log(`::error file=${escape(file).replace(/:/g, "%3A").replace(/,/g, "%2C")}::${escape(message)}`);
  }
}
if (process.env.GITHUB_STEP_SUMMARY) {
  const code = (text: string) => "`" + oneLine(text).replace(/`/g, "'") + "`";
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, problems.length
    ? `## Almost there\n\n${problems.map((p) => `- ${code(p.file)} ${code(p.message)}`).join("\n")}\n`
    : `## All ${companies.size} companies are ready to move in\n`);
}
if (problems.length > 0) {
  console.error(`\n${problems.length} thing(s) to fix. See CONTRIBUTING.md for help.`);
  process.exit(1);
}
console.log(`✓ ${companies.size} companies are ready to move in.`);
