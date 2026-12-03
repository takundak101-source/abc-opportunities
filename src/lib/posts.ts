import rawPosts from "@/data/posts.json";

export interface OpportunityPost {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  date: string;
  categorySlug: string;
  categoryName: string;
  categories: string[];
  tags: string[];
  featuredImage: string | null;
  sourceUrl: string;
  rewritten?: boolean;
}

const posts = rawPosts as OpportunityPost[];

export function getAllPosts(): OpportunityPost[] {
  return posts;
}

export function getPostBySlug(slug: string): OpportunityPost | undefined {
  return posts.find((post) => post.slug === slug);
}

export function getPostsByCategory(
  categorySlug: string,
  limit?: number
): OpportunityPost[] {
  const filtered = posts.filter(
    (post) =>
      post.categorySlug === categorySlug ||
      post.categories.includes(categorySlug)
  );
  return typeof limit === "number" ? filtered.slice(0, limit) : filtered;
}

export function getRelatedPosts(
  current: OpportunityPost,
  limit = 3
): OpportunityPost[] {
  return posts
    .filter(
      (post) =>
        post.slug !== current.slug &&
        (post.categorySlug === current.categorySlug ||
          post.categories.some((c) => current.categories.includes(c)))
    )
    .slice(0, limit);
}

export function formatPostDate(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
