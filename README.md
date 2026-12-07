# Contentstack prebuilt content models

A catalog of content models for the Contentstack Marketplace: global fields, content types and a taxonomy that show how to model structured content well. They give editors clear, guided entry screens and give developers predictable JSON.

Everything is **schema as code**: each model is a JSON file in [`schemas/`](schemas/), and scripts validate those files and build them into a stack. Nothing is created by hand in the UI.

## Quick start

1. `npm install`
2. Put the credentials for a **development** stack in `.env.local` (see [`.env.example`](.env.example)):
   - `CONTENTSTACK_MANAGEMENT_TOKEN`: a management token with read and write access
   - `NEXT_PUBLIC_CONTENTSTACK_API_KEY`, `NEXT_PUBLIC_CONTENTSTACK_REGION`, `NEXT_PUBLIC_CONTENTSTACK_DELIVERY_TOKEN`, `NEXT_PUBLIC_CONTENTSTACK_ENVIRONMENT`
3. `npm run schemas:validate` checks every schema file.
4. `npm run schemas:plan` shows what the build would change. It writes nothing.
5. `npm run schemas:build` creates or updates the models.
6. Optional: `node scripts/seed.mjs` adds sample content, and `node scripts/fetch-page.mjs /` prints the Home page as the Delivery API returns it.

> Never point these scripts at a production stack. The management token can change every model in the stack.

## Principles

