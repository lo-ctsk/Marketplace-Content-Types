// Small building blocks shared by every section: links, buttons, images and section headings.
// Each one spreads the Visual Builder attributes (`x.$?.field`) onto the element it renders.
import Image from "next/image";
import NextLink from "next/link";
import type { Button, CSLP, Link, Media, SectionHeader } from "@/lib/types";

/** Internal links win over external ones (see README "Front-end notes"). */
export function hrefOf(link?: Link) {
  return link?.internal?.[0]?.url ?? link?.external_url ?? undefined;
}

export function SmartLink({ link, className, children }: { link?: Link; className?: string; children?: React.ReactNode }) {
  if (!link) return null;
  const href = hrefOf(link);
  const content = children ?? <span {...link.$?.label}>{link.label}</span>;
  if (!href) return <span className={className}>{content}</span>;
  const isInternal = href.startsWith("/");
  const props = { href, className, "aria-label": link.accessible_label || undefined };
  return isInternal ? <NextLink {...props}>{content}</NextLink> : <a {...props}>{content}</a>;
}

const EMPHASIS: Record<Button["emphasis"], string> = {
  primary: "bg-gray-900 text-white hover:bg-gray-700",
  secondary: "border border-gray-900 text-gray-900 hover:bg-gray-100",
  tertiary: "underline underline-offset-4 text-gray-900",
};

export function Buttons({ buttons, parent, field = "buttons" }: { buttons?: Button[]; parent?: { $?: CSLP }; field?: string }) {
  if (!buttons?.length) return null;
  return (
    <div className="flex flex-wrap gap-3" {...parent?.$?.[field]}>
      {buttons.map((button, i) => (
        <span key={i} {...parent?.$?.[`${field}__${i}`]}>
          <SmartLink link={button.link} className={`inline-block rounded px-4 py-2 text-sm font-medium ${EMPHASIS[button.emphasis] ?? EMPHASIS.primary}`} />
        </span>
      ))}
    </div>
  );
}

export function MediaImage({ media, className = "", priority = false }: { media?: Media; className?: string; priority?: boolean }) {
  if (!media?.asset?.url) return null;
  const { width = 1200, height = 675 } = media.asset.dimension ?? {};
  return (
    <figure className={className}>
      <Image
        src={media.asset.url}
        alt={media.alt_text ?? ""}
        width={width}
        height={height}
        priority={priority}
        className="h-auto w-full rounded"
        {...media.$?.asset}
      />
      {media.caption ? (
        <figcaption className="mt-2 text-sm text-gray-600" {...media.$?.caption}>
          {media.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** Renders a cs_section_header. `as` overrides the editor's heading level (used for the page H1). */
export function SectionHeading({ header, as, className = "" }: { header?: SectionHeader; as?: "h1"; className?: string }) {
  if (!header?.heading) return null;
  const Tag = as ?? header.heading_level ?? "h2";
  const size = Tag === "h1" ? "text-4xl md:text-5xl" : Tag === "h2" ? "text-3xl" : "text-2xl";
  return (
    <header className={`mb-6 ${className}`}>
      {header.eyebrow ? (
        <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-600" {...header.$?.eyebrow}>
          {header.eyebrow}
        </p>
      ) : null}
      <Tag className={`font-bold ${size}`} {...header.$?.heading}>
        {header.heading}
      </Tag>
      {header.subheading ? (
        <p className="mt-3 text-lg text-gray-700" {...header.$?.subheading}>
          {header.subheading}
        </p>
      ) : null}
    </header>
  );
}
