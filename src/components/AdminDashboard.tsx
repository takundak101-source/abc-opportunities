"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Github,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import initialPosts from "@/data/posts.json";
import { getFirebaseAuth } from "@/lib/firebase";
import { formatPostDate, OpportunityPost } from "@/lib/posts";
import { SITE_CONFIG } from "@/lib/site";

const CATEGORY_OPTIONS = [
  { slug: "remote", name: "Remote" },
  { slug: "zimbabwe", name: "Zimbabwe" },
  { slug: "fellowships", name: "Fellowships" },
  { slug: "careerhack", name: "CareerHack" },
  { slug: "consultancies", name: "Consultancies" },
  { slug: "internships", name: "Internships" },
  { slug: "online-courses", name: "Online Courses" },
];

const STORAGE_KEY = "abc_admin_github_cfg";
const POSTS_PATH = "src/data/posts.json";

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodeUtf8Base64(base64: string): string {
  const clean = base64.replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

function formatFirebaseError(err: unknown): string {
  const code = (err as { code?: string })?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many login attempts. Please wait a moment and try again.";
    case "auth/operation-not-allowed":
      return "This sign-in method is not enabled in Firebase Console → Authentication → Sign-in method.";
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed before completing.";
    default:
      return err instanceof Error
        ? err.message
        : "Firebase sign-in failed. Please try again.";
  }
}

interface EditorState {
  mode: "create" | "edit";
  originalSlug?: string;
  id: number;
  title: string;
  slug: string;
  categorySlug: string;
  tagsText: string;
  featuredImage: string;
  date: string;
  excerpt: string;
  content: string;
  sourceUrl: string;
}