| Rule | How it shows up |
|---|---|
| One model per concept | One **Page** type replaces Homepage, About, Contact, Blog landing and Product listing. Pages differ by the blocks they use, not by schema. |
| Embed vs reference | Global fields for content that belongs to one entry, references for content that is shared, separately owned, or must update in one place. See [the decisions table](#embed-vs-reference). |
| Meaning, not presentation | No color, font or pixel fields. Choices describe intent: `emphasis: primary/secondary/tertiary`, `tone: info/tip/success/warning`. |
| Every block is a global field | Page sections are global fields, so the same Hero works on a Page and inside a Shared section. |
| Editor experience | Every field has plain-language help text. Titles, summaries and SEO fields have character limits. Every choice field has a default. |
| Accessibility | Images only enter the model through **Media**, where alt text is required. |
| Safe naming | Model UIDs start with `cs_` (for example `cs_link`) so they don't collide with a customer's models. Field UIDs inside a model are plain (`heading`, not `cs_heading`). Display names are plain English. Treat UIDs as permanent. |

## The catalog

### Taxonomy

| UID | Model |
|---|---|
| `cs_topics` | **Topics.** Subject areas (Guides, Product, Engineering, Customer stories, News) used to group pages and articles. Content feeds set to "latest" use them to find related articles. |

### Foundation global fields

Small building blocks reused inside the other models.

| UID | Model |
|---|---|
| `cs_link` | **Link.** A label plus either an internal reference (Page or Article) or an external URL (`https://`, `mailto:`, `tel:`), with an optional accessible label for screen readers. Editors fill internal *or* external; if both are set, the front end uses internal. |
| `cs_button` | **Button.** A Link plus an emphasis level (primary, secondary or tertiary; primary by default). It describes how important the action is, not how it looks. |
| `cs_media` | **Media.** An image with required alt text and an optional caption (which also holds any credit). Every image in the catalog goes through this field, so no image can be published without alt text. |
| `cs_section_header` | **Section header.** Eyebrow, heading (required, up to 100 characters), subheading and heading level (H2 or H3, H2 by default). It introduces most sections. |
| `cs_social_links` | **Social links.** A list of up to 12 profiles, each a platform choice plus a URL. Used by Author and Site settings. |
| `cs_card` | **Card.** An image, title, summary and link. Shared by the Card grid and the navigation's featured card, so a card is modeled once. |
| `cs_seo` | **SEO.** Meta title (60 characters), meta description (160), canonical URL and a "hide from search engines" switch. An Advanced group adds a social sharing image and a structured data type (schema.org names such as `WebPage` or `Article`). |

### Section global fields (modular blocks)

| UID | Model |
|---|---|
| `cs_hero` | **Hero.** Section header, optional image and up to 2 buttons. The first Hero on a page is rendered as the page's H1. |
| `cs_rich_text` | **Rich text.** One JSON Rich Text body. Inline images get alt text in their image settings. |
| `cs_card_grid` | **Card grid.** An optional header, up to 12 cards and a columns hint (2, 3 or 4 per row on large screens). |
| `cs_content_feed` | **Content feed.** A list of articles or pages, either picked by hand or filled with the latest articles that share a topic with the page. The front end runs the "latest" query (see [Front-end notes](#front-end-notes)). |
| `cs_cta` | **Call to action.** Heading, short body and up to 2 buttons. |
| `cs_accordion` | **Accordion.** Optional header plus up to 30 questions with JSON Rich Text answers. Good for FAQs; pair it with the `FAQPage` structured data type. |
| `cs_callout` | **Callout.** A highlighted note with a tone (info, tip, success or warning) and a short body. |
| `cs_media_gallery` | **Media gallery.** Up to 24 images shown as a grid or carousel. |
| `cs_shared_section_ref` | **Shared section reference.** Places a Shared section on the page. Editors see this block as "Shared section". |
| `cs_code` | **Code.** Tabs of code samples, each with a label, language, file name and code. *Optional block: not on Page by default* (see [Limits](#platform-limits)). |
| `cs_form_embed` | **Form embed.** A Marketo, HubSpot or other form by ID, with a success message. *Optional block: not on Page by default.* |

### Content types

| UID | Model |
|---|---|
| `cs_page` | **Page.** Title, URL, a Sections field with 9 blocks (Hero, Rich text, Card grid, Content feed, Call to action, Accordion, Callout, Media gallery, Shared section), Topics and SEO. Every kind of page uses this one type. |
| `cs_article` | **Article.** Headline, URL, summary (200 characters), hero image, body, one or more authors, publish date, Topics, an optional related-content feed and SEO. |
| `cs_author` | **Author.** Name, role, bio, headshot and social links. Referenced from articles, so a bio is updated in one place. |
| `cs_navigation` | **Navigation.** One schema for every menu, from a simple link list to a mega menu. Its items are Link, Link group (label plus up to 12 links) or Mega panel (up to 4 columns of links plus an optional featured card). Create one entry per menu, such as Header and Footer. |
| `cs_site_settings` | **Site settings.** A single entry holding the site name, logo, default SEO, header and footer menus, footer legal text, social links and an announcement bar. |
| `cs_shared_section` | **Shared section.** A Hero, Call to action or Callout written once and referenced from many pages, such as a newsletter signup. Editing it updates every page that uses it. |

## Embed vs reference

| Content | Choice | Why |
|---|---|---|
| SEO, media, section headers, buttons, links | Global field (embedded) | Belongs to one entry; no separate owner or workflow. |
| Page sections | Global fields as modular blocks | Each instance belongs to its page; the *definition* is reused everywhere. |
| Authors | Reference to `cs_author` | One bio, many articles; updates in one place. |
| Shared sections | Reference to `cs_shared_section` | Written once, used on many pages, often owned by a different team. |
| Menus | Reference from Site settings to `cs_navigation` | Menus change on their own schedule and are reused site-wide. |
| Link targets | Reference to `cs_page` / `cs_article` | The link follows the page if its URL changes. |
| Topics | Taxonomy on content types | Shared vocabulary for filtering. Global fields can't hold a taxonomy field. |

## Build order

Global fields must exist before the models that nest them, and a reference can only point at a content type that already exists. That creates a cycle: `cs_link` references `cs_page`, but `cs_page` uses blocks that nest `cs_link`. The build breaks it in four steps:

1. **Taxonomy**: `cs_topics` and its terms.
2. **Placeholder content types**: `cs_page`, `cs_article` and `cs_shared_section` with only title and URL, because global fields reference them.
3. **Global fields**, children first: `cs_section_header`, `cs_link`, `cs_media`, `cs_button`, `cs_card` … `cs_hero`, `cs_seo`, `cs_shared_section_ref`.
4. **Full content types**: `cs_author`, `cs_article`, `cs_navigation`, `cs_page`, `cs_shared_section`, `cs_site_settings`.

The scripts work this order out from the `reference_to` values in the files, so new models slot in without editing a list. `npm run schemas:validate` prints the current order.

## Scripts

| Command | What it does |
|---|---|
| `npm run schemas:validate` | Checks every file in `schemas/` without contacting a stack: valid JSON; unique UIDs and titles; every reference points at a model in the repo; no taxonomy in a global field; at most 5 modular blocks fields per content type; help text on every field; images only through `cs_media` with required alt text; character limits on short text; valid defaults on every choice field; no presentation fields; no global field nesting loops; field counts under the limit. |
| `npm run schemas:plan` | Runs validation, reads the stack and prints what would be created, updated or left unchanged. Writes nothing. |
| `npm run schemas:build` | Applies the plan. Running it twice changes nothing. After each write it reads the model back and reports any setting the stack didn't store. |
| `node scripts/build.mjs --allow-destructive=cs_link,cs_seo` | Lets field removals and type changes through **for the named models only**. Use it only after someone has reviewed the exact changes (see below). |
| `node scripts/seed.mjs [--dry-run]` | Creates or updates the sample entries in [`samples/content.mjs`](samples/content.mjs) and publishes them. Matches entries by title, so it can be re-run. |
| `node scripts/fetch-page.mjs [url] [--raw]` | Fetches a published Page through the Delivery API with references resolved, and prints its shape. |

### Safety stops

The build stops **before writing anything** when:

- validation fails (exit code 1)
- a change would remove a field or block, or change a field's type or single/multiple shape (exit code 2). Those changes can lose entry data and break GraphQL queries. The script lists them and prints the `--allow-destructive` command to apply them after review.
- a model's display title is already used by a different model in the stack (exit code 3). Titles must be unique across content types **and** global fields together.

It only touches models defined in `schemas/`, and it never deletes taxonomy terms.

## Platform limits

Each of these was confirmed against a real stack while building the catalog.

| Limit | Effect on the catalog |
|---|---|
| 100 fields per content type by default, **counting the fields inside global fields** | `cs_page` uses 83 (92 if each block type also counts), leaving room for customers to add their own. Code and Form embed are left off Page to make room; add them if your stack has headroom or a raised limit. The validator fails any content type over 100. |
| 5 modular blocks fields per content type; nesting 2 levels deep | Each content type uses at most one. |
| 25 global fields used directly in a content type | `cs_page` uses 10. |
| Display titles unique across content types and global fields | Hence "Shared section reference" for the block's global field. A stack that already has a model titled "Page", "Article" or "SEO" needs that one renamed first. The build reports every clash up front. |
| "Non-localizable" inside global fields, groups and blocks depends on the plan | Not used, so the models behave the same on every plan. If your plan supports it, consider it for `emphasis`, `tone`, `heading_level` and other settings that shouldn't be translated. |

## Front-end notes

What developers need to know when rendering these models.

- **Optional parts are absent, not empty.** A card with no image has no `media` key; a link with no internal target has no `internal` key. Required fields inside an optional part (such as alt text) are only enforced when the editor fills that part.
- **Blocks** arrive as an array of single-key objects: `sections: [{ "hero": {…} }, { "card_grid": {…} }]`. Switch on the key.
- **Links**: render `internal[0].url` if present, otherwise `external_url`. Use `accessible_label` as `aria-label` when set. Open everything in the same tab.
- **Headings**: render the first Hero's heading as H1 and other section headers at their `heading_level`.
- **Resolve references with `include[]`**, and trim link targets with `only[]` so you don't download whole pages:
  ```
  include[]=sections.hero.buttons.link.internal
  only[sections.hero.buttons.link.internal][]=title
  only[sections.hero.buttons.link.internal][]=url
  include[]=sections.shared_section_ref.section
  ```
  [`scripts/fetch-page.mjs`](scripts/fetch-page.mjs) has the full list for Page. On the sample Home page, trimming links cut the response from 41 KB to 17 KB.
- **"Latest" content feeds**: query articles that share a topic with the current entry, newest first:
  ```
  GET /v3/content_types/cs_article/entries
      ?query={"taxonomies.cs_topics":{"$in":["guides"]}}&desc=publish_date&limit=3
  ```
- **SEO fallbacks**: meta title → entry title; meta description → article summary; empty fields → Site settings default SEO.

## Changing the models

1. Edit the JSON in `schemas/`, never the stack.
2. `npm run schemas:validate`
3. `npm run schemas:plan` and read the plan.
4. If it stops on a removal or type change, decide deliberately. Renaming a field UID is a removal plus an addition: existing entries lose that data, and GraphQL queries that use the old name break.
5. `npm run schemas:build`

## The Next.js app in this repo

This repo started as [Contentstack Kickstart: Next.js](https://github.com/contentstack/kickstart-next). The app now renders the catalog, so Live Preview and Visual Builder work for every catalog entry. Run it with `npm run dev`.

- **One route for every URL** ([app/[[...slug]]/page.tsx](app/[[...slug]]/page.tsx)): the URL is looked up as a `cs_page`, then as a `cs_article` ([`loadRoute`](lib/contentstack.ts)). SEO metadata comes from the entry's `seo` field with the fallbacks above.
- **Site chrome** (announcement bar, header menu with mega panels, footer) comes from the single `cs_site_settings` entry ([components/SiteChrome.tsx](components/SiteChrome.tsx)).
- **Every block has a renderer** in [components/Sections.tsx](components/Sections.tsx), and JSON Rich Text renders as React elements in [components/RichText.tsx](components/RichText.tsx), so no raw HTML is injected.
- **Visual Builder**: in preview mode `addEditableTags` adds `data-cslp` attributes to every rendered field, including fields of referenced shared sections, menus and site settings, so each one opens its own entry.
- **Preview mode never returns a 404.** An entry may exist only as a draft, so [components/Preview.tsx](components/Preview.tsx) fetches it again through the Live Preview hash. Outside preview mode, unknown URLs return a 404.
- **Entries without a URL** (Author, Navigation, Shared section, Site settings) open the environment's base URL in Live Preview. Menus, site settings and the shared section on the Home page are editable there.

The kickstart's original `page` content type (titled "Kickstart page" in the development stack) is no longer rendered.
