import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, Tag } from "lucide-react";
import AdUnit from "@/components/AdUnit";
import OpportunityCard from "@/components/OpportunityCard";
import {
  formatPostDate,
  getAllPosts,
  getPostBySlug,
  getRelatedPosts,
} from "@/lib/posts";
import {
  buildArticleJsonLd,
  buildPostDescription,
  buildPostKeywords,
  resolveImageUrl,
} from "@/lib/seo";
import { SITE_CONFIG } from "@/lib/site";

export function generateStaticParams() {
  return getAllPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return { title: "Opportunity Not Found" };

  const description = buildPostDescription(post);
  const keywords = buildPostKeywords(post);
  const canonicalUrl = `${SITE_CONFIG.url}/blog/${post.slug}`;
  const ogImage = resolveImageUrl(post.featuredImage);

  return {
    title: post.title,
    description,
    keywords,
    alternates: {
      canonical: `/blog/${post.slug}`,
    },
    openGraph: {
      title: post.title,
      description,
      url: canonicalUrl,
      type: "article",
      publishedTime: post.date,
      section: post.categoryName,
      tags: post.tags,
      images: [{ url: ogImage, alt: post.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description,
      images: [ogImage],
    },
  };
}

export default async function OpportunityDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  const related = getRelatedPosts(post, 3);
  const jsonLd = buildArticleJsonLd(post);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="max-w-4xl mx-auto">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6"
        >
          <Link
            href="/"
            className="hover:text-[#0F4C5C] dark:hover:text-teal-300 font-medium"
          >
            Home
          </Link>
          <span>/</span>
          <Link
            href={`/category/${post.categorySlug}`}
            className="hover:text-[#0F4C5C] dark:hover:text-teal-300 font-medium"
          >
            {post.categoryName}
          </Link>
          <span>/</span>
          <span className="text-[#0F172A] dark:text-slate-200 font-medium truncate max-w-[240px] sm:max-w-md">
            {post.title}
          </span>
        </nav>

        <article className="bg-white dark:bg-[#0C1E26] rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-5 sm:p-8 lg:p-10 shadow-xs">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <Link
              href={`/category/${post.categorySlug}`}
              className="px-3 py-1 rounded-full text-xs font-bold bg-teal-50 dark:bg-teal-950/70 text-[#0F4C5C] dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900"
            >
              {post.categoryName}
            </Link>
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              <Calendar className="w-4 h-4 text-[#0D9488] dark:text-teal-400" />
              {formatPostDate(post.date)}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#082F3A] dark:text-white leading-tight mb-6">
            {post.title}
          </h1>

          {post.featuredImage && (
            <div className="mb-8 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
              <img
                src={post.featuredImage}
                alt={post.title}
                className="w-full max-h-[440px] object-cover"
              />
            </div>
          )}

          <AdUnit ezoicId={103} />

          <div
            className="prose-opportunity"
            dangerouslySetInnerHTML={{ __html: post.content }}
          />

          <AdUnit ezoicId={104} />

          {post.tags.length > 0 && (
            <div className="mt-8 pt-6 border-t border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center gap-2">
              <Tag className="w-4 h-4 text-[#0F4C5C] dark:text-teal-300" />
              {post.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/category/${post.categorySlug}?tag=${encodeURIComponent(
                    tag
                  )}`}
                  className="px-2.5 py-1 rounded-md text-xs font-medium bg-teal-50 dark:bg-slate-800 text-[#0F4C5C] dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-slate-700"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          <div className="mt-8 pt-6 border-t border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <Link
              href={`/category/${post.categorySlug}`}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F4C5C] dark:text-teal-300 hover:text-[#D97706] dark:hover:text-amber-400"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to {post.categoryName}
            </Link>
            <Link
              href="/disclaimer"
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-[#0F4C5C] dark:hover:text-teal-300 underline"
            >
              Application Safety &amp; Disclaimer
            </Link>
          </div>
        </article>
      </div>

      {/* Related Opportunities */}
      {related.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-extrabold text-[#082F3A] dark:text-white mb-6">
            Related Opportunities
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((item) => (
              <OpportunityCard key={item.slug} post={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
