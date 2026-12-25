import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { generateTown } from "../shared/generate.ts";
import { readCompanies } from "./read-companies.ts";

const { companies, problems } = readCompanies();
if (problems.length > 0) {
  for (const { file, message } of problems) console.error(`✗ ${file}: ${message}`);
  process.exit(1);
}
const out = fileURLToPath(new URL("../public/api/", import.meta.url));
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}companies`, { recursive: true });

const { index, details } = generateTown(companies);
const write = (file: string, data: unknown) => writeFileSync(out + file, JSON.stringify(data, null, 2) + "\n");
write("companies.json", index);
for (const detail of details) write(`companies/${detail.slug}.json`, detail);
console.log(`✓ Wrote api/companies.json and ${details.length} company files.`);
