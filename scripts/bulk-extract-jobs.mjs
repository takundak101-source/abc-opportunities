// scripts/bulk-extract-jobs.mjs
// Fetches up to 10 pages (1,000 posts) from public job board APIs
// and extracts all unique job application emails into scripts/job-emails.json & .csv

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const JSON_FILE = join(__dirname, "job-emails.json");
const CSV_FILE = join(__dirname, "job-emails.csv");

const IT_REGEX =
  /\b(software|developer|engineer|ict|it\b|tech|systems|digital|data|web|network|cyber|cloud|programmer|devops|analyst|support)\b/i;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const BAD_EMAIL = /(abcopportunities|applynow|example\.com|sentry|wixpress|wordpress|cloudflare|w3\.org|schema\.org|\.png|\.jpg|\.webp)/i;

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; JobEmailExtractor/1.0)" },
  });
  if (!res.ok) return [];
  return res.json();
}

async function main() {
  const existing = existsSync(JSON_FILE)
    ? JSON.parse(readFileSync(JSON_FILE, "utf8"))
    : [];
  const seen = new Set(existing.map((e) => e.email.toLowerCase()));
  let added = 0;

  for (let page = 1; page <= 10; page++) {
    console.log(`Fetching job page ${page}/10...`);
    let posts = [];
    try {
      posts = await fetchJson(
        `https://applynow.co.zw/wp-json/wp/v2/posts?per_page=100&page=${page}&orderby=date&order=desc`
      );
    } catch {
      break;
    }
    if (!Array.isArray(posts) || posts.length === 0) break;

    for (const p of posts) {
      const title = (p.title?.rendered || "").replace(/<[^>]+>/g, " ").trim();
      const body = (p.content?.rendered || "") + " " + (p.excerpt?.rendered || "");
      const matches = body.match(EMAIL_REGEX) || [];
      for (const email of new Set(matches)) {
        if (BAD_EMAIL.test(email)) continue;
        const key = email.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        existing.push({
          email,
          isIT: IT_REGEX.test(`${title} ${body}`),
          category: "Job Listing",
          title,
          date: (p.date || "").slice(0, 10),
          slug: p.slug,
        });
        added++;
      }
    }
  }

  existing.sort((a, b) => Number(b.isIT) - Number(a.isIT));
  writeFileSync(JSON_FILE, JSON.stringify(existing, null, 2), "utf8");

  const csv = [
    "type,email,category,date,title",
    ...existing.map(
      (r) =>
        `${r.isIT ? "IT" : "OTHER"},"${r.email}","${r.category}","${r.date}","${r.title.replace(/"/g, '""')}"`
    ),
  ];
  writeFileSync(CSV_FILE, csv.join("\n"), "utf8");
  console.log(`Added ${added} new job emails. Total in list: ${existing.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
