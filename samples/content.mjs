// Sample entries that show off each model. Seeded by scripts/seed.mjs in this order, so an
// entry can only reference entries above it. ref("key") becomes { uid, _content_type_uid }.
//
// Images reuse assets the kickstart seed already put in the stack.
import { createHash } from "node:crypto";

const ASSETS = {
  hero: "blt253a3183fbd61b48", // contentstack-kickstarts.jpg
  logo: "blt01179871741172d5", // csLogo_640x360.jpg
  social: "blt4660d1304da20864", // Opengraph_B.png
  community: "bltac236e8dcc910842", // discord-logo.webp
};

// ---------- JSON RTE helpers (stable node uids so re-seeding is a no-op) ----------
function rte(scope) {
  let n = 0;
  const uid = () => createHash("md5").update(`${scope}:${n++}`).digest("hex");
  const inline = (parts) => parts.map((p) => (typeof p === "string" ? { text: p } : p));
  return {
    doc: (...children) => ({ type: "doc", uid: uid(), attrs: {}, children }),
    p: (...parts) => ({ type: "p", uid: uid(), attrs: {}, children: inline(parts) }),
    h2: (text) => ({ type: "h2", uid: uid(), attrs: {}, children: [{ text }] }),
    h3: (text) => ({ type: "h3", uid: uid(), attrs: {}, children: [{ text }] }),
    ul: (...items) => ({ type: "ul", uid: uid(), attrs: {}, children: items.map((t) => ({ type: "li", uid: uid(), attrs: {}, children: inline([t]) })) }),
    b: (text) => ({ text, bold: true }),
    a: (url, text) => ({ type: "a", uid: uid(), attrs: { url }, children: [{ text }] }),
  };
}

const media = (asset, alt_text, caption) => ({ asset, alt_text, ...(caption ? { caption } : {}) });
const internal = (ref, key, label, extra = {}) => ({ label, internal: [ref(key)], ...extra });
const external = (url, label, extra = {}) => ({ label, external_url: url, ...extra });
const header = (heading, extra = {}) => ({ heading, heading_level: "h2", ...extra });

