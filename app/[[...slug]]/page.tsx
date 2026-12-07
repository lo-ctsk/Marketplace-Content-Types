// One route for every URL: "/" , "/about", "/articles/some-article", ...
// The URL is looked up as a cs_page first, then as a cs_article (see lib/contentstack.ts loadRoute).
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPreview, loadRoute } from "@/lib/contentstack";
import RouteView from "@/components/RouteView";
import Preview from "@/components/Preview";

// Always render on request so published changes show up without a rebuild.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug?: string[] }> };

const pathOf = async (params: Props["params"]) => {
  const { slug } = await params;
  return slug?.length ? `/${slug.join("/")}` : "/";
};

// Deduplicate the fetch between generateMetadata and the page itself.
const getRoute = cache(loadRoute);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await getRoute(await pathOf(params));
  if (!data) return {};
  const seo = data.entry.seo;
  const fallback = data.settings?.default_seo;
  const description = seo?.meta_description || (data.kind === "article" ? data.entry.summary : undefined) || fallback?.meta_description;
  const image = seo?.advanced?.og_image ?? fallback?.advanced?.og_image;
  return {
    title: seo?.meta_title || data.entry.title,
    description,
    alternates: seo?.canonical_url ? { canonical: seo.canonical_url } : undefined,
    robots: seo?.noindex ? { index: false, follow: true } : undefined,
    openGraph: image ? { images: [{ url: image.asset.url, alt: image.alt_text }] } : undefined,
  };
}

export default async function CatchAllPage({ params }: Props) {
  const path = await pathOf(params);
  // Fetch on the server in both branches so the first HTML already has the content.
  const data = await getRoute(path);

  if (isPreview) {
    // No 404 in preview: the entry may exist only as a draft, which the client loads via Live Preview.
    return <Preview path={path} initial={data} />;
  }
  if (!data) notFound();
  return <RouteView data={data} />;
}