export default function AdminDashboard() {
  // Firebase Authentication state
  const [user, setUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  // Posts state
  const [posts, setPosts] = useState<OpportunityPost[]>(
    initialPosts as OpportunityPost[]
  );
  const [dirtyCount, setDirtyCount] = useState(0);
  const [selectedSlugs, setSelectedSlugs] = useState<Set<string>>(new Set());

  // Search & filter
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");

  // Social share modal
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Quick add email to CV list
  const [cvEmailInput, setCvEmailInput] = useState("");
  const [cvCompanyInput, setCvCompanyInput] = useState("");

  // GitHub config
  const [owner, setOwner] = useState("takundak101-source");
  const [repo, setRepo] = useState("abc-opportunities");
  const [branch, setBranch] = useState("main");
  const [token, setToken] = useState("");
  const [rememberToken, setRememberToken] = useState(false);
  const [fileSha, setFileSha] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  // Status & loading
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  // Modal editor
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  // Listen to Firebase Auth state & restore GitHub config
  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setLoginError(
        "Firebase API key is not configured. Add FIREBASE_API_KEY to GitHub Secrets (or NEXT_PUBLIC_FIREBASE_API_KEY in .env.local)."
      );
      setAuthChecking(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (
        firebaseUser &&
        SITE_CONFIG.allowedAdminEmail &&
        firebaseUser.email?.toLowerCase() !==
          SITE_CONFIG.allowedAdminEmail.toLowerCase()
      ) {
        await signOut(auth);
        setUser(null);
        setLoginError(
          `Access denied for ${firebaseUser.email}. Sign in with the authorized admin account.`
        );
      } else {
        setUser(firebaseUser);
      }
      setAuthChecking(false);
    });

    try {
      const saved =
        localStorage.getItem(STORAGE_KEY) ||
        sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.owner) setOwner(parsed.owner);
        if (parsed.repo) setRepo(parsed.repo);
        if (parsed.branch) setBranch(parsed.branch);
        if (parsed.token) setToken(parsed.token);
        if (localStorage.getItem(STORAGE_KEY)) setRememberToken(true);
      }
    } catch {
      // Ignore storage errors
    }

    return () => unsub();
  }, []);

  function saveConnectionConfig(nextToken = token) {
    const payload = JSON.stringify({ owner, repo, branch, token: nextToken });
    try {
      sessionStorage.setItem(STORAGE_KEY, payload);
      if (rememberToken) {
        localStorage.setItem(STORAGE_KEY, payload);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    const auth = getFirebaseAuth();
    if (!auth) {
      setLoginError("Firebase API key is not configured.");
      return;
    }
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword("");
    } catch (err) {
      setLoginError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleLogin() {
    setLoginError(null);
    const auth = getFirebaseAuth();
    if (!auth) {
      setLoginError("Firebase API key is not configured.");
      return;
    }
    setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      setLoginError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    try {
      const auth = getFirebaseAuth();
      if (auth) await signOut(auth);
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore signout errors
    }
    setStatus(null);
  }

  async function loadFromGitHub(overrideToken?: string) {
    const activeToken = (overrideToken ?? token).trim();
    if (!activeToken) {
      setShowSettings(true);
      setStatus({
        type: "error",
        message: "Enter your GitHub Personal Access Token first.",
      });
      return;
    }
    setBusy(true);
    setStatus(null);
    saveConnectionConfig(activeToken);
    try {
      const res = await fetch(
        `https://api.github.com/repos/${owner.trim()}/${repo.trim()}/contents/${POSTS_PATH}?ref=${encodeURIComponent(
          branch.trim()
        )}`,
        {
          headers: {
            Authorization: `Bearer ${activeToken}`,
            Accept: "application/vnd.github+json",
          },
          cache: "no-store",
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `GitHub API error (${res.status})`);
      }
      const data = await res.json();
      setFileSha(data.sha);
      const decoded = decodeUtf8Base64(data.content).replace(/^\uFEFF/, "");
      const loaded = JSON.parse(decoded) as OpportunityPost[];
      setPosts(loaded);
      setDirtyCount(0);
      setSelectedSlugs(new Set());
      setShowSettings(false);
      setStatus({
        type: "success",
        message: `Connected to ${owner}/${repo}. Loaded ${loaded.length} live posts.`,
      });
    } catch (err) {
      setStatus({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to load from GitHub.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function publishToGitHub() {
    if (!token.trim()) {
      setShowSettings(true);
      setStatus({
        type: "error",
        message: "Connect your GitHub token first to publish live changes.",
      });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      let shaToUse = fileSha;
      const metaRes = await fetch(
        `https://api.github.com/repos/${owner.trim()}/${repo.trim()}/contents/${POSTS_PATH}?ref=${encodeURIComponent(
          branch.trim()
        )}`,
        {
          headers: {
            Authorization: `Bearer ${token.trim()}`,
            Accept: "application/vnd.github+json",
          },
          cache: "no-store",
        }
      );
      if (metaRes.ok) {
        const metaData = await metaRes.json();
        shaToUse = metaData.sha;
      }

      const contentBase64 = encodeUtf8Base64(JSON.stringify(posts, null, 2));
      const putRes = await fetch(
        `https://api.github.com/repos/${owner.trim()}/${repo.trim()}/contents/${POSTS_PATH}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token.trim()}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: `admin: update opportunity posts (${user?.email || "admin"})`,
            content: contentBase64,
            branch: branch.trim(),
            ...(shaToUse ? { sha: shaToUse } : {}),
          }),
        }
      );

      if (!putRes.ok) {
        const err = await putRes.json().catch(() => ({}));
        throw new Error(err.message || `Commit failed (${putRes.status})`);
      }

      const putData = await putRes.json();
      setFileSha(putData.content?.sha ?? null);
      setDirtyCount(0);
      setStatus({
        type: "success",
        message:
          "Saved to GitHub! GitHub Actions is rebuilding and deploying your live site (~2 minutes).",
      });
    } catch (err) {
      setStatus({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to publish to GitHub.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function triggerContentSync() {
    if (!token.trim()) {
      setShowSettings(true);
      setStatus({
        type: "error",
        message: "Connect your GitHub token first to trigger a sync.",
      });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(
        `https://api.github.com/repos/${owner.trim()}/${repo.trim()}/actions/workflows/sync-deploy.yml/dispatches`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token.trim()}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ref: branch.trim() }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Trigger failed (${res.status})`);
      }
      setStatus({
        type: "success",
        message:
          "Triggered content sync workflow on GitHub Actions! Click Connect & Load Live Posts in ~1 minute.",
      });
    } catch (err) {
      setStatus({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to trigger sync.",
      });
    } finally {
      setBusy(false);
    }
  }

  function downloadPostsJson() {
    const blob = new Blob([JSON.stringify(posts, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "posts.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function addEmailToCvList(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = cvEmailInput.trim();
    const cleanCompany = cvCompanyInput.trim();
    if (!cleanEmail) return;
    if (!token.trim()) {
      setShowSettings(true);
      setStatus({
        type: "error",
        message: "Connect your GitHub token first to save emails to your CV list.",
      });
      return;
    }

    setBusy(true);
    setStatus(null);
    try {
      const apiPath = `https://api.github.com/repos/${owner.trim()}/${repo.trim()}/contents/scripts/job-emails.json`;
      const getRes = await fetch(
        `${apiPath}?ref=${encodeURIComponent(branch.trim())}`,
        {
          headers: {
            Authorization: `Bearer ${token.trim()}`,
            Accept: "application/vnd.github+json",
          },
          cache: "no-store",
        }
      );

      let existingList: Array<{ email: string; company?: string } | string> = [];
      let sha: string | undefined;
      if (getRes.ok) {
        const data = await getRes.json();
        sha = data.sha;
        existingList = JSON.parse(decodeUtf8Base64(data.content).replace(/^\uFEFF/, ""));
      }

      const alreadyExists = existingList.some((item) => {
        const addr = typeof item === "string" ? item : item.email;
        return addr?.toLowerCase() === cleanEmail.toLowerCase();
      });

      if (alreadyExists) {
        setStatus({
          type: "info",
          message: `${cleanEmail} is already in your CV list.`,
        });
        setBusy(false);
        return;
      }

      const updated = [{ email: cleanEmail, company: cleanCompany }, ...existingList];
      const putRes = await fetch(apiPath, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token.trim()}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: `admin: add ${cleanEmail} to CV list`,
          content: encodeUtf8Base64(JSON.stringify(updated, null, 2)),
          branch: branch.trim(),
          ...(sha ? { sha } : {}),
        }),
      });

      if (!putRes.ok) {
        const err = await putRes.json().catch(() => ({}));
        throw new Error(err.message || `Failed (${putRes.status})`);
      }

      setCvEmailInput("");
      setCvCompanyInput("");
      setStatus({
        type: "success",
        message: `Added ${cleanEmail} to scripts/job-emails.json! Total: ${updated.length}.`,
      });
    } catch (err) {
      setStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to add email.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setStatus({ type: "error", message: "Clipboard copy blocked by browser." });
    }
  }

  async function triggerBatchSocialWorkflow(batchPosts: OpportunityPost[]) {
    if (!token.trim()) {
      setShowShareModal(false);
      setShowSettings(true);
      setStatus({
        type: "error",
        message: "Connect your GitHub token first to auto-post via GitHub.",
      });
      return;
    }
    if (batchPosts.length === 0) return;

    setBusy(true);
    setStatus(null);
    try {
      const slugs = batchPosts
        .slice(0, 25)
        .map((p) => p.slug)
        .join(",");
      const res = await fetch(
        `https://api.github.com/repos/${owner.trim()}/${repo.trim()}/actions/workflows/sync-deploy.yml/dispatches`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token.trim()}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ref: branch.trim(),
            inputs: { share_slugs: slugs },
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Trigger failed (${res.status})`);
      }
      setShowShareModal(false);
      setStatus({
        type: "success",
        message: `Sent ${Math.min(batchPosts.length, 25)} post(s) to GitHub Social Auto-Poster!`,
      });
    } catch (err) {
      setStatus({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to trigger batch social share.",
      });
    } finally {
      setBusy(false);
    }
  }

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (dateFilter && !(post.date || "").startsWith(dateFilter)) {
        return false;
      }
      if (
        categoryFilter !== "all" &&
        post.categorySlug !== categoryFilter &&
        !post.categories.includes(categoryFilter)
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          post.title.toLowerCase().includes(q) ||
          post.slug.toLowerCase().includes(q) ||
          post.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [posts, categoryFilter, search, dateFilter]);

  const shareBatchPosts = useMemo(() => {
    if (selectedSlugs.size > 0) {
      return posts.filter((p) => selectedSlugs.has(p.slug));
    }
    return filteredPosts.slice(0, 25);
  }, [posts, filteredPosts, selectedSlugs]);

  const todayIsoDate = new Date().toISOString().slice(0, 10);

  const counts = useMemo(() => {
    return {
      total: posts.length,
      remote: posts.filter((p) => p.categorySlug === "remote").length,
      zimbabwe: posts.filter((p) => p.categorySlug === "zimbabwe").length,
      fellowships: posts.filter((p) => p.categorySlug === "fellowships").length,
      careerhack: posts.filter((p) => p.categorySlug === "careerhack").length,
    };
  }, [posts]);

  function openCreateModal() {
    const nowIso = new Date().toISOString().slice(0, 16);
    setPreviewMode(false);
    setEditor({
      mode: "create",
      id: Date.now(),
      title: "",
      slug: "",
      categorySlug: "remote",
      tagsText: "global",
      featuredImage: "",
      date: nowIso,
      excerpt: "",
      content: "<p>Write opportunity details here...</p>",
      sourceUrl: "",
    });
  }

  function openEditModal(post: OpportunityPost) {
    setPreviewMode(false);
    setEditor({
      mode: "edit",
      originalSlug: post.slug,
      id: post.id,
      title: post.title,
      slug: post.slug,
      categorySlug: post.categorySlug,
      tagsText: post.tags.join(", "),
      featuredImage: post.featuredImage || "",
      date: post.date.slice(0, 16),
      excerpt: post.excerpt,
      content: post.content,
      sourceUrl: post.sourceUrl,
    });
  }

  function saveEditorPost(e: React.FormEvent) {
    e.preventDefault();
    if (!editor) return;

    const cleanTitle = editor.title.trim();
    const cleanSlug = slugify(editor.slug || cleanTitle);
    if (!cleanTitle || !cleanSlug) {
      setStatus({
        type: "error",
        message: "Title and slug are required.",
      });
      return;
    }

    const duplicate = posts.find(
      (p) =>
        p.slug === cleanSlug &&
        (editor.mode === "create" || p.slug !== editor.originalSlug)
    );
    if (duplicate) {
      setStatus({
        type: "error",
        message: `Another post already uses slug "${cleanSlug}". Please choose a unique slug.`,
      });
      return;
    }

    const cat =
      CATEGORY_OPTIONS.find((c) => c.slug === editor.categorySlug) ??
      CATEGORY_OPTIONS[0];
    const tags = editor.tagsText
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const plainText = editor.content
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const cleanExcerpt =
      editor.excerpt.trim() ||
      (plainText.length > 180
        ? plainText.slice(0, 177).trimEnd() + "..."
        : plainText);

    const updatedPost: OpportunityPost = {
      id: editor.id,
      slug: cleanSlug,
      title: cleanTitle,
      excerpt: cleanExcerpt,
      content: editor.content,
      date: editor.date.length === 16 ? `${editor.date}:00` : editor.date,
      categorySlug: cat.slug,
      categoryName: cat.name,
      categories: [cat.slug],
      tags,
      featuredImage: editor.featuredImage.trim() || null,
      sourceUrl:
        editor.sourceUrl.trim() ||
        `https://abcopportunities.com/blog/${cleanSlug}`,
    };

    if (editor.mode === "create") {
      setPosts((prev) =>
        [updatedPost, ...prev].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        )
      );
    } else {
      setPosts((prev) =>
        prev
          .map((p) => (p.slug === editor.originalSlug ? updatedPost : p))
          .sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          )
      );
    }

    setDirtyCount((c) => c + 1);
    setEditor(null);
    setStatus({
      type: "info",
      message: `${
        editor.mode === "create" ? "Added" : "Updated"
      } "${cleanTitle}". Click "Publish to Live Site" when ready to deploy.`,
    });
  }

  function deletePost(slug: string, title: string) {
    if (!window.confirm(`Delete "${title}"?`)) return;
    setPosts((prev) => prev.filter((p) => p.slug !== slug));
    setSelectedSlugs((prev) => {
      const next = new Set(prev);
      next.delete(slug);
      return next;
    });
    setDirtyCount((c) => c + 1);
    setStatus({
      type: "info",
      message: `Deleted "${title}". Click "Publish to Live Site" to update the live website.`,
    });
  }

  function deleteSelected() {
    if (selectedSlugs.size === 0) return;
    if (
      !window.confirm(
        `Delete ${selectedSlugs.size} selected post(s)? This cannot be undone after publishing.`
      )
    ) {
      return;
    }
    const count = selectedSlugs.size;
    setPosts((prev) => prev.filter((p) => !selectedSlugs.has(p.slug)));
    setSelectedSlugs(new Set());
    setDirtyCount((c) => c + count);
    setStatus({
      type: "info",
      message: `Deleted ${count} post(s). Click "Publish to Live Site" to save.`,
    });
  }

  function toggleSelectAll(checked: boolean) {
    if (checked) {
      setSelectedSlugs(new Set(filteredPosts.map((p) => p.slug)));
    } else {
      setSelectedSlugs(new Set());
    }
  }

  function toggleSelectOne(slug: string) {
    setSelectedSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  if (authChecking) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center text-sm text-slate-500">
        Checking Firebase authentication...
      </div>
    );
  }

  // ---- FIREBASE AUTH LOCK SCREEN ----
  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-20">
        <div className="bg-white dark:bg-[#0C1E26] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#F0FDFA] dark:bg-slate-800 text-[#0F4C5C] flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-extrabold text-[#082F3A] dark:text-white">
              Admin Sign In
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Sign in with your Firebase admin account to manage ABC
              Opportunities posts.
            </p>
          </div>

          {loginError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
              {loginError}
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@abcopportunities.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F4C5C]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F4C5C]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0F4C5C] hover:bg-[#082F3A] text-white font-bold text-sm transition-colors disabled:opacity-50"
            >
              {busy ? "Signing in..." : "Sign In with Email"}
            </button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#E2E8F0] dark:border-slate-700" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-slate-400 font-semibold">
                or
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleLogin}
            className="w-full py-2.5 px-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white hover:bg-[#F0FDFA] dark:bg-slate-800 text-[#252A34] font-semibold text-sm transition-colors disabled:opacity-50"
          >
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-[#0C1E26] p-5 sm:p-6 rounded-2xl border border-[#E2E8F0] dark:border-slate-700">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F0FDFA] dark:bg-slate-800 text-[#0F4C5C] mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Signed in as {user.email || "Admin"}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#082F3A] dark:text-white">
            Posts Admin Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Create, edit, and delete opportunity listings, then publish directly
            to GitHub &amp; Firebase Hosting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-[#252A34] hover:bg-[#F0FDFA] dark:bg-slate-800"
          >
            <Github className="w-4 h-4 text-[#0F4C5C]" />
            {token ? "GitHub Connected" : "Connect GitHub"}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={triggerContentSync}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-[#0F4C5C] bg-[#F0FDFA] dark:bg-slate-800 hover:bg-[#CCFBF1] disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
            Sync Latest Posts
          </button>

          <button
            type="button"
            onClick={downloadPostsJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-[#252A34] hover:bg-[#F0FDFA] dark:bg-slate-800"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={publishToGitHub}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white transition-colors disabled:opacity-50 ${
              dirtyCount > 0
                ? "bg-[#D97706] hover:bg-[#B45309]"
                : "bg-[#0F4C5C] hover:bg-[#082F3A]"
            }`}
          >
            <UploadCloud className="w-4 h-4" />
            Publish to Live Site
            {dirtyCount > 0 ? ` (${dirtyCount})` : ""}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Status Banner */}
      {status && (
        <div
          className={`p-4 rounded-xl border flex items-start justify-between gap-3 text-sm ${
            status.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : status.type === "error"
              ? "bg-red-50 border-red-200 text-red-900"
              : "bg-[#F0FDFA] dark:bg-slate-800 border-[#0F4C5C]/25 text-[#082F3A] dark:text-white"
          }`}
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{status.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatus(null)}
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quick Add Email to CV List */}
      <form
        onSubmit={addEmailToCvList}
        className="bg-white dark:bg-[#0C1E26] p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <span className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C] dark:text-teal-300 shrink-0 px-1">
          + Add CV Email:
        </span>
        <input
          type="email"
          required
          value={cvEmailInput}
          onChange={(e) => setCvEmailInput(e.target.value)}
          placeholder="hr@company.com"
          className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
        />
        <input
          type="text"
          value={cvCompanyInput}
          onChange={(e) => setCvCompanyInput(e.target.value)}
          placeholder="Company name (optional)"
          className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 rounded-xl bg-[#0F4C5C] hover:bg-[#082F3A] text-white text-sm font-bold shrink-0 disabled:opacity-50"
        >
          Add to List
        </button>
      </form>

      {/* GitHub Publishing Settings Panel */}
      {showSettings && (
        <div className="bg-white dark:bg-[#0C1E26] p-5 sm:p-6 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[#082F3A] dark:text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#D97706]" />
                GitHub Publishing Setup
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                Connect your{" "}
                <a
                  href="https://github.com/settings/tokens?type=beta"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0F4C5C] font-semibold underline"
                >
                  GitHub Fine-Grained Token
                </a>{" "}
                (with <strong>Contents: Read &amp; Write</strong> and{" "}
                <strong>Actions: Read &amp; Write</strong>) to publish edits
                directly to live Firebase Hosting.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="text-slate-400 hover:text-slate-600 dark:text-slate-400"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                GitHub Username
              </label>
              <input
                type="text"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Repository Name
              </label>
              <input
                type="text"
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Branch
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Personal Access Token (PAT)
              </label>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="github_pat_..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberToken}
                onChange={(e) => setRememberToken(e.target.checked)}
                className="rounded border-slate-300"
              />
              Remember token in this browser (only on your personal device)
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={() => loadFromGitHub()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F4C5C] hover:bg-[#082F3A] text-white text-sm font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
              Connect &amp; Load Live Posts
            </button>
          </div>
        </div>
      )}

      {/* Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-[#0C1E26] p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700">
          <p className="text-xs font-semibold text-slate-500">Total Posts</p>
          <p className="text-2xl font-extrabold text-[#082F3A] dark:text-white mt-1">
            {counts.total}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0C1E26] p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700">
          <p className="text-xs font-semibold text-slate-500">Remote / Global</p>
          <p className="text-2xl font-extrabold text-[#0F4C5C] mt-1">
            {counts.remote}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0C1E26] p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700">
          <p className="text-xs font-semibold text-slate-500">Zimbabwe</p>
          <p className="text-2xl font-extrabold text-[#0F4C5C] mt-1">
            {counts.zimbabwe}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0C1E26] p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700">
          <p className="text-xs font-semibold text-slate-500">Fellowships</p>
          <p className="text-2xl font-extrabold text-[#0F4C5C] mt-1">
            {counts.fellowships}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0C1E26] p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700 col-span-2 sm:col-span-1">
          <p className="text-xs font-semibold text-slate-500">CareerHack</p>
          <p className="text-2xl font-extrabold text-[#D97706] mt-1">
            {counts.careerhack}
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white dark:bg-[#0C1E26] p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-1 flex-col sm:flex-row flex-wrap gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search posts by title, slug, or tag..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F4C5C]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 font-medium text-[#252A34]"
          >
            <option value="all">All Categories ({posts.length})</option>
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setDateFilter((d) => (d === todayIsoDate ? "" : todayIsoDate))
              }
              className={`px-3 py-2 text-xs font-bold rounded-xl border transition-colors ${
                dateFilter === todayIsoDate
                  ? "bg-[#D97706] text-white border-[#D97706]"
                  : "border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              Today
            </button>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by date"
              className="px-2.5 py-1.5 text-xs sm:text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                aria-label="Clear date filter"
                className="p-1.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={shareBatchPosts.length === 0}
            onClick={() => setShowShareModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-sm font-bold disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            Share {selectedSlugs.size > 0 ? "Selected" : dateFilter ? "Day" : "Batch"} ({shareBatchPosts.length})
          </button>
          {selectedSlugs.size > 0 && (
            <button
              type="button"
              onClick={deleteSelected}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
            >
              <Trash2 className="w-4 h-4" />
              Delete Selected ({selectedSlugs.size})
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C5C] hover:bg-[#082F3A] text-white text-sm font-bold"
          >
            <Plus className="w-4 h-4" />
            New Post
          </button>
        </div>
      </div>

      {/* Posts Table */}
      <div className="bg-white dark:bg-[#0C1E26] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-slate-700 bg-[#F0FDFA] dark:bg-slate-800 text-xs font-bold uppercase tracking-wider text-[#082F3A] dark:text-white">
                <th className="py-3.5 px-4 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all visible posts"
                    checked={
                      filteredPosts.length > 0 &&
                      selectedSlugs.size === filteredPosts.length
                    }
                    onChange={(e) => toggleSelectAll(e.target.checked)}
                  />
                </th>
                <th className="py-3.5 px-4">Post</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {filteredPosts.map((post) => (
                <tr key={post.slug} className="hover:bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100">
                  <td className="py-3.5 px-4 align-top">
                    <input
                      type="checkbox"
                      aria-label={`Select ${post.title}`}
                      checked={selectedSlugs.has(post.slug)}
                      onChange={() => toggleSelectOne(post.slug)}
                    />
                  </td>
                  <td className="py-3.5 px-4 max-w-md">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-[#252A34] dark:text-slate-100 line-clamp-2">
                        {post.title}
                      </p>
                      {post.rewritten && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300">
                          Modified
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      /blog/{post.slug}
                    </p>
                    {post.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {post.tags.slice(0, 4).map((t) => (
                          <span
                            key={t}
                            className="px-1.5 py-0.5 rounded bg-[#F0FDFA] dark:bg-slate-800 text-[11px] font-medium text-[#0F4C5C]"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 align-top whitespace-nowrap">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F0FDFA] dark:bg-slate-800 text-[#0F4C5C]">
                      {post.categoryName}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 align-top whitespace-nowrap text-slate-600 dark:text-slate-400 text-xs">
                    {formatPostDate(post.date)}
                  </td>
                  <td className="py-3.5 px-4 align-top whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/blog/${post.slug}`}
                        target="_blank"
                        title="View post"
                        className="p-2 rounded-lg text-slate-500 hover:text-[#0F4C5C] hover:bg-[#F0FDFA] dark:bg-slate-800"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditModal(post)}
                        title="Edit post"
                        className="p-2 rounded-lg text-[#0F4C5C] hover:bg-[#F0FDFA] dark:bg-slate-800"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePost(post.slug, post.title)}
                        title="Delete post"
                        className="p-2 rounded-lg text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredPosts.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-sm text-slate-500"
                  >
                    No posts match your search/filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {editor && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0C1E26] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 dark:border-slate-800 shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-slate-700 flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#082F3A] dark:text-white">
                {editor.mode === "create"
                  ? "Create New Opportunity Post"
                  : "Edit Opportunity Post"}
              </h2>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-[#F0FDFA] dark:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={saveEditorPost}
              className="p-6 overflow-y-auto space-y-4 flex-1"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={editor.title}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      setEditor((prev) =>
                        prev
                          ? {
                              ...prev,
                              title: nextTitle,
                              slug:
                                prev.mode === "create"
                                  ? slugify(nextTitle)
                                  : prev.slug,
                            }
                          : null
                      );
                    }}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    URL Slug *
                  </label>
                  <input
                    type="text"
                    required
                    value={editor.slug}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, slug: e.target.value } : null
                      )
                    }
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={editor.categorySlug}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, categorySlug: e.target.value } : null
                      )
                    }
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tags (comma separated)
                  </label>
                  <input
                    type="text"
                    value={editor.tagsText}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, tagsText: e.target.value } : null
                      )
                    }
                    placeholder="global, africa, harare"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Publish Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={editor.date}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, date: e.target.value } : null
                      )
                    }
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Featured Image URL
                  </label>
                  <input
                    type="url"
                    value={editor.featuredImage}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, featuredImage: e.target.value } : null
                      )
                    }
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Short Excerpt (leave blank to auto-generate)
                  </label>
                  <textarea
                    rows={2}
                    value={editor.excerpt}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, excerpt: e.target.value } : null
                      )
                    }
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="md:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Article Content (HTML)
                    </label>
                    <button
                      type="button"
                      onClick={() => setPreviewMode((p) => !p)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C5C] hover:text-[#D97706]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {previewMode ? "Edit HTML" : "Preview Rendered"}
                    </button>
                  </div>

                  {previewMode ? (
                    <div
                      className="prose-opportunity p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100 min-h-[240px]"
                      dangerouslySetInnerHTML={{ __html: editor.content }}
                    />
                  ) : (
                    <textarea
                      rows={10}
                      value={editor.content}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, content: e.target.value } : null
                        )
                      }
                      className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 dark:text-slate-100"
                    />
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E2E8F0] dark:border-slate-700 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditor(null)}
                  className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-[#F0FDFA] dark:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0F4C5C] hover:bg-[#082F3A] text-white text-sm font-bold"
                >
                  <Save className="w-4 h-4" />
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Social Media Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0C1E26] rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-[#E2E8F0] dark:border-slate-700 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#082F3A] dark:text-white flex items-center gap-2">
                  <Share2 className="w-5 h-5 text-[#D97706]" />
                  Share {shareBatchPosts.length} Opportunity Post(s)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Copy all links at once for WhatsApp/Facebook/LinkedIn, or
                  auto-post all via GitHub.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Batch Top Actions */}
            <div className="px-5 sm:px-6 py-3.5 bg-[#F0FDFA] dark:bg-slate-900/70 border-b border-[#E2E8F0] dark:border-slate-700 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const digest = shareBatchPosts
                    .map(
                      (p, i) =>
                        `${i + 1}. ${p.title}\n${SITE_CONFIG.url}/blog/${p.slug}`
                    )
                    .join("\n\n");
                  copyText("digest", digest);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C5C] hover:bg-[#082F3A] text-white text-xs sm:text-sm font-bold"
              >
                {copiedKey === "digest" ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copiedKey === "digest"
                  ? "Copied All Posts!"
                  : `Copy All ${shareBatchPosts.length} Posts + Links`}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => triggerBatchSocialWorkflow(shareBatchPosts)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs sm:text-sm font-bold disabled:opacity-50"
              >
                <UploadCloud className="w-4 h-4" />
                Auto-Post All via GitHub
              </button>
            </div>

            {/* Per-post Quick Share List */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-3 flex-1">
              {shareBatchPosts.map((post) => {
                const postUrl = `${SITE_CONFIG.url}/blog/${post.slug}`;
                const caption = `${post.title}\n\n${postUrl}`;
                const copyId = `post-${post.slug}`;

                return (
                  <div
                    key={post.slug}
                    className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center gap-3.5"
                  >
                    {post.featuredImage && (
                      <img
                        src={post.featuredImage}
                        alt={post.title}
                        className="w-full sm:w-20 h-32 sm:h-16 object-cover rounded-lg shrink-0"
                      />
                    )}

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-[#082F3A] dark:text-white line-clamp-2">
                        {post.title}
                      </p>
                      <p className="text-xs text-[#0F4C5C] dark:text-teal-300 truncate mt-0.5">
                        {postUrl}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyText(copyId, caption)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100"
                      >
                        {copiedKey === copyId ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedKey === copyId ? "Copied" : "Copy"}
                      </button>

                      {post.featuredImage && (
                        <a
                          href={post.featuredImage}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          Image
                        </a>
                      )}

                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(caption)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        WhatsApp
                      </a>
                      <a
                        href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                          postUrl
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                      >
                        FB
                      </a>
                      <a
                        href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                          postUrl
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold"
                      >
                        LinkedIn
                      </a>
                      <a
                        href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                          post.title
                        )}&url=${encodeURIComponent(postUrl)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold"
                      >
                        X
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