export const entries = [
  // ---------- Author ----------
  {
    key: "author:alex",
    content_type: "cs_author",
    data: () => ({
      title: "Alex Rivera",
      role: "Senior Developer Advocate",
      bio: "Alex Rivera helps teams design content models that editors enjoy and developers can trust. Before joining the developer relations team, Alex built publishing platforms for news and retail sites.",
      headshot: media(ASSETS.community, "Alex Rivera's avatar: a friendly game controller icon on a purple background."),
      social_links: {
        links: [
          { platform: "linkedin", url: "https://www.linkedin.com/in/example" },
          { platform: "github", url: "https://github.com/example" },
        ],
      },
    }),
  },

  // ---------- Articles ----------
  {
    key: "article:reuse",
    content_type: "cs_article",
    data: (ref) => {
      const r = rte("article:reuse");
      return {
        title: "Modeling content for reuse",
        url: "/articles/modeling-content-for-reuse",
        summary: "How global fields, modular blocks and references work together so you write content once and use it everywhere.",
        hero_image: media(ASSETS.hero, "Diagram of content blocks flowing from one source to several web pages.", "One model, many pages."),
        body: r.doc(
          r.p("Good content models describe what content ", r.b("means"), ", not how it looks. That one rule makes reuse possible."),
          r.h2("Embed or reference?"),
          r.p("Embed content with a global field when it belongs to one entry, like a page's SEO settings. Reference another entry when the content is shared, owned by someone else, or must update in one place."),
          r.ul("Global field: SEO, links, media with alt text", "Reference: authors, shared sections, navigation menus"),
          r.h2("Blocks are global fields"),
          r.p("Every page section is a global field, so the same Hero works on a Page and inside a Shared section. Read more in the ", r.a("https://www.contentstack.com/docs/developers/global-field/global-fields-as-blocks-within-modular-blocks", "Contentstack docs"), ".")
        ),
        authors: [ref("author:alex")],
        publish_date: "2026-11-18",
        taxonomies: [
          { taxonomy_uid: "cs_topics", term_uid: "guides" },
          { taxonomy_uid: "cs_topics", term_uid: "engineering" },
        ],
        related: { header: header("Keep reading"), mode: "latest", latest_count: 3 },
        seo: {
          meta_title: "Modeling content for reuse",
          meta_description: "Use global fields, modular blocks and references so content is written once and reused everywhere.",
          noindex: false,
          advanced: { structured_data_type: "Article" },
        },
      };
    },
  },
  {
    key: "article:alt",
    content_type: "cs_article",
    data: (ref) => {
      const r = rte("article:alt");
      return {
        title: "Why alt text belongs in the content model",
        url: "/articles/why-alt-text-belongs-in-the-content-model",
        summary: "Making alt text a required field next to every image is the simplest accessibility win a content team can get.",
        hero_image: media(ASSETS.social, "A web page layout with an image placeholder and a text field labeled Alt text."),
        body: r.doc(
          r.p("If alt text lives in a separate checklist, it gets skipped. If it is a required field next to the image, it gets written."),
          r.h2("Write for the reader"),
          r.p("Describe what the image shows and why it is there, in one sentence. Skip phrases like \"Image of\"; screen readers already say that.")
        ),
        authors: [ref("author:alex")],
        publish_date: "2026-12-01",
        taxonomies: [{ taxonomy_uid: "cs_topics", term_uid: "guides" }],
        related: { header: header("Related"), mode: "manual", manual_items: [ref("article:reuse")], latest_count: 3 },
        seo: { meta_description: "Required alt text next to every image is the simplest accessibility win for content teams.", noindex: false, advanced: { structured_data_type: "Article" } },
      };
    },
  },

  // ---------- Shared section (used by Home and About) ----------
  {
    key: "shared:newsletter",
    content_type: "cs_shared_section",
    data: () => ({
      title: "Newsletter signup CTA",
      content: [
        {
          cta: {
            heading: "Get the monthly content modeling digest",
            body: "One email a month with modeling patterns, examples and release notes. No spam.",
            buttons: [{ link: external("https://example.com/newsletter", "Subscribe to the digest"), emphasis: "primary" }],
          },
        },
      ],
    }),
  },

  // ---------- Pages ----------
  {
    key: "page:about",
    content_type: "cs_page",
    data: (ref) => {
      const r = rte("page:about");
      return {
        title: "About us",
        url: "/about",
        sections: [
          // Test: a Hero with no image and no buttons (optional parts left empty).
          { hero: { header: header("We help teams model content once and use it everywhere", { eyebrow: "About" }) } },
          { rich_text: { body: r.doc(r.h2("Our story"), r.p("We started as a small team of editors and developers who were tired of copying the same content between pages.")) } },
          { shared_section_ref: { section: [ref("shared:newsletter")] } },
        ],
        taxonomies: [{ taxonomy_uid: "cs_topics", term_uid: "news" }],
        seo: { meta_description: "Who we are and why we care about structured content.", noindex: false, advanced: { structured_data_type: "AboutPage" } },
      };
    },
  },
  {
    key: "page:home",
    content_type: "cs_page",
    data: (ref) => {
      const r = rte("page:home");
      return {
        title: "Home",
        url: "/",
        sections: [
          {
            hero: {
              header: header("Structured content your whole team can reuse", {
                eyebrow: "Content modeling kit",
                subheading: "Prebuilt models for pages, articles, navigation and site settings, designed for editors and developers alike.",
              }),
              media: media(ASSETS.hero, "Contentstack Kickstart illustration of building blocks forming a web page."),
              buttons: [
                { link: internal(ref, "page:about", "Learn about us"), emphasis: "primary" },
                { link: internal(ref, "article:reuse", "Read the modeling guide"), emphasis: "secondary" },
              ],
            },
          },
          {
            rich_text: {
              body: r.doc(
                r.h2("Why structured content"),
                r.p("Each section on this page is a reusable block. The same blocks work on any page, and the same links, images and SEO settings work everywhere.")
              ),
            },
          },
          {
            card_grid: {
              header: header("Start here", { subheading: "Three ways to get going." }),
              columns: "3",
              cards: [
                { media: media(ASSETS.hero, "Building blocks forming a web page."), title: "Modeling for reuse", summary: "When to embed and when to reference.", link: internal(ref, "article:reuse", "Read the guide") },
                { media: media(ASSETS.social, "Page layout with an alt text field."), title: "Accessible by default", summary: "Why alt text is a required field.", link: internal(ref, "article:alt", "Read the article") },
                // Test: a Card with no image and no link.
                { title: "Coming soon", summary: "A guide to modeling navigation, from simple menus to mega menus." },
              ],
            },
          },
          { content_feed: { header: header("Latest articles"), mode: "latest", latest_count: 3 } },
          {
            callout: {
              tone: "tip",
              body: r.doc(r.p("Every block on this page is a global field, so you can reuse it in Shared sections and future content types.")),
            },
          },
          {
            accordion: {
              header: header("Questions"),
              items: [
                { question: "Can I add my own blocks?", answer: r.doc(r.p("Yes. Create a global field and add it to the Sections field. Stay under the 100-field limit per content type.")) },
                { question: "Why is there one Page type instead of Homepage, About and Contact?", answer: r.doc(r.p("One model per concept. Pages differ by the blocks they use, not by their schema.")) },
              ],
            },
          },
          {
            media_gallery: {
              layout: "grid",
              items: [
                media(ASSETS.hero, "Building blocks forming a web page."),
                media(ASSETS.social, "Page layout with an alt text field.", "Alt text sits next to every image."),
              ],
            },
          },
          { shared_section_ref: { section: [ref("shared:newsletter")] } },
        ],
        taxonomies: [{ taxonomy_uid: "cs_topics", term_uid: "guides" }],
        seo: {
          meta_title: "Structured content your whole team can reuse",
          meta_description: "Prebuilt Contentstack content models for pages, articles, navigation and site settings.",
          noindex: false,
          advanced: { og_image: media(ASSETS.social, "Content modeling kit social preview."), structured_data_type: "WebPage" },
        },
      };
    },
  },

  // ---------- Navigation ----------
  {
    key: "nav:header",
    content_type: "cs_navigation",
    data: (ref) => ({
      title: "Header",
      items: [
        { link: internal(ref, "page:home", "Home") },
        {
          mega_panel: {
            label: "Learn",
            columns: [
              { heading: "Guides", links: [internal(ref, "article:reuse", "Modeling for reuse"), internal(ref, "article:alt", "Alt text in the model")] },
              { heading: "Company", links: [internal(ref, "page:about", "About us")] },
            ],
            // Test: a featured Card with no image.
            featured: { title: "New: content modeling kit", summary: "Prebuilt models you can install today.", link: internal(ref, "article:reuse", "Get started") },
          },
        },
        { link_group: { label: "Community", links: [external("https://community.contentstack.com", "Community forum")] } },
      ],
    }),
  },
  {
    key: "nav:footer",
    content_type: "cs_navigation",
    data: (ref) => ({
      title: "Footer",
      items: [
        { link_group: { label: "Company", links: [internal(ref, "page:about", "About us")] } },
        { link_group: { label: "Resources", links: [internal(ref, "article:reuse", "Modeling guide"), external("mailto:hello@example.com", "Email us")] } },
      ],
    }),
  },

  // ---------- Site settings (single entry) ----------
  {
    key: "settings",
    content_type: "cs_site_settings",
    singleton: true,
    data: (ref) => ({
      title: "Example Site",
      logo: media(ASSETS.logo, "Example Site logo."),
      default_seo: {
        meta_description: "Example Site: prebuilt Contentstack content models.",
        noindex: false,
        advanced: { og_image: media(ASSETS.social, "Example Site social preview."), structured_data_type: "WebPage" },
      },
      header_navigation: [ref("nav:header")],
      footer_navigation: [ref("nav:footer")],
      footer_legal_text: "© 2026 Example Inc. All rights reserved.",
      social_links: { links: [{ platform: "linkedin", url: "https://www.linkedin.com/company/example" }] },
      announcement_bar: { enabled: true, message: "Our content modeling kit is now on the Marketplace.", link: internal(ref, "article:reuse", "Read the guide") },
    }),
  },
];
