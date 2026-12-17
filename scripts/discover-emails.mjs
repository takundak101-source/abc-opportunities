// scripts/discover-emails.mjs
// Discovers public HR/careers emails from company career/contact pages AND
// fetches live remote Software Engineering jobs from public APIs (Remotive & Arbeitnow).
// Merges discovered emails into scripts/job-emails.json + scripts/job-emails.csv
// and updates src/data/career-targets.json for the /apply dashboard.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TARGETS_FILE = join(__dirname, "../src/data/career-targets.json");
const EMAILS_JSON = join(__dirname, "job-emails.json");
const EMAILS_CSV = join(__dirname, "job-emails.csv");

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const GOOD_PREFIX = /^(careers|jobs|hr|recruitment|recruit|vacancies|talent|hiring|info|contact|admin|cv|applications)@/i;
const BAD_EMAIL = /(sentry|wixpress|example\.com|wordpress|cloudflare|w3\.org|schema\.org|\.png|\.jpg|\.webp)/i;

async function fetchText(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CareerDiscovery/1.0)" },
    });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

async function scanCompanyForEmails(company) {
  const found = new Set();
  if (company.email) found.add(company.email);

  let origin = "";
  try {
    origin = new URL(company.portalUrl).origin;
  } catch {
    return [...found];
  }

  const urls = [...new Set([company.portalUrl, `${origin}/contact`, `${origin}/contact-us`, origin])];
  for (const url of urls) {
    const html = await fetchText(url);
    if (!html) continue;
    const matches = html.match(EMAIL_REGEX) || [];
    for (const m of matches) {
      if (!BAD_EMAIL.test(m) && GOOD_PREFIX.test(m)) {
        found.add(m);
      }
    }
    if (found.size > 0) break;
  }
  return [...found];
}

async function fetchRemotiveJobs() {
  try {
    const raw = await fetchText("https://remotive.com/api/remote-jobs?limit=50", 10000);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return (data.jobs || []).map((j) => ({
      title: `${j.company_name}: ${j.title}`,
      slug: `remotive-${j.id}`,
      category: j.category || "Global Remote",
      date: (j.publication_date || "").slice(0, 10),
      applyUrl: j.url,
    }));
  } catch {
    return [];
  }
}

async function fetchArbeitnowJobs() {
  try {
    const raw = await fetchText("https://www.arbeitnow.com/api/job-board-api", 10000);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return (data.data || [])
      .slice(0, 50)
      .map((j) => ({
        title: `${j.company_name}: ${j.title}`,
        slug: `arbeitnow-${j.slug}`,
        category: j.remote ? "Global Remote" : "Global Jobs",
        date: new Date((j.created_at || Date.now() / 1000) * 1000).toISOString().slice(0, 10),
        applyUrl: j.url,
      }));
  } catch {
    return [];
  }
}

async function fetchJobicyJobs() {
  try {
    const raw = await fetchText("https://jobicy.com/api/v2/remote-jobs?count=50", 10000);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return (data.jobs || []).map((j) => ({
      title: `${j.companyName}: ${j.jobTitle}`,
      slug: `jobicy-${j.id}`,
      category: "Global Remote",
      date: (j.pubDate || "").slice(0, 10),
      applyUrl: j.url,
    }));
  } catch {
    return [];
  }
}

async function main() {
  const targets = JSON.parse(readFileSync(TARGETS_FILE, "utf8"));
  const existingEmails = existsSync(EMAILS_JSON)
    ? JSON.parse(readFileSync(EMAILS_JSON, "utf8"))
    : [];

  const seenEmails = new Set(existingEmails.map((e) => e.email.toLowerCase()));
  let addedEmails = 0;

  console.log(`Scanning ${targets.companies.length} tech companies for public career emails...`);
  for (const company of targets.companies) {
    const emails = await scanCompanyForEmails(company);
    if (emails.length > 0 && !company.email) {
      company.email = emails[0];
    }
    for (const email of emails) {
      const key = email.toLowerCase();
      if (!seenEmails.has(key)) {
        seenEmails.add(key);
        existingEmails.unshift({
          email,
          isIT: true,
          category: company.sector,
          title: `${company.name} – Software / IT Opportunities`,
          date: new Date().toISOString().slice(0, 10),
          slug: company.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        });
        addedEmails++;
        console.log(`  + EMAIL: ${email} (${company.name})`);
      }
    }
  }

  console.log("Fetching live Remote jobs from Remotive, Arbeitnow & Jobicy...");
  const [remotive, arbeitnow, jobicy] = await Promise.all([
    fetchRemotiveJobs(),
    fetchArbeitnowJobs(),
    fetchJobicyJobs(),
  ]);
  console.log(`  Remotive: ${remotive.length} | Arbeitnow: ${arbeitnow.length} | Jobicy: ${jobicy.length}`);

  const existingPortalUrls = new Set(targets.portalListings.map((p) => p.applyUrl));
  const newPortals = [...remotive, ...arbeitnow, ...jobicy].filter(
    (j) => j.applyUrl && !existingPortalUrls.has(j.applyUrl)
  );
  targets.portalListings = [...newPortals, ...targets.portalListings];
  targets.generatedAt = new Date().toISOString();

  writeFileSync(TARGETS_FILE, JSON.stringify(targets, null, 2), "utf8");
  writeFileSync(EMAILS_JSON, JSON.stringify(existingEmails, null, 2), "utf8");

  const csvLines = [
    "type,email,category,date,title",
    ...existingEmails.map(
      (r) =>
        `${r.isIT ? "IT" : "OTHER"},"${r.email}","${r.category}","${r.date}","${r.title.replace(/"/g, '""')}"`
    ),
  ];
  writeFileSync(EMAILS_CSV, csvLines.join("\n"), "utf8");

  console.log(
    `\nDone! Added ${addedEmails} new company emails (Total: ${existingEmails.length}) and ${newPortals.length} live remote dev portal jobs (Total: ${targets.portalListings.length}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
