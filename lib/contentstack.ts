// Importing Contentstack SDK and specific types for region and query operations
import contentstack, { QueryOperation } from "@contentstack/delivery-sdk";

// Importing Contentstack Live Preview utilities and stack SDK
import ContentstackLivePreview, { IStackSdk } from "@contentstack/live-preview-utils";

// Importing the catalog type definitions
import type { ArticleEntry, ContentFeed, FeedItem, PageEntry, RouteData, SiteSettingsEntry, Taxonomy } from "./types";

// helper functions to retrieve Contentstack endpoints for a given region
import { getContentstackEndpoint, type ContentstackEndpoints } from "@contentstack/utils";

export const isPreview = process.env.NEXT_PUBLIC_CONTENTSTACK_PREVIEW === "true";

// object with all endpoints for region.
const endpoints = getContentstackEndpoint(process.env.NEXT_PUBLIC_CONTENTSTACK_REGION || 'NA', '', true) as ContentstackEndpoints

export const stack = contentstack.stack({
  // Setting the API key from environment variables
  apiKey: process.env.NEXT_PUBLIC_CONTENTSTACK_API_KEY as string,

  // Setting the delivery token from environment variables
  deliveryToken: process.env.NEXT_PUBLIC_CONTENTSTACK_DELIVERY_TOKEN as string,

  // Setting the environment based on environment variables
  environment: process.env.NEXT_PUBLIC_CONTENTSTACK_ENVIRONMENT as string,

  // Setting the region
  // for custom or dedicated Contentstack environments, override each endpoint individually using environment variables.
  // You can omit this if you have set a region above. Use @contentstack/utils getContentstackEndpoint to get the right urls for your region.
  region: process.env.NEXT_PUBLIC_CONTENTSTACK_REGION as any,

  // Setting the host for content delivery based on the region or environment variables
  // for custom or dedicated Contentstack environments, override each endpoint individually using environment variables.
  host: process.env.NEXT_PUBLIC_CONTENTSTACK_CONTENT_DELIVERY || endpoints.contentDelivery as string,

  live_preview: {
    // Enabling live preview if specified in environment variables
    enable: process.env.NEXT_PUBLIC_CONTENTSTACK_PREVIEW === 'true',

    // Setting the preview token from environment variables
    preview_token: process.env.NEXT_PUBLIC_CONTENTSTACK_PREVIEW_TOKEN,

    // Setting the host for live preview based on the region
    // for custom or dedicated Contentstack environments, override each endpoint individually using environment variables.
    host: process.env.NEXT_PUBLIC_CONTENTSTACK_PREVIEW_HOST || endpoints.preview as string
  }
});

// Initialize live preview functionality
export function initLivePreview() {
  ContentstackLivePreview.init({
    ssr: false, // Disabling server-side rendering for live preview
    enable: process.env.NEXT_PUBLIC_CONTENTSTACK_PREVIEW === 'true', // Enabling live preview if specified in environment variables
    mode: "builder", // Setting the mode to "builder" for visual builder
    stackSdk: stack.config as IStackSdk, // Passing the stack configuration
    stackDetails: {
      apiKey: process.env.NEXT_PUBLIC_CONTENTSTACK_API_KEY as string, // Setting the API key from environment variables
      environment: process.env.NEXT_PUBLIC_CONTENTSTACK_ENVIRONMENT as string, // Setting the environment from environment variables
    },
    clientUrlParams: {
      // Setting the client URL parameters for live preview
      // for custom or dedicated Contentstack environments, override each endpoint individually using environment variables.
      host: process.env.NEXT_PUBLIC_CONTENTSTACK_CONTENT_APPLICATION || endpoints.application as string
    },
    editButton: {
      enable: true, // Enabling the edit button for live preview
      exclude: ["outsideLivePreviewPortal"] // Excluding the edit button from the live preview portal
    },
  });
}
// ---------- catalog data loading ----------
// Reference fields to resolve for each content type. Paths go through modular block uids and
// global field uids. The front end needs these to render links, shared sections and feeds.
const PAGE_REFERENCES = [
  "sections.hero.buttons.link.internal",
  "sections.card_grid.cards.link.internal",
  "sections.cta.buttons.link.internal",
  "sections.content_feed.manual_items",
  "sections.shared_section_ref.section",
  "sections.shared_section_ref.section.content.hero.buttons.link.internal",
  "sections.shared_section_ref.section.content.cta.buttons.link.internal",
];
const ARTICLE_REFERENCES = ["authors", "related.manual_items"];
const SETTINGS_REFERENCES = [
  "header_navigation",
  "header_navigation.items.link.internal",
  "header_navigation.items.link_group.links.internal",
  "header_navigation.items.mega_panel.columns.links.internal",
  "header_navigation.items.mega_panel.featured.link.internal",
  "footer_navigation",
  "footer_navigation.items.link.internal",
  "footer_navigation.items.link_group.links.internal",
  "announcement_bar.link.internal",
];

async function findByUrl<T>(contentType: string, url: string, references: string[]) {
  const result = await stack
    .contentType(contentType)
    .entry()
    .includeReference(references)
    .query()
    .where("url", QueryOperation.EQUALS, url)
    .find<T>();
  return result.entries?.[0];
}

// Newest articles that share a topic with the current entry (for "latest" content feeds).
async function latestArticles(taxonomies: Taxonomy[] = [], limit = 3, excludeUid?: string) {
  const terms = taxonomies.filter((t) => t.taxonomy_uid === "cs_topics").map((t) => t.term_uid);
  if (!terms.length) return [];
  const result = await stack
    .contentType("cs_article")
    .entry()
    .query({ "taxonomies.cs_topics": { $in: terms } })
    .orderByDescending("publish_date")
    .limit(limit + 1)
    .find<FeedItem>();
  return (result.entries ?? [])
    .filter((e) => e.uid !== excludeUid)
    .slice(0, limit)
    .map((e) => ({ ...e, _content_type_uid: "cs_article" }));
}

async function fillFeed(feed: ContentFeed | undefined, taxonomies?: Taxonomy[], excludeUid?: string) {
  if (!feed) return;
  feed.items = feed.mode === "manual" ? feed.manual_items ?? [] : await latestArticles(taxonomies, feed.latest_count ?? 3, excludeUid);
}

function tag<T extends object>(entry: T, contentTypeUid: string) {
  // Adds the data-cslp attributes Visual Builder needs (entry.$, block.$, ...).
  if (isPreview) contentstack.Utils.addEditableTags(entry as never, contentTypeUid, true);
  return entry;
}

export async function getSiteSettings() {
  const result = await stack.contentType("cs_site_settings").entry().includeReference(SETTINGS_REFERENCES).query().find<SiteSettingsEntry>();
  const settings = result.entries?.[0];
  return settings ? tag(settings, "cs_site_settings") : undefined;
}

// Resolve a URL to a Page or an Article, plus the site settings every page shows.
export async function loadRoute(url: string): Promise<RouteData | undefined> {
  const [page, settings] = await Promise.all([findByUrl<PageEntry>("cs_page", url, PAGE_REFERENCES), getSiteSettings()]);
  if (page) {
    await Promise.all((page.sections ?? []).map((s) => fillFeed(s.content_feed, page.taxonomies)));
    return { kind: "page", entry: tag(page, "cs_page"), settings };
  }
  const article = await findByUrl<ArticleEntry>("cs_article", url, ARTICLE_REFERENCES);
  if (article) {
    await fillFeed(article.related, article.taxonomies, article.uid);
    return { kind: "article", entry: tag(article, "cs_article"), settings };
  }
  return undefined;
}
