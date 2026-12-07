// TypeScript shapes for the cs_ content model catalog (see schemas/ and README.md).
// The `$` objects are added by contentstack.Utils.addEditableTags in preview mode and hold the
// data-cslp attributes Visual Builder uses to map rendered elements back to fields.

export interface CSLPAttribute {
  "data-cslp"?: string;
  "data-cslp-parent-field"?: string;
}
export type CSLP = Record<string, CSLPAttribute | undefined>;

interface Editable {
  $?: CSLP;
}

export interface Asset extends Editable {
  uid: string;
  url: string;
  filename: string;
  title?: string;
  dimension?: { width: number; height: number };
}

/** A JSON Rich Text Editor node. The root node has type "doc". */
export interface RteNode {
  type?: string;
  uid?: string;
  attrs?: Record<string, unknown>;
  children?: RteNode[];
  text?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  inlineCode?: boolean;
  superscript?: boolean;
  subscript?: boolean;
}

/** A referenced entry. Only uid and _content_type_uid are guaranteed; the rest comes from includeReference. */
export interface EntryRef extends Editable {
  uid: string;
  _content_type_uid: string;
  title?: string;
  url?: string;
}

export interface Taxonomy {
  taxonomy_uid: string;
  term_uid: string;
}

// ---------- foundation global fields ----------
export interface Media extends Editable {
  asset: Asset;
  alt_text: string;
  caption?: string;
}

export interface Link extends Editable {
  label: string;
  internal?: EntryRef[];
  external_url?: string;
  accessible_label?: string;
}

export interface Button extends Editable {
  link: Link;
  emphasis: "primary" | "secondary" | "tertiary";
}

export interface SectionHeader extends Editable {
  eyebrow?: string;
  heading: string;
  subheading?: string;
  heading_level: "h2" | "h3";
}

export interface SocialLinks extends Editable {
  links?: ({ platform: string; url: string } & Editable)[];
}

export interface Card extends Editable {
  media?: Media;
  title: string;
  summary?: string;
  link?: Link;
}

export interface Seo extends Editable {
  meta_title?: string;
  meta_description?: string;
  canonical_url?: string;
  noindex?: boolean;
  advanced?: { og_image?: Media; structured_data_type?: string } & Editable;
}

// ---------- section global fields (modular blocks) ----------
export interface Hero extends Editable {
  header: SectionHeader;
  media?: Media;
  buttons?: Button[];
}

export interface RichTextBlock extends Editable {
  body: RteNode;
}

export interface CardGrid extends Editable {
  header?: SectionHeader;
  cards: Card[];
  columns: "2" | "3" | "4";
}

export type FeedItem = EntryRef & { summary?: string; hero_image?: Media; publish_date?: string };

export interface ContentFeed extends Editable {
  header?: SectionHeader;
  mode: "latest" | "manual";
  manual_items?: FeedItem[];
  latest_count?: number;
  /** Not a schema field: the app fills this with the items to show, for either mode. */
  items?: FeedItem[];
}

export interface Cta extends Editable {
  heading: string;
  body?: string;
  buttons?: Button[];
}

export interface Accordion extends Editable {
  header?: SectionHeader;
  items: ({ question: string; answer: RteNode } & Editable)[];
}

export interface Callout extends Editable {
  tone: "info" | "tip" | "success" | "warning";
  body: RteNode;
}

export interface MediaGallery extends Editable {
  items: Media[];
  layout: "grid" | "carousel";
}

export interface SharedSectionRef extends Editable {
  section: (SharedSectionEntry | EntryRef)[];
}

/** One item of a modular blocks field: exactly one of these keys is set. */
export interface SectionBlock extends Editable {
  hero?: Hero;
  rich_text?: RichTextBlock;
  card_grid?: CardGrid;
  content_feed?: ContentFeed;
  cta?: Cta;
  accordion?: Accordion;
  callout?: Callout;
  media_gallery?: MediaGallery;
  shared_section_ref?: SharedSectionRef;
}

// ---------- content types ----------
interface SystemFields extends Editable {
  uid: string;
  _content_type_uid?: string;
  locale?: string;
  title: string;
}

export interface PageEntry extends SystemFields {
  url: string;
  sections?: SectionBlock[];
  taxonomies?: Taxonomy[];
  seo?: Seo;
}

export interface AuthorEntry extends SystemFields {
  role?: string;
  bio?: string;
  headshot?: Media;
  social_links?: SocialLinks;
}

export interface ArticleEntry extends SystemFields {
  url: string;
  summary: string;
  hero_image?: Media;
  body: RteNode;
  authors?: AuthorEntry[];
  publish_date: string;
  taxonomies?: Taxonomy[];
  related?: ContentFeed;
  seo?: Seo;
}

export interface SharedSectionEntry extends SystemFields {
  content?: SectionBlock[];
}

export interface NavItem extends Editable {
  link?: Link;
  link_group?: { label: string; links: Link[] } & Editable;
  mega_panel?: {
    label: string;
    columns: ({ heading: string; links: Link[] } & Editable)[];
    featured?: Card;
  } & Editable;
}

export interface NavigationEntry extends SystemFields {
  items?: NavItem[];
}

export interface SiteSettingsEntry extends SystemFields {
  logo: Media;
  default_seo?: Seo;
  header_navigation?: NavigationEntry[];
  footer_navigation?: NavigationEntry[];
  footer_legal_text?: string;
  social_links?: SocialLinks;
  announcement_bar?: { enabled?: boolean; message?: string; link?: Link } & Editable;
}

/** Everything one URL needs to render. */
export type RouteData =
  | { kind: "page"; entry: PageEntry; settings?: SiteSettingsEntry }
  | { kind: "article"; entry: ArticleEntry; settings?: SiteSettingsEntry };
