// scripts/import-sp500.mjs
// Imports 500+ real companies across all sectors from the public S&P 500 dataset
// into src/data/career-targets.json for the /apply dashboard.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TARGETS_FILE = join(__dirname, "../src/data/career-targets.json");
const CSV_URL =
  "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv";

function parseCsvLine(line) {
  const cols = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cols.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

async function main() {
  const res = await fetch(CSV_URL);
  if (!res.ok) throw new Error(`Failed to fetch S&P 500 CSV (${res.status})`);
  const csv = await res.text();
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);

  const targets = JSON.parse(readFileSync(TARGETS_FILE, "utf8"));
  const existingNames = new Set(
    targets.companies.map((c) => c.name.toLowerCase())
  );

  let added = 0;
  for (let i = 1; i < lines.length; i++) {
    const [symbol, security, sector, subIndustry, hq] = parseCsvLine(lines[i]);
    if (!security || existingNames.has(security.toLowerCase())) continue;

    existingNames.add(security.toLowerCase());
    targets.companies.push({
      name: security,
      sector: sector || "Global Corporate",
      region: "Global",
      method: "Portal",
      portalUrl: `https://www.google.com/search?q=${encodeURIComponent(
        `${security} careers`
      )}`,
      email: null,
      notes: `${subIndustry || sector} • HQ: ${hq || "Global"} (${symbol})`,
    });
    added++;
  }

  targets.generatedAt = new Date().toISOString();
  writeFileSync(TARGETS_FILE, JSON.stringify(targets, null, 2), "utf8");
  console.log(
    `Added ${added} companies. Total companies in /apply: ${targets.companies.length}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
