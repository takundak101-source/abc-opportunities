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
  const subject = `Application: Software Engineer / IT Specialist – ${applicantName}`;
  const text = `Dear Hiring Team,

I am writing to express my interest in software engineering, IT, and related technical opportunities within your organisation (referencing: ${job.title}).

I am a Software Engineer with hands-on experience building, deploying, and maintaining full-stack web applications, REST APIs, cloud-hosted platforms, and automated systems. Please find my Curriculum Vitae attached for your consideration.

I would welcome the opportunity to discuss how my technical skills can add value to your team.

Kind regards,
${applicantName}${applicantPhone ? `\n${applicantPhone}` : ""}`;

  return { subject, text };
}

async function main() {
  loadEnvLocal();

  const args = process.argv.slice(2);
  const doSend = args.includes("--send");
  const allRoles = args.includes("--all");
  const itOnly = args.includes("--it-only") || !allRoles;
  const limitArg = args.find((a) => a.startsWith("--limit="));
  const dailyLimit = limitArg ? Math.min(Number(limitArg.split("=")[1]) || 450, 450) : 450;

  if (!existsSync(EMAILS_FILE)) {
    console.error("Run `node scripts/extract-emails.mjs` first.");
    process.exit(1);
  }

  const allJobs = JSON.parse(readFileSync(EMAILS_FILE, "utf8"));
  const sentSet = new Set(
    existsSync(SENT_LOG_FILE)
      ? JSON.parse(readFileSync(SENT_LOG_FILE, "utf8"))
      : []
  );

  const queue = allJobs
    .filter((j) => {
      if (sentSet.has(j.email.toLowerCase())) return false;
      return itOnly ? j.isIT : true;
    })
    .slice(0, dailyLimit);

  console.log(
    `Mode: ${doSend ? "LIVE SEND" : "DRY-RUN PREVIEW"} | Filter: ${
      itOnly ? "IT-related only" : "All emails"
    } | Pending: ${queue.length}`
  );

  if (queue.length === 0) {
    console.log("Nothing pending to send.");
    return;
  }

  const applicantName = process.env.APPLICANT_NAME || "Takunda Kondongwe";
  const applicantPhone = process.env.APPLICANT_PHONE || "";

  if (!doSend) {
    console.log("\nPreviewing first 10 recipients:");
    for (const job of queue.slice(0, 10)) {
      console.log(`  -> ${job.email}  (${job.title.slice(0, 65)})`);
    }
    console.log(
      "\nTo actually send, add GMAIL_USER, GMAIL_APP_PASSWORD, and CV_PATH to .env.local and run with --send"
    );
    return;
  }

  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;
  const cvPath = process.env.CV_PATH;

  if (!gmailUser || !gmailPass || !cvPath) {
    console.error(
      "Missing GMAIL_USER, GMAIL_APP_PASSWORD, or CV_PATH in .env.local"
    );
    process.exit(1);
  }
  if (!existsSync(cvPath)) {
    console.error(`CV file not found at: ${cvPath}`);
    process.exit(1);
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: gmailUser,
      pass: gmailPass,
    },
  });

  const failedList = [];

  for (const job of queue) {
    const { subject, text } = buildEmailBody(job, applicantName, applicantPhone);
    try {
      await transporter.sendMail({
        from: `"${applicantName}" <${gmailUser}>`,
        to: job.email,
        subject,
        text,
        attachments: [{ filename: basename(cvPath), path: cvPath }],
      });
      sentSet.add(job.email.toLowerCase());
      writeFileSync(SENT_LOG_FILE, JSON.stringify([...sentSet], null, 2));
      console.log(`  SENT -> ${job.email}`);
    } catch (err) {
      const entry = {
        email: job.email,
        title: job.title,
        slug: job.slug,
        postUrl: `https://abcopportunities.com/blog/${job.slug}`,
        error: err.message,
        failedAt: new Date().toISOString(),
      };
      failedList.push(entry);
      writeFileSync(FAILED_LOG_FILE, JSON.stringify(failedList, null, 2));
      const csvRows = [
        "email,title,postUrl,error,failedAt",
        ...failedList.map(
          (f) =>
            `"${f.email}","${f.title.replace(/"/g, '""')}","${f.postUrl}","${f.error.replace(/"/g, '""')}","${f.failedAt}"`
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
