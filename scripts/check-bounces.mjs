import tls from "node:tls";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const FAILED_LOG = resolve("scripts/cv-failed-log.json");

function loadJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function fetchBouncesImap(user, pass) {
  return new Promise((resolvePromise) => {
    const socket = tls.connect(993, "imap.gmail.com", { rejectUnauthorized: true });
    let buffer = "";
    let step = 0;
    let uids = [];
    const bounced = new Set();

    const send = (cmd) => socket.write(cmd + "\r\n");

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      if (step === 0 && buffer.includes("* OK")) {
        step = 1;
        buffer = "";
        send(`a1 LOGIN "${user}" "${pass.replace(/\s+/g, "")}"`);
      } else if (step === 1 && buffer.includes("a1 OK")) {
        step = 2;
        buffer = "";
        send("a2 SELECT INBOX");
      } else if (step === 2 && buffer.includes("a2 OK")) {
        step = 3;
        buffer = "";
        send('a3 SEARCH FROM "mailer-daemon"');
      } else if (step === 3 && buffer.includes("a3 OK")) {
        const match = buffer.match(/\* SEARCH([0-9 ]*)/);
        uids = match ? match[1].trim().split(/\s+/).filter(Boolean).slice(-50) : [];
        buffer = "";
        if (uids.length === 0) {
          step = 5;
          send("a5 LOGOUT");
        } else {
          step = 4;
          send(`a4 FETCH ${uids.join(",")} (BODY[TEXT])`);
        }
      } else if (step === 4 && buffer.includes("a4 OK")) {
        const matches = buffer.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
        for (const email of matches) {
          const lower = email.toLowerCase();
          if (
            !lower.includes("googlemail.com") &&
            !lower.includes("gmail.com") &&
            !lower.includes("google.com") &&
            !lower.includes("mailer-daemon")
          ) {
            bounced.add(lower);
          }
        }
        step = 5;
        buffer = "";
        send("a5 LOGOUT");
      } else if (buffer.includes("a1 NO") || buffer.includes("a2 NO") || buffer.includes("a3 NO")) {
        socket.end();
        resolvePromise([...bounced]);
      } else if (step === 5) {
        socket.end();
        resolvePromise([...bounced]);
      }
    });

    socket.on("error", () => resolvePromise([...bounced]));
    socket.setTimeout(15000, () => {
      socket.destroy();
      resolvePromise([...bounced]);
    });
  });
}

async function main() {
  const accounts = [];
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    accounts.push({ user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD });
  }
  if (process.env.GMAIL_USER_2 && process.env.GMAIL_APP_PASSWORD_2) {
    accounts.push({ user: process.env.GMAIL_USER_2, pass: process.env.GMAIL_APP_PASSWORD_2 });
  }

  const failed = loadJson(FAILED_LOG, []);
  const existing = new Set(failed.map((f) => (f.email || "").toLowerCase()));
  let added = 0;

  for (const acc of accounts) {
    const bounced = await fetchBouncesImap(acc.user, acc.pass);
    for (const email of bounced) {
      if (!existing.has(email)) {
        existing.add(email);
        failed.push({
          email,
          error: "Bounced back (Mailer-Daemon)",
          timestamp: new Date().toISOString(),
        });
        added++;
      }
    }
  }

  writeFileSync(FAILED_LOG, JSON.stringify(failed, null, 2));
  console.log(`Checked ${accounts.length} account(s). Added ${added} bounced email(s). Total failed: ${failed.length}`);
}

main();
