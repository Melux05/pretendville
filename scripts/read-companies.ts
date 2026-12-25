import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isSlug, validateCompany, type CompanyFile } from "../shared/company.ts";

export interface Problem { file: string; message: string }

/** Reads and checks everything in companies/. Needs no installed packages. */
export function readCompanies(): { companies: Map<string, CompanyFile>; problems: Problem[] } {
  const folder = fileURLToPath(new URL("../companies/", import.meta.url));
  const companies = new Map<string, CompanyFile>();
  const problems: Problem[] = [];
  const names = new Map<string, string>();

  for (const entry of readdirSync(folder).sort()) {
    const file = `companies/${entry}`;
    const slug = entry.replace(/\.json$/, "");
    if (!entry.endsWith(".json") || !isSlug(slug)) {
      problems.push({ file, message: "The file name must be lowercase letters, numbers and single hyphens, ending in .json, for example my-company.json." });
      continue;
    }
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(folder + entry, "utf8").replace(/^\uFEFF/, ""));
    } catch (error) {
      problems.push({ file, message: `This is not valid JSON. Look for a missing comma, quote or bracket. Details: ${(error as Error).message}` });
      continue;
    }
    const issues = validateCompany(data);
    for (const { path, message } of issues) problems.push({ file, message: path ? `${path}: ${message}` : message });
    if (issues.length > 0) continue;

    const company = data as CompanyFile;
    const key = company.name.trim().toLowerCase();
    const taken = names.get(key);
    if (taken) problems.push({ file, message: `name: "${company.name}" is already used in ${taken}. Pick another name.` });
    else {
      names.set(key, file);
      companies.set(slug, company);
    }
  }
  return { companies, problems };
}
