// Renders a modular blocks field (cs_page.sections, cs_shared_section.content).
// Each item is a single-key object like { hero: {...} }; the key picks the renderer.
import { VB_EmptyBlockParentClass } from "@contentstack/live-preview-utils";
import RichText from "./RichText";
import { Buttons, MediaImage, SectionHeading, SmartLink } from "./ui";
import type {
  Accordion,
  Callout,
  Card,
  CardGrid,
  ContentFeed,
  CSLP,
  Cta,
  Hero,
  MediaGallery,
  RichTextBlock,
  SectionBlock,
  SharedSectionEntry,
  SharedSectionRef,
} from "@/lib/types";

function HeroSection({ block, isPageHeading }: { block: Hero; isPageHeading: boolean }) {
  return (
    <section className="grid items-center gap-8 md:grid-cols-2">
      <div className={block.media ? "" : "md:col-span-2"}>
        <SectionHeading header={block.header} as={isPageHeading ? "h1" : undefined} />
        <Buttons buttons={block.buttons} parent={block} />
      </div>
      <MediaImage media={block.media} priority={isPageHeading} />
    </section>
  );
}

function RichTextSection({ block }: { block: RichTextBlock }) {
  return <RichText doc={block.body} cslp={block.$?.body} className="prose max-w-none" />;
}

export function CardView({ card }: { card: Card }) {
  return (
    <article className="flex h-full flex-col rounded border border-gray-200 p-4">
      <MediaImage media={card.media} className="mb-4" />
      <h3 className="text-lg font-semibold" {...card.$?.title}>
        {card.title}
      </h3>
      {card.summary ? (
        <p className="mt-2 text-gray-700" {...card.$?.summary}>
          {card.summary}
        </p>
      ) : null}
      {card.link ? <SmartLink link={card.link} className="mt-auto pt-4 font-medium underline" /> : null}
    </article>
  );
}

const COLUMNS: Record<CardGrid["columns"], string> = { "2": "md:grid-cols-2", "3": "md:grid-cols-3", "4": "md:grid-cols-4" };

function CardGridSection({ block }: { block: CardGrid }) {
  return (
    <section>
      <SectionHeading header={block.header} />
      <div className={`grid gap-6 ${COLUMNS[block.columns] ?? COLUMNS["3"]}`} {...block.$?.cards}>
        {block.cards?.map((card, i) => (
          <div key={i} {...block.$?.[`cards__${i}`]}>
            <CardView card={card} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function FeedSection({ block }: { block: ContentFeed }) {
  const items = block.items ?? [];
  return (
    <section>
      <SectionHeading header={block.header} />
      {items.length ? (
        <ul className="divide-y divide-gray-200">
          {items.map((item) => (
            <li key={item.uid} className="py-3">
              <SmartLink link={{ label: item.title ?? "", internal: [item] }} className="font-semibold underline" />
              {item.summary ? <p className="text-gray-700">{item.summary}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-gray-600">Nothing to show yet.</p>
      )}
    </section>
  );
}

function CtaSection({ block }: { block: Cta }) {
  return (
    <section className="rounded bg-gray-100 p-8 text-center">
      <h2 className="text-2xl font-bold" {...block.$?.heading}>
        {block.heading}
      </h2>
      {block.body ? (
        <p className="mx-auto mt-3 max-w-prose text-gray-700" {...block.$?.body}>
          {block.body}
        </p>
      ) : null}
      <div className="mt-6 flex justify-center">
        <Buttons buttons={block.buttons} parent={block} />
      </div>
    </section>
  );
}

function AccordionSection({ block }: { block: Accordion }) {
  return (
    <section>
      <SectionHeading header={block.header} />
      <div className="divide-y divide-gray-200 border-y border-gray-200" {...block.$?.items}>
        {block.items?.map((item, i) => (
          <details key={i} className="py-3" {...block.$?.[`items__${i}`]}>
            <summary className="cursor-pointer font-semibold" {...item.$?.question}>
              {item.question}
            </summary>
            <RichText doc={item.answer} cslp={item.$?.answer} className="mt-2" />
          </details>
        ))}
      </div>
    </section>
  );
}

const TONES: Record<Callout["tone"], string> = {
  info: "border-blue-500 bg-blue-50",
  tip: "border-emerald-500 bg-emerald-50",
  success: "border-green-600 bg-green-50",
  warning: "border-amber-500 bg-amber-50",
};

function CalloutSection({ block }: { block: Callout }) {
  return (
    <aside role="note" className={`rounded border-l-4 p-4 ${TONES[block.tone] ?? TONES.info}`}>
      <p className="mb-1 text-sm font-semibold capitalize" {...block.$?.tone}>
        {block.tone}
      </p>
      <RichText doc={block.body} cslp={block.$?.body} />
    </aside>
  );
}

function GallerySection({ block }: { block: MediaGallery }) {
  const layout = block.layout === "carousel" ? "flex snap-x gap-4 overflow-x-auto [&>*]:w-4/5 [&>*]:shrink-0 [&>*]:snap-center" : "grid gap-4 md:grid-cols-2";
  return (
    <section className={layout} {...block.$?.items}>
      {block.items?.map((media, i) => (
        <div key={i} {...block.$?.[`items__${i}`]}>
          <MediaImage media={media} />
        </div>
      ))}
    </section>
  );
}

function SharedSection({ block }: { block: SharedSectionRef }) {
  const section = block.section?.[0] as SharedSectionEntry | undefined;
  if (!section?.content) return null;
  // The shared section is its own entry; its tags point Visual Builder at that entry.
  return <Sections sections={section.content} parent={section} field="content" />;
}

/** Renders every block in a modular blocks field, with the wrapper attributes Visual Builder needs. */
export default function Sections({ sections, parent, field }: { sections?: SectionBlock[]; parent?: { $?: CSLP }; field: string }) {
  const firstHero = sections?.findIndex((s) => s.hero) ?? -1;
  return (
    <div className={`space-y-16 ${sections?.length ? "" : VB_EmptyBlockParentClass}`} {...parent?.$?.[field]}>
      {sections?.map((s, i) => {
        // Only a page's own first Hero becomes the H1, not one inside a shared section.
        const isPageHeading = field === "sections" && i === firstHero;
        let body: React.ReactNode = null;
        if (s.hero) body = <HeroSection block={s.hero} isPageHeading={isPageHeading} />;
        else if (s.rich_text) body = <RichTextSection block={s.rich_text} />;
        else if (s.card_grid) body = <CardGridSection block={s.card_grid} />;
        else if (s.content_feed) body = <FeedSection block={s.content_feed} />;
        else if (s.cta) body = <CtaSection block={s.cta} />;
        else if (s.accordion) body = <AccordionSection block={s.accordion} />;
        else if (s.callout) body = <CalloutSection block={s.callout} />;
        else if (s.media_gallery) body = <GallerySection block={s.media_gallery} />;
        else if (s.shared_section_ref) body = <SharedSection block={s.shared_section_ref} />;
        return (
          <div key={i} {...parent?.$?.[`${field}__${i}`]}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
