import { getAllPosts } from "@/lib/posts";
import { SITE_CONFIG } from "@/lib/site";

export const dynamic = "force-static";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function GET() {
  const posts = getAllPosts().slice(0, 50);

  const itemsXml = posts
    .map((post) => {
      const link = `${SITE_CONFIG.url}/blog/${post.slug}`;
      const pubDate = new Date(post.date).toUTCString();
      const imgUrl = post.featuredImage
        ? post.featuredImage.startsWith("/")
          ? `${SITE_CONFIG.url}${post.featuredImage}`
          : post.featuredImage
        : "";
      const enclosure = imgUrl
        ? `<enclosure url="${escapeXml(imgUrl)}" type="image/jpeg" />`
        : "";
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${pubDate}</pubDate>
      <category>${escapeXml(post.categoryName)}</category>
      <description>${escapeXml(post.excerpt)}</description>
      ${enclosure}
    </item>`;
    })
    .join("\n");

  const rss = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE_CONFIG.name)}</title>
    <link>${SITE_CONFIG.url}</link>
    <description>${escapeXml(SITE_CONFIG.description)}</description>
    <language>en-us</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${SITE_CONFIG.url}/feed.xml" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>`;

  return new Response(rss, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
    },
  });
}
