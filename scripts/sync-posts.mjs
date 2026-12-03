// scripts/sync-posts.mjs
// ABC Opportunities – Post Sync Script
// Fetches new posts from the configured feed API, mirrors featured images locally
// under public/uploads/posts/, removes external source branding, and merges into posts.json.

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "fs";
import { dirname, extname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const POSTS_FILE = join(__dirname, "../src/data/posts.json");
const NEW_POSTS_FILE = join(__dirname, ".new-posts.json");
const UPLOADS_DIR = join(__dirname, "../public/uploads/posts");
const SITE_URL = process.env.SITE_URL || "https://abcopportunities.com";
const API_BASE =
  process.env.SOURCE_FEED_API ||
  process.env.APPLYNOW_API ||
  "https://applynow.co.zw/wp-json/wp/v2";
const MAX_POSTS = 1000;
const MAX_BACKFILL_REWRITES = 8;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

const CAT_MAP = {
  7: { slug: "remote", name: "Remote" },
  3: { slug: "zimbabwe", name: "Zimbabwe" },
  9: { slug: "fellowships", name: "Fellowships" },
  10: { slug: "careerhack", name: "CareerHack" },
  100: { slug: "consultancies", name: "Consultancies" },
  102: { slug: "internships", name: "Internships" },
  101: { slug: "online-courses", name: "Online Courses" },
};

function decodeHtml(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#8211;/g, "–")
    .replace(/&#8212;/g, "—")
    .replace(/&#8216;/g, "'")
    .replace(/&#8217;/g, "'")
    .replace(/&#8220;/g, "\u201C")
    .replace(/&#8221;/g, "\u201D")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function scrubBranding(str) {
  if (!str) return "";
  return str
    .replace(/https?:\/\/(?:www\.)?applynow\.co\.zw[^\s"'<>]*/gi, SITE_URL)
    .replace(/applynow\.co\.zw/gi, "abcopportunities.com")
    .replace(/\bApply\s*NOW\b/gi, "ABC Opportunities");
}

function safeExtFromUrl(url, contentType) {
  if (contentType) {
    if (contentType.includes("png")) return ".png";
    if (contentType.includes("webp")) return ".webp";
    if (contentType.includes("gif")) return ".gif";
    if (contentType.includes("jpeg") || contentType.includes("jpg")) return ".jpg";
  }
  try {
    const ext = extname(new URL(url).pathname).toLowerCase();
    if ([".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext)) return ext;
  } catch {
    // ignore invalid URL
  }
  return ".jpg";
}

async function mirrorImageLocally(imageUrl, slug) {
  if (!imageUrl) return null;
  if (imageUrl.startsWith("/uploads/posts/")) return imageUrl;

  if (!existsSync(UPLOADS_DIR)) {
    mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  // Reuse if already downloaded under any supported extension
  for (const ext of [".jpg", ".jpeg", ".png", ".webp", ".gif"]) {
    const candidate = `${slug}${ext}`;
    if (existsSync(join(UPLOADS_DIR, candidate))) {
      return `/uploads/posts/${candidate}`;
    }
  }

  try {
    const res = await fetch(imageUrl, {
      headers: { "User-Agent": "ABCOpportunities/1.0 (+https://abcopportunities.com)" },
    });
    if (!res.ok) return null;

    const ext = safeExtFromUrl(imageUrl, res.headers.get("content-type"));
    const filename = `${slug}${ext}`;
    const buffer = Buffer.from(await res.arrayBuffer());
    writeFileSync(join(UPLOADS_DIR, filename), buffer);
    return `/uploads/posts/${filename}`;
  } catch {
    return null;
  }
}

function extractExternalLinks(html) {
  const matches = [...(html || "").matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi)];
  return matches
    .map((m) => ({
      href: m[1],
      text: m[2].replace(/<[^>]+>/g, "").trim() || "Apply Here",
    }))
    .filter((l) => /^https?:\/\//i.test(l.href) && !/applynow\.co\.zw/i.test(l.href));
}

async function rewriteWithGemini(post) {
  if (!GEMINI_API_KEY) return null;

  const links = extractExternalLinks(post.content);
  const prompt = `You are a senior career editor for ABC Opportunities (abcopportunities.com).
Rewrite the following opportunity listing into fresh, 100% original, natural English prose so it reads distinctly from the source while keeping EVERY factual detail accurate.

Rules:
1. Keep 100% of facts intact: organization name, job title, location, salary/stipend, deadlines, requirements, email addresses, and ALL external application links (<a href="..." target="_blank" rel="noopener">...</a>).
2. Rewrite the headline ("title") cleanly without changing the organization, role, or salary.
3. Write a concise 1-sentence "excerpt" (max 160 characters).
4. Rewrite "content" as clean semantic HTML using <h2>, <h3>, <p>, <ul>, <li>, <strong>, and <a> tags (no <h1>, no markdown, no <html>/<body> wrappers). Reorder or group paragraphs naturally and add a short helpful <h2>Application Tips for Candidates</h2> section with 3 tailored tips for this role.
5. Never mention "applynow" anywhere.

Return strict JSON with keys: "title", "excerpt", "content".

Input Title: ${post.title}
Category: ${post.categoryName}
Input HTML:
${post.content}`;

  const modelsToTry = [GEMINI_MODEL, "gemini-3.5-flash-lite"];
  for (const model of modelsToTry) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          GEMINI_API_KEY
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.7,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      if (!res.ok) {
        const errTxt = await res.text().catch(() => "");
        console.warn(`  Gemini (${model}) HTTP ${res.status}: ${errTxt.slice(0, 140)}`);
        continue;
      }

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      const parsed = JSON.parse(rawText);
      if (!parsed.title || !parsed.content) continue;

      let rewrittenContent = scrubBranding(parsed.content);
      // Ensure every original application link is preserved
      const missingLinks = links.filter((l) => !rewrittenContent.includes(l.href));
      if (missingLinks.length > 0) {
        const linksHtml = missingLinks
          .map(
            (l) =>
              `<li><a href="${l.href}" target="_blank" rel="noopener"><strong>${l.text}</strong></a></li>`
          )
          .join("");
        rewrittenContent += `\n<h3>Official Application Links</h3><ul>${linksHtml}</ul>`;
      }

      const cleanExcerpt = scrubBranding(parsed.excerpt || post.excerpt).slice(0, 177);
      return {
        ...post,
        title: scrubBranding(parsed.title),
        excerpt: cleanExcerpt,
        content: rewrittenContent,
        rewritten: true,
      };
    } catch (err) {
      console.warn(`  Gemini rewrite failed (${model}): ${err.message}`);
    }
  }
  return null;
}

async function mapPost(p) {
  const catId = p.categories?.find((id) => CAT_MAP[id]) ?? 7;
  const cat = CAT_MAP[catId] ?? CAT_MAP[7];

  const allCats = (p.categories ?? [])
    .filter((id) => CAT_MAP[id])
    .map((id) => CAT_MAP[id].slug);

  const tags = (p._embedded?.["wp:term"] ?? [])
    .flat()
    .filter((t) => t.taxonomy === "post_tag" && t.slug)
    .map((t) => t.slug);

  const remoteImg =
    p._embedded?.["wp:featuredmedia"]?.[0]?.source_url ?? null;
  const localImg = await mirrorImageLocally(remoteImg, p.slug);

  const title = scrubBranding(decodeHtml(p.title?.rendered ?? ""));

  const rawExcerpt = (p.excerpt?.rendered ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  let excerpt = scrubBranding(decodeHtml(rawExcerpt));
  if (excerpt.length > 180) excerpt = excerpt.slice(0, 177).trimEnd() + "...";

  return {
    id: p.id,
    slug: p.slug,
    title,
    excerpt,
    content: scrubBranding(p.content?.rendered ?? ""),
    date: p.date,
    categorySlug: cat.slug,
    categoryName: cat.name,
    categories: allCats,
    tags,
    featuredImage: localImg,
    sourceUrl: `${SITE_URL}/blog/${p.slug}`,
  };
}

async function fetchPage(page) {
  const url = `${API_BASE}/posts?per_page=24&page=${page}&_embed&orderby=date&order=desc`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "ABCOpportunities/1.0 (+https://abcopportunities.com)",
    },
  });
  if (!res.ok) {
    if (res.status === 400) return [];
    throw new Error(`API error ${res.status} on page ${page}`);
  }
  return res.json();
}

function cleanupOrphanedImages(posts) {
  if (!existsSync(UPLOADS_DIR)) return;
  const active = new Set(
    posts
      .map((p) => p.featuredImage)
      .filter((img) => typeof img === "string" && img.startsWith("/uploads/posts/"))
      .map((img) => img.replace("/uploads/posts/", ""))
  );
  for (const file of readdirSync(UPLOADS_DIR)) {
    if (!active.has(file)) {
      try {
        unlinkSync(join(UPLOADS_DIR, file));
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

async function main() {
  let existing = [];
  if (existsSync(POSTS_FILE)) {
    const raw = readFileSync(POSTS_FILE, "utf8").replace(/^\uFEFF/, "");
    existing = JSON.parse(raw);
  }
  const existingSlugs = new Set(existing.map((p) => p.slug));
  console.log(`Loaded ${existing.length} existing posts.`);

  // Clean & mirror any legacy posts still pointing to external source images/URLs
  let migratedExisting = false;
  for (const post of existing) {
    if (
      (post.featuredImage && /applynow\.co\.zw/i.test(post.featuredImage)) ||
      (post.sourceUrl && /applynow\.co\.zw/i.test(post.sourceUrl)) ||
      /applynow/i.test(post.content || "") ||
      /applynow/i.test(post.excerpt || "") ||
      /applynow/i.test(post.title || "")
    ) {
      if (post.featuredImage && /applynow\.co\.zw/i.test(post.featuredImage)) {
        post.featuredImage = await mirrorImageLocally(
          post.featuredImage,
          post.slug
        );
      }
      post.sourceUrl = `${SITE_URL}/blog/${post.slug}`;
      post.title = scrubBranding(post.title);
      post.excerpt = scrubBranding(post.excerpt);
      post.content = scrubBranding(post.content);
      migratedExisting = true;
    }
  }

  // Fetch new posts (check last 2 pages = 48 posts)
  const newPosts = [];
  for (let page = 1; page <= 2; page++) {
    console.log(`Fetching page ${page}...`);
    let items;
    try {
      items = await fetchPage(page);
    } catch (err) {
      console.warn(`  Skipping page ${page}: ${err.message}`);
      break;
    }
    if (!items.length) break;

    for (const p of items) {
      if (!existingSlugs.has(p.slug)) {
        let mapped = await mapPost(p);
        if (GEMINI_API_KEY) {
          const rewritten = await rewriteWithGemini(mapped);
          if (rewritten) {
            mapped = rewritten;
            console.log(`  NEW + REWRITTEN [${mapped.categoryName}]: ${mapped.title}`);
          } else {
            console.log(`  NEW [${mapped.categoryName}]: ${mapped.title}`);
          }
          await new Promise((r) => setTimeout(r, 1200));
        } else {
          console.log(`  NEW [${mapped.categoryName}]: ${mapped.title}`);
        }
        newPosts.push(mapped);
      }
    }
  }

  // Backfill original AI wording for existing posts not yet rewritten
  let backfilled = 0;
  if (GEMINI_API_KEY) {
    for (let i = 0; i < existing.length && backfilled < MAX_BACKFILL_REWRITES; i++) {
      if (!existing[i].rewritten) {
        const rewritten = await rewriteWithGemini(existing[i]);
        if (rewritten) {
          existing[i] = rewritten;
          backfilled++;
          console.log(`  REWRITTEN existing: ${rewritten.title}`);
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }

  if (newPosts.length === 0 && !migratedExisting && backfilled === 0) {
    writeFileSync(NEW_POSTS_FILE, "[]", "utf8");
    console.log("No new posts. Nothing to update.");
    return;
  }

  if (newPosts.length > 0) {
    console.log(`\n${newPosts.length} new post(s) found.`);
    writeFileSync(NEW_POSTS_FILE, JSON.stringify(newPosts, null, 2), "utf8");
  } else {
    writeFileSync(NEW_POSTS_FILE, "[]", "utf8");
    console.log("Migrated existing posts to local assets.");
  }

  const merged = [...newPosts, ...existing]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, MAX_POSTS);

  cleanupOrphanedImages(merged);
  writeFileSync(POSTS_FILE, JSON.stringify(merged, null, 2), "utf8");
  console.log(`Saved ${merged.length} posts to ABC Opportunities posts.json ✅`);
}

main().catch((err) => {
  console.error("Sync failed:", err);
  process.exit(1);
});
