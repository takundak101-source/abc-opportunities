// scripts/extract-emails.mjs
// Extracts all unique job application emails from src/data/posts.json
// and writes scripts/job-emails.json + scripts/job-emails.csv

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const POSTS_FILE = join(__dirname, "../src/data/posts.json");
const OUT_JSON = join(__dirname, "job-emails.json");
const OUT_CSV = join(__dirname, "job-emails.csv");

const IT_REGEX =
  /\b(software|developer|engineer|ict|it\b|tech|systems|digital|data|web|network|cyber|cloud|programmer|devops|analyst|support)\b/i;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const posts = JSON.parse(readFileSync(POSTS_FILE, "utf8").replace(/^\uFEFF/, ""));
const seen = new Set();
const rows = [];

const NON_JOB_REGEX = /fellowship|scholarship|bursary|grant|tuition|phd|masters|study abroad/i;

for (const p of posts) {
  if (NON_JOB_REGEX.test(`${p.categoryName || ""} ${p.categorySlug || ""} ${p.title || ""}`)) {
    continue;
  }
  const matches = (
    (p.content || "") +
    " " +
    (p.excerpt || "")
  ).match(EMAIL_REGEX) || [];

  const uniqueEmails = [...new Set(matches)].filter(
    (e) => !/abcopportunities|applynow|example\.com|fellowship|scholarship/i.test(e)
  );

  for (const email of uniqueEmails) {
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const isIT = IT_REGEX.test(`${p.title} ${p.content || ""}`);
    rows.push({
      email,
      isIT,
      category: p.categoryName,
      title: p.title,
      date: (p.date || "").slice(0, 10),
      slug: p.slug,
    });
  }
}

rows.sort((a, b) => Number(b.isIT) - Number(a.isIT));

writeFileSync(OUT_JSON, JSON.stringify(rows, null, 2), "utf8");

const csvLines = [
  "type,email,category,date,title",
  ...rows.map(
    (r) =>
      `${r.isIT ? "IT" : "OTHER"},"${r.email}","${r.category}","${r.date}","${r.title.replace(/"/g, '""')}"`
  ),
];
writeFileSync(OUT_CSV, csvLines.join("\n"), "utf8");

const itCount = rows.filter((r) => r.isIT).length;
console.log(`Extracted ${rows.length} unique emails (${itCount} IT-related, ${rows.length - itCount} other).`);
console.log(`Saved to scripts/job-emails.json and scripts/job-emails.csv`);
