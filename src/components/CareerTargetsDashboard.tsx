"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Mail,
  Search,
} from "lucide-react";
import careerData from "@/data/career-targets.json";
import rawJobEmails from "../../scripts/job-emails.json";
import rawFailedEmails from "../../scripts/cv-failed-log.json";
import rawSentEmails from "../../scripts/cv-sent-log.json";

interface FailedEmailEntry {
  email: string;
  company?: string;
  error?: string;
  timestamp?: string;
}

interface CvEmailEntry {
  email: string;
  company?: string;
}

interface CompanyTarget {
  name: string;
  sector: string;
  region: string;
  method: string;
  portalUrl: string;
  email: string | null;
  notes: string;
}

interface PortalListing {
  title: string;
  slug: string;
  category: string;
  date: string;
  applyUrl: string;
}

export default function CareerTargetsDashboard() {
  const companies = careerData.companies as CompanyTarget[];
  const portalListings = careerData.portalListings as PortalListing[];
  const initialEmails = (rawJobEmails as Array<CvEmailEntry | string>).map((e) =>
    typeof e === "string" ? { email: e, company: "" } : e
  );

  const failedEmails = (rawFailedEmails as FailedEmailEntry[]) || [];
  const sentEmails = ((rawSentEmails as Array<{ email: string; company?: string; timestamp?: string } | string>) || []).map((e) =>
    typeof e === "string" ? { email: e } : e
  );
  const sentSet = new Set(sentEmails.map((e) => e.email.toLowerCase()));

  const [tab, setTab] = useState<"companies" | "portals" | "emails" | "sent" | "failed">("companies");
  const [cvEmails, setCvEmails] = useState<CvEmailEntry[]>(initialEmails);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("abc_custom_emails");
      if (saved) {
        const parsed = JSON.parse(saved) as CvEmailEntry[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCvEmails((prev) => {
            const seen = new Set(prev.map((x) => x.email.toLowerCase()));
            const merged = [...prev];
            for (const item of parsed) {
              if (item?.email && !seen.has(item.email.toLowerCase())) {
                seen.add(item.email.toLowerCase());
                merged.unshift(item);
              }
            }
            return merged;
          });
        }
      }
    } catch {
      // ignore localStorage errors
    }
  }, []);
  const unsentCvEmails = cvEmails.filter((e) => !sentSet.has(e.email.toLowerCase()));
  const [newEmail, setNewEmail] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [search, setSearch] = useState("");
  const [regionFilter, setRegionFilter] = useState("all");
  const [sectorFilter, setSectorFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState<"all" | "portal" | "email">("all");
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      if (regionFilter !== "all" && c.region !== regionFilter) return false;
      if (sectorFilter !== "all" && c.sector !== sectorFilter) return false;
      if (methodFilter === "email" && !c.email) return false;
      if (methodFilter === "portal" && c.email) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.sector.toLowerCase().includes(q) ||
          c.notes.toLowerCase().includes(q) ||
          (c.email && c.email.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [companies, regionFilter, sectorFilter, methodFilter, search]);

  const filteredPortals = useMemo(() => {
    return portalListings.filter((p) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [portalListings, search]);

  const filteredEmails = useMemo(() => {
    if (!search.trim()) return unsentCvEmails;
    const q = search.toLowerCase();
    return unsentCvEmails.filter(
      (e) =>
        e.email.toLowerCase().includes(q) ||
        (e.company && e.company.toLowerCase().includes(q))
    );
  }, [unsentCvEmails, search]);

  async function syncEmailsToGitHub(newEntries: CvEmailEntry[]) {
    const pat =
      typeof window !== "undefined"
        ? window.localStorage.getItem("abc_gh_pat")
        : null;
    if (!pat || newEntries.length === 0) return;
    try {
      const apiUrl =
        "https://api.github.com/repos/takundak101-source/abc-opportunities/contents/scripts/job-emails.json";
      const getRes = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${pat.trim()}`,
          Accept: "application/vnd.github+json",
        },
      });
      if (!getRes.ok) return;
      const fileData = (await getRes.json()) as { content: string; sha: string };
      const decoded = atob(fileData.content.replace(/\n/g, ""));
      const currentList = JSON.parse(decoded) as CvEmailEntry[];
      const seen = new Set(
        currentList.map((x) =>
          (typeof x === "string" ? x : x.email).toLowerCase()
        )
      );
      const merged = [...currentList];
      let added = 0;
      for (const item of newEntries) {
        if (!seen.has(item.email.toLowerCase())) {
          seen.add(item.email.toLowerCase());
          merged.push(item);
          added++;
        }
      }
      if (added === 0) return;
      const updatedContent = btoa(
        unescape(encodeURIComponent(JSON.stringify(merged, null, 2) + "\n"))
      );
      const putRes = await fetch(apiUrl, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${pat.trim()}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: `chore: add ${added} email(s) to job-emails.json from /apply`,
          content: updatedContent,
          sha: fileData.sha,
          branch: "main",
        }),
      });
      if (!putRes.ok) {
        alert(
          `Saved locally, but GitHub sync failed (${putRes.status}). Make sure your GitHub PAT has "Contents: Read and write" permission.`
        );
      }
    } catch {
      // ignore GitHub sync errors
    }
  }

  function handleAddEmail(e: React.FormEvent) {
    e.preventDefault();
    const clean = newEmail.trim();
    if (!clean) {
      alert("Please enter an email address.");
      return;
    }
    if (unsentCvEmails.some((x) => x.email.toLowerCase() === clean.toLowerCase())) {
      alert("That email is already in the unsent list.");
      return;
    }
    if (sentSet.has(clean.toLowerCase())) {
      alert("That email was already sent (see the Emails Sent tab).");
      return;
    }
    const entry = { email: clean, company: newCompany.trim() };
    setCvEmails((prev) => [entry, ...prev]);
    try {
      const saved = window.localStorage.getItem("abc_custom_emails");
      const existing = saved ? (JSON.parse(saved) as CvEmailEntry[]) : [];
      window.localStorage.setItem(
        "abc_custom_emails",
        JSON.stringify([entry, ...existing])
      );
    } catch {
      // ignore localStorage errors
    }
    void syncEmailsToGitHub([entry]);
    setNewEmail("");
    setNewCompany("");
  }

  function importBulkEmails(rawText: string) {
    const lines = rawText.split(/\r?\n/);
    const existing = new Set(cvEmails.map((x) => x.email.toLowerCase()));
    const toAdd: CvEmailEntry[] = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const emailMatch = trimmed.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      if (!emailMatch) continue;
      const email = emailMatch[0];
      const lower = email.toLowerCase();
      if (existing.has(lower) || sentSet.has(lower)) continue;
      existing.add(lower);
      const remainder = trimmed
        .replace(email, "")
        .replace(/^[,;\s-]+|[,;\s-]+$/g, "")
        .replace(/^"|"$/g, "")
        .trim();
      toAdd.push({ email, company: remainder });
    }
    if (toAdd.length === 0) {
      alert("No new unsent emails found in the imported list.");
      return;
    }
    setCvEmails((prev) => [...toAdd, ...prev]);
    try {
      const saved = window.localStorage.getItem("abc_custom_emails");
      const prevSaved = saved ? (JSON.parse(saved) as CvEmailEntry[]) : [];
      window.localStorage.setItem(
        "abc_custom_emails",
        JSON.stringify([...toAdd, ...prevSaved])
      );
    } catch {
      // ignore localStorage errors
    }
    void syncEmailsToGitHub(toAdd);
    alert(`Added ${toAdd.length} new email(s) to CV Emails.`);
  }

  function downloadEmailsCsv() {
    const csv = [
      "email,company",
      ...cvEmails.map(
        (r) => `"${r.email}","${(r.company || "").replace(/"/g, '""')}"`
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "job-emails.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(email);
      setTimeout(() => setCopiedEmail(null), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-white dark:bg-[#0C1E26] p-6 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F0FDFA] dark:bg-slate-800 text-[#0F4C5C] dark:text-teal-300 mb-1.5">
            <Building2 className="w-3.5 h-3.5" />
            Software Engineer Apply Hub
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082F3A] dark:text-white">
            Tech Companies &amp; Application Portals
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Direct career portals for Banks, Betting &amp; Gaming Tech,
            Telecoms, Global Remote companies, plus portal-only job listings.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("companies")}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
              tab === "companies"
                ? "bg-[#0F4C5C] text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            }`}
          >
            Tech Companies ({companies.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("portals")}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
              tab === "portals"
                ? "bg-[#D97706] text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            }`}
          >
            Portal Jobs ({portalListings.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("emails")}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
              tab === "emails"
                ? "bg-emerald-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            }`}
          >
            CV Emails ({unsentCvEmails.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("sent")}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
              tab === "sent"
                ? "bg-teal-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            }`}
          >
            Emails Sent ({sentEmails.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("failed")}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
              tab === "failed"
                ? "bg-rose-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            }`}
          >
            Failed / Refused ({failedEmails.length})
          </button>
          <button
            type="button"
            onClick={async () => {
              const pat =
                typeof window !== "undefined"
                  ? window.localStorage.getItem("abc_gh_pat") ||
                    window.prompt(
                      "Enter your GitHub PAT (with workflow scope) to trigger Get Emails, or Cancel to open GitHub Actions:"
                    )
                  : null;
              if (!pat) {
                window.open(
                  "https://github.com/takundak101-source/abc-opportunities/actions",
                  "_blank",
                  "noopener,noreferrer"
                );
                return;
              }
              window.localStorage.setItem("abc_gh_pat", pat.trim());
              try {
                const res = await fetch(
                  "https://api.github.com/repos/takundak101-source/abc-opportunities/actions/workflows/daily-job-emails.yml/dispatches",
                  {
                    method: "POST",
                    headers: {
                      Authorization: `Bearer ${pat.trim()}`,
                      Accept: "application/vnd.github+json",
                    },
                    body: JSON.stringify({ ref: "main" }),
                  }
                );
                if (res.ok) {
                  alert("Get Emails workflow triggered on GitHub Actions!");
                } else {
                  const err = await res.text();
                  alert(`GitHub API error (${res.status}): ${err}`);
                }
              } catch (e) {
                alert(`Failed to trigger workflow: ${String(e)}`);
              }
            }}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-sky-600 hover:bg-sky-700 text-white transition-colors"
          >
            Get Emails
          </button>
          <button
            type="button"
            onClick={async () => {
              const pat =
                typeof window !== "undefined"
                  ? window.localStorage.getItem("abc_gh_pat") ||
                    window.prompt(
                      "Enter your GitHub PAT (with workflow scope) to trigger Send CV Emails, or Cancel to open GitHub Actions:"
                    )
                  : null;
              if (!pat) {
                window.open(
                  "https://github.com/takundak101-source/abc-opportunities/actions",
                  "_blank",
                  "noopener,noreferrer"
                );
                return;
              }
              window.localStorage.setItem("abc_gh_pat", pat.trim());
              try {
                const saved = window.localStorage.getItem("abc_custom_emails");
                if (saved) {
                  const customList = JSON.parse(saved) as CvEmailEntry[];
                  if (Array.isArray(customList) && customList.length > 0) {
                    await syncEmailsToGitHub(customList);
                  }
                }
                const res = await fetch(
                  "https://api.github.com/repos/takundak101-source/abc-opportunities/actions/workflows/send-cvs.yml/dispatches",
                  {
                    method: "POST",
                    headers: {
                      Authorization: `Bearer ${pat.trim()}`,
                      Accept: "application/vnd.github+json",
                    },
                    body: JSON.stringify({ ref: "main" }),
                  }
                );
                if (res.ok) {
                  alert("Send CV Emails workflow triggered on GitHub Actions!");
                } else {
                  const err = await res.text();
                  alert(`GitHub API error (${res.status}): ${err}`);
                }
              } catch (e) {
                alert(`Failed to trigger workflow: ${String(e)}`);
              }
            }}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
          >
            Send CV Emails
          </button>
          <button
            type="button"
            onClick={async () => {
              const pat =
                typeof window !== "undefined"
                  ? window.localStorage.getItem("abc_gh_pat") ||
                    window.prompt(
                      "Enter your GitHub PAT (with workflow scope) to trigger Repeat Send, or Cancel to open GitHub Actions:"
                    )
                  : null;
              if (!pat) {
                window.open(
                  "https://github.com/takundak101-source/abc-opportunities/actions",
                  "_blank",
                  "noopener,noreferrer"
                );
                return;
              }
              window.localStorage.setItem("abc_gh_pat", pat.trim());
              try {
                const saved = window.localStorage.getItem("abc_custom_emails");
                if (saved) {
                  const customList = JSON.parse(saved) as CvEmailEntry[];
                  if (Array.isArray(customList) && customList.length > 0) {
                    await syncEmailsToGitHub(customList);
                  }
                }
                const res = await fetch(
                  "https://api.github.com/repos/takundak101-source/abc-opportunities/actions/workflows/send-cvs.yml/dispatches",
                  {
                    method: "POST",
                    headers: {
                      Authorization: `Bearer ${pat.trim()}`,
                      Accept: "application/vnd.github+json",
                    },
                    body: JSON.stringify({ ref: "main", inputs: { repeat: "true" } }),
                  }
                );
                if (res.ok) {
                  alert("Repeat Send workflow triggered on GitHub Actions!");
                } else {
                  const err = await res.text();
                  alert(`GitHub API error (${res.status}): ${err}`);
                }
              } catch (e) {
                alert(`Failed to trigger workflow: ${String(e)}`);
              }
            }}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-purple-600 hover:bg-purple-700 text-white transition-colors"
          >
            Repeat Send
          </button>
          <button
            type="button"
            onClick={async () => {
              const pat =
                typeof window !== "undefined"
                  ? window.localStorage.getItem("abc_gh_pat") ||
                    window.prompt(
                      "Enter your GitHub PAT (with workflow scope) to trigger a Test Email, or Cancel to open GitHub Actions:"
                    )
                  : null;
              if (!pat) {
                window.open(
                  "https://github.com/takundak101-source/abc-opportunities/actions",
                  "_blank",
                  "noopener,noreferrer"
                );
                return;
              }
              window.localStorage.setItem("abc_gh_pat", pat.trim());
              try {
                const res = await fetch(
                  "https://api.github.com/repos/takundak101-source/abc-opportunities/actions/workflows/send-test-email.yml/dispatches",
                  {
                    method: "POST",
                    headers: {
                      Authorization: `Bearer ${pat.trim()}`,
                      Accept: "application/vnd.github+json",
                    },
                    body: JSON.stringify({ ref: "main" }),
                  }
                );
                if (res.ok) {
                  alert("Test email workflow triggered on GitHub Actions!");
                } else {
                  const err = await res.text();
                  alert(`GitHub API error (${res.status}): ${err}`);
                }
              } catch (e) {
                alert(`Failed to trigger workflow: ${String(e)}`);
              }
            }}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-amber-500 hover:bg-amber-600 text-white transition-colors"
          >
            Send Test Email
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#0C1E26] p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 flex flex-col sm:flex-row flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search companies, banks, betting, remote..."
            className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F4C5C]"
          />
        </div>

        {tab === "companies" && (
          <>
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 font-medium"
            >
              <option value="all">All Regions</option>
              <option value="Zimbabwe">Zimbabwe</option>
              <option value="Africa">Africa</option>
              <option value="Global Remote">Global Remote</option>
            </select>

            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 font-medium"
            >
              <option value="all">All Sectors</option>
              <option value="Banking & Fintech">Banking &amp; Fintech</option>
              <option value="Betting & Gaming Tech">Betting &amp; Gaming Tech</option>
              <option value="Telecoms & ISP">Telecoms &amp; ISP</option>
              <option value="Global Tech & Remote">Global Tech &amp; Remote</option>
            </select>
            <select
              value={methodFilter}
              onChange={(e) =>
                setMethodFilter(e.target.value as "all" | "portal" | "email")
              }
              className="px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 font-medium"
            >
              <option value="all">All Methods (Portals + Emails)</option>
              <option value="portal">Portal Only</option>
              <option value="email">Has Email</option>
            </select>
          </>
        )}
      </div>

      {/* Companies Grid */}
      {tab === "companies" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCompanies.map((c) => (
            <div
              key={c.name}
              className="bg-white dark:bg-[#0C1E26] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full font-bold bg-teal-50 dark:bg-teal-950/70 text-[#0F4C5C] dark:text-teal-300">
                    {c.sector}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium">
                    <Globe className="w-3.5 h-3.5" />
                    {c.region}
                  </span>
                </div>
                <h2 className="text-lg font-extrabold text-[#082F3A] dark:text-white">
                  {c.name}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  {c.notes}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                <a
                  href={c.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F4C5C] hover:bg-[#082F3A] text-white text-xs font-bold"
                >
                  Open Portal
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                {c.email && (
                  <>
                    <a
                      href={`mailto:${c.email}?subject=${encodeURIComponent(
                        "Application: Software Engineer / IT Specialist"
                      )}`}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-bold"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Email
                    </a>
                    <button
                      type="button"
                      onClick={() => copyEmail(c.email!)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {copiedEmail === c.email ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedEmail === c.email ? "Copied" : c.email}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : tab === "portals" ? (
        <div className="space-y-3">
          {filteredPortals.map((p) => (
            <div
              key={p.slug}
              className="bg-white dark:bg-[#0C1E26] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span className="font-bold text-[#0F4C5C] dark:text-teal-300">
                    {p.category}
                  </span>
                  <span>•</span>
                  <span>{p.date}</span>
                </div>
                <h2 className="text-sm sm:text-base font-bold text-[#082F3A] dark:text-white">
                  {p.title}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={`/blog/${p.slug}`}
                  className="px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Details
                </Link>
                <a
                  href={p.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-bold"
                >
                  Apply on Portal
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      ) : tab === "emails" ? (
        <div className="space-y-4">
          <form
            onSubmit={handleAddEmail}
            className="bg-white dark:bg-[#0C1E26] p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="hr@company.com"
              className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="Company name (optional)"
              className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shrink-0"
            >
              + Add Email
            </button>
            <button
              type="button"
              onClick={downloadEmailsCsv}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 shrink-0"
            >
              Export CSV
            </button>
            <label className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              Import CSV
              <input
                type="file"
                accept=".csv,.txt"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const text = await file.text();
                  importBulkEmails(text);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => setShowBulkPaste((v) => !v)}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 shrink-0"
            >
              Paste List
            </button>
          </form>

          {showBulkPaste && (
            <div className="bg-white dark:bg-[#0C1E26] p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 space-y-2.5">
              <textarea
                rows={5}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={"Paste emails (one per line or CSV, e.g. hr@company.com, Company Name)"}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 font-mono"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkPaste(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    importBulkEmails(bulkText);
                    setBulkText("");
                    setShowBulkPaste(false);
                  }}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  Add All Emails
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredEmails
              .filter((item) => !sentSet.has(item.email.toLowerCase()))
              .map((item) => (
              <div
                key={item.email}
                className="bg-white dark:bg-[#0C1E26] rounded-xl border border-[#E2E8F0] dark:border-slate-700 p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#082F3A] dark:text-white truncate">
                    {item.email}
                  </p>
                  {item.company && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.company}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={`mailto:${item.email}?subject=${encodeURIComponent(
                      "Application: Software Engineer / IT Specialist – Takunda Kondongwe"
                    )}`}
                    className="p-2 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white"
                    title="Email now"
                  >
                    <Mail className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => copyEmail(item.email)}
                    className="p-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    title="Copy email"
                  >
                    {copiedEmail === item.email ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "sent" && (
        <div className="bg-white dark:bg-[#0C1E26] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 p-4">
          {sentEmails.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No emails sent yet. Sent emails will appear here as a list and will not be sent again unless you click Repeat Send.
            </p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] dark:divide-slate-800 text-sm">
              {sentEmails
                .filter(
                  (item) =>
                    !search.trim() ||
                    item.email.toLowerCase().includes(search.toLowerCase()) ||
                    (item.company &&
                      item.company.toLowerCase().includes(search.toLowerCase()))
                )
                .map((item, idx) => (
                <li key={`${item.email}-${idx}`} className="py-2 flex items-center justify-between gap-4">
                  <span className="font-mono text-slate-800 dark:text-slate-100">{item.email}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {item.company || ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "failed" && (
        <div className="space-y-3">
          {failedEmails.length === 0 ? (
            <div className="bg-white dark:bg-[#0C1E26] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 p-6 text-sm text-slate-600 dark:text-slate-300">
              No failed or refused emails logged yet. When a CV send fails, it will appear here with the error details.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {failedEmails.map((item, idx) => (
                <div
                  key={`${item.email}-${idx}`}
                  className="bg-white dark:bg-[#0C1E26] rounded-xl border border-rose-200 dark:border-rose-900/50 p-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold text-rose-700 dark:text-rose-300 truncate">
                      {item.email}
                    </p>
                    {item.company && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                        {item.company}
                      </p>
                    )}
                    {item.error && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 break-words">
                        {item.error}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyEmail(item.email)}
                    className="p-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0"
                    title="Copy email"
                  >
                    {copiedEmail === item.email ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
