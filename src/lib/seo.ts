import { OpportunityPost } from "@/lib/posts";
import { SITE_CONFIG } from "@/lib/site";

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "your",
  "are",
  "hiring",
  "is",
  "in",
  "at",
  "of",
  "to",
  "a",
  "an",
  "on",
  "per",
  "earn",
  "up",
  "open",
  "applications",
]);

export function buildPostKeywords(post: OpportunityPost): string[] {
  const titleWords = post.title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP_WORDS.has(w))
    .slice(0, 6);

  return Array.from(
    new Set([
      post.categoryName,
      ...post.tags,
      ...titleWords,
      "opportunities",
      "jobs",
      SITE_CONFIG.name,
    ])
  );
}

export function buildPostDescription(post: OpportunityPost): string {
  if (post.excerpt && post.excerpt.trim().length > 20) {
    return post.excerpt.trim().slice(0, 160);
  }
  const plain = post.content
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.slice(0, 157).trimEnd() + "...";
}

export function buildWebsiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_CONFIG.url}/#organization`,
        name: SITE_CONFIG.name,
        url: SITE_CONFIG.url,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_CONFIG.url}/icon-512.png`,
        },
        email: SITE_CONFIG.email,
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_CONFIG.url}/#website`,
        url: SITE_CONFIG.url,
        name: SITE_CONFIG.name,
        description: SITE_CONFIG.description,
        publisher: { "@id": `${SITE_CONFIG.url}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: `${SITE_CONFIG.url}/blog?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

export function resolveImageUrl(img?: string | null): string {
  if (!img) return `${SITE_CONFIG.url}/icon-512.png`;
  return img.startsWith("/") ? `${SITE_CONFIG.url}${img}` : img;
}

export function buildArticleJsonLd(post: OpportunityPost) {
  const url = `${SITE_CONFIG.url}/blog/${post.slug}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: post.title,
        description: buildPostDescription(post),
        datePublished: post.date,
        dateModified: post.date,
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": url,
        },
        image: [resolveImageUrl(post.featuredImage)],
        articleSection: post.categoryName,
        keywords: buildPostKeywords(post).join(", "),
        author: {
          "@type": "Organization",
          name: SITE_CONFIG.name,
          url: SITE_CONFIG.url,
        },
        publisher: {
          "@type": "Organization",
          name: SITE_CONFIG.name,
          logo: {
            "@type": "ImageObject",
            url: `${SITE_CONFIG.url}/icon-512.png`,
          },
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: SITE_CONFIG.url,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: post.categoryName,
            item: `${SITE_CONFIG.url}/category/${post.categorySlug}`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: post.title,
            item: url,
          },
        ],
      },
    ],
  };
}

export function buildCollectionJsonLd(
  title: string,
  description: string,
  path: string
) {
  const url = `${SITE_CONFIG.url}${path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: title,
        description,
        url,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: SITE_CONFIG.url,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: title,
            item: url,
          },
        ],
      },
    ],
  };
}
