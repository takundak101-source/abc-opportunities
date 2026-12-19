// scripts/send-cv.mjs
// Automated CV sender for extracted job emails.
//
// Usage:
//   node scripts/send-cv.mjs --it-only             (Dry-run preview for IT roles)
//   node scripts/send-cv.mjs --all                 (Dry-run preview for all roles)
//   node scripts/send-cv.mjs --it-only --send      (Actually send to IT roles)
//   node scripts/send-cv.mjs --all --send          (Actually send to all roles)
//
// Required in .env.local (or environment):
//   GMAIL_USER=your.email@gmail.com
//   GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
//   CV_PATH=C:\path\to\Your_CV.pdf
//   APPLICANT_NAME=Takunda Kondongwe
//   APPLICANT_PHONE=+263...

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";

const __dirname = dirname(fileURLToPath(import.meta.url));
const EMAILS_FILE = join(__dirname, "job-emails.json");
const SENT_LOG_FILE = join(__dirname, ".sent-cvs.json");
const FAILED_LOG_FILE = join(__dirname, ".failed-cvs.json");
const FAILED_CSV_FILE = join(__dirname, "failed-cvs.csv");
const ENV_LOCAL_FILE = join(__dirname, "../.env.local");

function loadEnvLocal() {
  if (!existsSync(ENV_LOCAL_FILE)) return;
  const lines = readFileSync(ENV_LOCAL_FILE, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

function buildEmailBody(job, applicantName, applicantPhone) {
  const companyRef = " at your organisation";
  const subject = `Application for Software Engineering Position – ${applicantName}`;
  const text = `Dear Sir/Madam,

Please find attached my cover letter, CV and academic transcript for the Software Engineering position${companyRef}.

I am open to an interview at your convenience.

Yours faithfully,
${applicantName}
${applicantPhone || "+263 775 444 280"}
takundakondongwe866@gmail.com`;

  return { subject, text };
}

async function main() {
  loadEnvLocal();

  const args = process.argv.slice(2);
  const doSend = args.includes("--send");
  const allRoles = args.includes("--all");
  const repeatSent = args.includes("--repeat");
  const testArg = args.find((a) => a.startsWith("--test="));
  const testEmail = testArg ? testArg.split("=")[1]?.trim() : "";
  const itOnly = args.includes("--it-only") || !allRoles;
  const perAcctArg = args.find((a) => a.startsWith("--per-account="));
  const perAccountLimit = perAcctArg
    ? Math.min(Number(perAcctArg.split("=")[1]) || 400, 450)
    : 400;

  // Load up to 10+ Gmail accounts from .env.local (GMAIL_USER / GMAIL_USER_1..N)
  const accounts = [];
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    accounts.push({
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    });
  }
  for (let i = 1; i <= 20; i++) {
    const u = process.env[`GMAIL_USER_${i}`];
    const p = process.env[`GMAIL_APP_PASSWORD_${i}`];
    if (u && p) accounts.push({ user: u, pass: p });
  }

  // Rotate starting Gmail account each day
  if (accounts.length > 1) {
    const dayOffset = (Math.floor(Date.now() / 86400000) + 1) % accounts.length;
    const rotated = accounts.slice(dayOffset).concat(accounts.slice(0, dayOffset));
    accounts.length = 0;
    accounts.push(...rotated);
  }
  const dailyLimit = Math.max(accounts.length, 1) * perAccountLimit;

  if (!existsSync(EMAILS_FILE)) {
    console.error("Run `node scripts/extract-emails.mjs` first.");
    process.exit(1);
  }

  const rawJobs = JSON.parse(readFileSync(EMAILS_FILE, "utf8"));
  const allJobs = rawJobs
    .map((j) =>
      typeof j === "string"
        ? { email: j.trim(), company: "" }
        : { email: (j.email || "").trim(), company: j.company || j.title || "" }
    )
    .filter((j) => j.email);

  const sentSet = new Set(
    existsSync(SENT_LOG_FILE)
      ? JSON.parse(readFileSync(SENT_LOG_FILE, "utf8"))
      : []
  );

  const queue = testEmail
    ? [
        {
          email: testEmail,
          company: "Test Company",
        },
      ]
    : (() => {
        const FREE_DOMAINS = new Set(["gmail.com", "yahoo.com", "outlook.com", "hotmail.com"]);
        const sentDomains = new Set(
          [...sentSet]
            .map((e) => e.split("@")[1])
            .filter((d) => d && !FREE_DOMAINS.has(d))
        );
        return allJobs
          .filter((j) => {
            if (repeatSent) return true;
            const lower = j.email.toLowerCase();
            if (sentSet.has(lower)) return false;
            const domain = lower.split("@")[1];
            if (domain && sentDomains.has(domain)) return false;
            if (domain && !FREE_DOMAINS.has(domain)) sentDomains.add(domain);
            return true;
          })
          .slice(0, dailyLimit);
      })();

  console.log(
    `Mode: ${testEmail ? "TEST EMAIL" : doSend ? "LIVE SEND" : "DRY-RUN PREVIEW"} | Filter: ${
      testEmail ? testEmail : itOnly ? "IT-related only" : "All emails"
    }${repeatSent ? " (REPEAT)" : ""} | Pending: ${queue.length}`
  );

  if (queue.length === 0) {
    console.log("Nothing pending to send.");
    return;
  }

  const applicantName = process.env.APPLICANT_NAME || "Takunda Kondongwe";
  const applicantPhone = process.env.APPLICANT_PHONE || "+263775444280";

  if (!doSend && !testEmail) {
    console.log("\nPreviewing first 10 recipients:");
    for (const job of queue.slice(0, 10)) {
      console.log(`  -> ${job.email}${job.company ? ` (${job.company})` : ""}`);
    }
    console.log(
      "\nTo actually send, add GMAIL_USER, GMAIL_APP_PASSWORD, and CV_PATH to .env.local and run with --send"
    );
    return;
  }

  const cvPaths = (process.env.CV_PATH || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  if (accounts.length === 0 || cvPaths.length === 0) {
    console.error(
      "Missing GMAIL_USER/GMAIL_APP_PASSWORD (or GMAIL_USER_1/GMAIL_APP_PASSWORD_1...) or CV_PATH in .env.local"
    );
    process.exit(1);
  }
  for (const p of cvPaths) {
    if (!existsSync(p)) {
      console.error(`Attachment file not found at: ${p}`);
      process.exit(1);
    }
  }
  const attachments = cvPaths.map((p) => ({ filename: basename(p), path: p }));

  console.log(
    `Using ${accounts.length} Gmail account(s) (max ${perAccountLimit}/account).`
  );

  const transports = accounts.map((acc) => ({
    user: acc.user,
    sentCount: 0,
    transporter: nodemailer.createTransport({
      service: "gmail",
      auth: { user: acc.user, pass: acc.pass },
    }),
  }));

  let acctIdx = 0;
  const failedList = [];

  for (const job of queue) {
    while (
      acctIdx < transports.length &&
      transports[acctIdx].sentCount >= perAccountLimit
    ) {
      acctIdx++;
    }
    if (acctIdx >= transports.length) {
      console.log("Reached daily limit across all configured Gmail accounts.");
      break;
    }

    const current = transports[acctIdx];
    const { subject, text } = buildEmailBody(job, applicantName, applicantPhone);
    try {
      await current.transporter.sendMail({
        from: `"${applicantName}" <${current.user}>`,
        to: job.email,
        subject,
        text,
        attachments,
      });
      current.sentCount++;
      if (!testEmail) {
        sentSet.add(job.email.toLowerCase());
        writeFileSync(SENT_LOG_FILE, JSON.stringify([...sentSet], null, 2));
      }
      console.log(`  SENT [${current.user}] -> ${job.email}`);
    } catch (err) {
      const entry = {
        email: job.email,
        company: job.company || "",
        error: err.message,
        failedAt: new Date().toISOString(),
      };
      failedList.push(entry);
      writeFileSync(FAILED_LOG_FILE, JSON.stringify(failedList, null, 2));
      const csvRows = [
        "email,company,error,failedAt",
        ...failedList.map(
          (f) =>
            `"${f.email}","${f.company.replace(/"/g, '""')}","${f.error.replace(/"/g, '""')}","${f.failedAt}"`
        ),
      ];
      writeFileSync(FAILED_CSV_FILE, csvRows.join("\n"), "utf8");
      console.warn(`  FAILED -> ${job.email}: ${err.message}`);
    }
    // 5-second polite delay to avoid Gmail rate limits
    await new Promise((r) => setTimeout(r, 5000));
  }

  if (failedList.length > 0) {
    console.log(
      `\n${failedList.length} failed email(s) saved to scripts/.failed-cvs.json and scripts/failed-cvs.csv`
    );
  }
  console.log("Done!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
