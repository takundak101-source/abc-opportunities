// scripts/build-career-targets.mjs
// Combines:
//  1) Email & Portal job leads extracted from src/data/posts.json
//  2) Curated directory of Zimbabwe, African, and Global tech employers
//     (Banks & Fintech, Betting & Gaming Tech, Telecoms, and Global Remote Tech)
// Outputs src/data/career-targets.json for the /apply dashboard.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const POSTS_FILE = join(__dirname, "../src/data/posts.json");
const OUT_FILE = join(__dirname, "../src/data/career-targets.json");

const CURATED_COMPANIES = [
  // ---- Zimbabwe Banks & Fintech ----
  { name: "CBZ Holdings", sector: "Banking & Fintech", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.cbz.co.zw/careers/", email: "recruitment@cbz.co.zw", notes: "Software Engineers, Core Banking, IT Security" },
  { name: "Stanbic Bank Zimbabwe", sector: "Banking & Fintech", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.stanbicbank.co.zw/zimbabwe/personal/about-us/careers", email: null, notes: "Standard Bank Group IT & Digital Banking" },
  { name: "CABS", sector: "Banking & Fintech", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.cabs.co.zw/about-us/careers", email: null, notes: "Old Mutual / CABS Digital & Systems" },
  { name: "FBC Holdings", sector: "Banking & Fintech", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.fbc.co.zw/careers", email: "hr@fbc.co.zw", notes: "FBC Bank & Microplan IT" },
  { name: "Steward Bank", sector: "Banking & Fintech", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.stewardbank.co.zw/careers", email: null, notes: "EcoCash Holdings Fintech & Square" },
  { name: "NMB Bank Zimbabwe", sector: "Banking & Fintech", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.nmbz.co.zw/careers/", email: null, notes: "Digital Banking & Software" },
  { name: "Ecobank Zimbabwe", sector: "Banking & Fintech", region: "Zimbabwe", method: "Portal", portalUrl: "https://ecobank.com/group/careers", email: null, notes: "Pan-African Banking Tech" },
  { name: "Mukuru", sector: "Banking & Fintech", region: "Africa", method: "Portal", portalUrl: "https://www.mukuru.com/careers/", email: null, notes: "Fintech Engineering, Backend, Mobile" },
  { name: "Paynow Zimbabwe", sector: "Banking & Fintech", region: "Zimbabwe", method: "Email", portalUrl: "https://www.paynow.co.zw/", email: "careers@paynow.co.zw", notes: "Web & Payment Gateway Engineering" },

  // ---- Betting & Gaming Tech (Zimbabwe, Africa & Global) ----
  { name: "AfricaBet Zimbabwe", sector: "Betting & Gaming Tech", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.africabet.co.zw/", email: "hr@africabet.co.zw", notes: "Sportsbook Platform, IT Support, Web" },
  { name: "SpinCity / Moors World of Sport", sector: "Betting & Gaming Tech", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.mwos.co.zw/", email: null, notes: "Retail & Online Betting Systems" },
  { name: "Betway Africa (Super Group)", sector: "Betting & Gaming Tech", region: "Africa", method: "Portal", portalUrl: "https://www.betwaygroup.com/careers/", email: null, notes: "Software Engineers, QA, DevOps, Data" },
  { name: "Hollywoodbets", sector: "Betting & Gaming Tech", region: "Africa", method: "Portal", portalUrl: "https://careers.hollywoodbets.net/", email: null, notes: "Full-Stack, C#, React, Mobile, DevOps" },
  { name: "Betika", sector: "Betting & Gaming Tech", region: "Africa", method: "Portal", portalUrl: "https://www.betika.com/en-ke/careers", email: null, notes: "High-concurrency Betting Systems" },
  { name: "SportPesa", sector: "Betting & Gaming Tech", region: "Africa", method: "Portal", portalUrl: "https://www.sportpesa.com/", email: null, notes: "Backend, Cloud & Payment Integrations" },
  { name: "Flutter Entertainment", sector: "Betting & Gaming Tech", region: "Global Remote", method: "Portal", portalUrl: "https://www.flutter.com/careers/", email: null, notes: "Global Sports Betting & iGaming Tech" },
  { name: "Entain", sector: "Betting & Gaming Tech", region: "Global Remote", method: "Portal", portalUrl: "https://entaingroup.com/careers/", email: null, notes: "Global Gaming Software Engineering" },
  { name: "Bet365", sector: "Betting & Gaming Tech", region: "Global Remote", method: "Portal", portalUrl: "https://www.bet365careers.com/", email: null, notes: "Distributed Systems, Go, C#, JS" },

  // ---- Telecoms & ISP ----
  { name: "Econet Wireless Zimbabwe", sector: "Telecoms & ISP", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.econet.co.zw/careers", email: null, notes: "Software, Billing, Network & Cloud" },
  { name: "Liquid Intelligent Technologies", sector: "Telecoms & ISP", region: "Africa", method: "Portal", portalUrl: "https://liquid.tech/careers/", email: null, notes: "Cloud, Cyber, Fiber & Software" },
  { name: "TelOne Zimbabwe", sector: "Telecoms & ISP", region: "Zimbabwe", method: "Email", portalUrl: "https://www.telone.co.zw/careers", email: "careers@telone.co.zw", notes: "Systems, Network & Software" },
  { name: "Zol / Liquid Home", sector: "Telecoms & ISP", region: "Zimbabwe", method: "Portal", portalUrl: "https://www.zol.co.zw/", email: null, notes: "ISP Systems & Customer Portals" },

  // ---- Global Remote Tech & Job Portals ----
  { name: "Andela", sector: "Global Tech & Remote", region: "Global Remote", method: "Portal", portalUrl: "https://www.andela.com/join-andela", email: null, notes: "Global Remote Software Engineers" },
  { name: "Turing", sector: "Global Tech & Remote", region: "Global Remote", method: "Portal", portalUrl: "https://www.turing.com/jobs", email: null, notes: "Remote Full-Stack, AI, Backend" },
  { name: "RemoteOK", sector: "Global Tech & Remote", region: "Global Remote", method: "Portal", portalUrl: "https://remoteok.com/remote-dev-jobs", email: null, notes: "Global Remote Software Engineering" },
  { name: "We Work Remotely", sector: "Global Tech & Remote", region: "Global Remote", method: "Portal", portalUrl: "https://weworkremotely.com/categories/remote-programming-jobs", email: null, notes: "Programming & DevOps Remote Jobs" },
  { name: "Wellfound (AngelList)", sector: "Global Tech & Remote", region: "Global Remote", method: "Portal", portalUrl: "https://wellfound.com/jobs", email: null, notes: "Startup Software Engineering Roles" },
  { name: "GitLab", sector: "Global Tech & Remote", region: "Global Remote", method: "Portal", portalUrl: "https://about.gitlab.com/jobs/", email: null, notes: "100% Remote Engineering" },
  { name: "Canonical (Ubuntu)", sector: "Global Tech & Remote", region: "Global Remote", method: "Portal", portalUrl: "https://canonical.com/careers", email: null, notes: "Global Remote Python, Go, TS, Linux" },
  { name: "Automattic", sector: "Global Tech & Remote", region: "Global Remote", method: "Portal", portalUrl: "https://automattic.com/work-with-us/", email: null, notes: "WordPress / JS / PHP Remote" },
];

const posts = JSON.parse(readFileSync(POSTS_FILE, "utf8").replace(/^\uFEFF/, ""));
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const LINK_REGEX = /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>/gi;

const portalListings = [];
for (const p of posts) {
  const emails = [
    ...new Set(
      ((p.content || "") + " " + (p.excerpt || "")).match(EMAIL_REGEX) || []
    ),
  ].filter((e) => !/abcopportunities|applynow|example\.com/i.test(e));

  const links = [...(p.content || "").matchAll(LINK_REGEX)]
    .map((m) => m[1])
    .filter((u) => !/abcopportunities|applynow|mailto:/i.test(u));

  if (emails.length === 0 && links.length > 0) {
    portalListings.push({
      title: p.title,
      slug: p.slug,
      category: p.categoryName,
      date: (p.date || "").slice(0, 10),
      applyUrl: links[0],
    });
  }
}

const out = {
  generatedAt: new Date().toISOString(),
  companies: CURATED_COMPANIES,
  portalListings,
};

writeFileSync(OUT_FILE, JSON.stringify(out, null, 2), "utf8");
console.log(
  `Saved ${CURATED_COMPANIES.length} curated tech companies + ${portalListings.length} portal-only job listings to src/data/career-targets.json`
);
