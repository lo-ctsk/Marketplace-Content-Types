// Header, footer and announcement bar, all driven by the single cs_site_settings entry.
// Menus use <details> so dropdowns work without client-side JavaScript.
import NextLink from "next/link";
import { CardView } from "./Sections";
import { SmartLink } from "./ui";
import type { NavItem, SiteSettingsEntry } from "@/lib/types";

function AnnouncementBar({ settings }: { settings: SiteSettingsEntry }) {
  const bar = settings.announcement_bar;
  if (!bar?.enabled || !bar.message) return null;
  return (
    <div className="bg-gray-900 px-4 py-2 text-center text-sm text-white" {...settings.$?.announcement_bar}>
      <span {...bar.$?.message}>{bar.message}</span>{" "}
      {bar.link ? <SmartLink link={bar.link} className="font-semibold underline" /> : null}
    </div>
  );
}

function NavItemView({ item }: { item: NavItem }) {
  if (item.link) return <SmartLink link={item.link} className="hover:underline" />;
  const group = item.link_group;
  if (group) {
    return (
      <details className="relative">
        <summary className="cursor-pointer" {...group.$?.label}>{group.label}</summary>
        <ul className="absolute z-10 mt-2 min-w-48 space-y-2 rounded border border-gray-200 bg-white p-4 shadow" {...group.$?.links}>
          {group.links?.map((link, i) => (
            <li key={i}>
              <SmartLink link={link} className="hover:underline" />
            </li>
          ))}
        </ul>
      </details>
    );
  }
  const panel = item.mega_panel;
  if (panel) {
    return (
      <details className="relative">
        <summary className="cursor-pointer" {...panel.$?.label}>{panel.label}</summary>
        <div className="absolute z-10 mt-2 flex w-[40rem] max-w-[90vw] gap-8 rounded border border-gray-200 bg-white p-6 shadow">
          {panel.columns?.map((col, i) => (
            <div key={i} {...panel.$?.[`columns__${i}`]}>
              <p className="mb-2 font-semibold" {...col.$?.heading}>{col.heading}</p>
              <ul className="space-y-2">
                {col.links?.map((link, j) => (
                  <li key={j}>
                    <SmartLink link={link} className="hover:underline" />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {panel.featured ? (
            <div className="w-56 shrink-0" {...panel.$?.featured}>
              <CardView card={panel.featured} />
            </div>
          ) : null}
        </div>
      </details>
    );
  }
  return null;
}

export function SiteHeader({ settings }: { settings?: SiteSettingsEntry }) {
  if (!settings) return null;
  const nav = settings.header_navigation?.[0];
  return (
    <>
      <AnnouncementBar settings={settings} />
      <header className="border-b border-gray-200">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-6 px-4 py-4">
          <NextLink href="/" className="text-lg font-bold" {...settings.$?.title}>
            {settings.title}
          </NextLink>
          {nav ? (
            <nav aria-label="Main" {...nav.$?.items}>
              <ul className="flex items-center gap-6 text-sm">
                {nav.items?.map((item, i) => (
                  <li key={i} {...nav.$?.[`items__${i}`]}>
                    <NavItemView item={item} />
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ settings }: { settings?: SiteSettingsEntry }) {
  if (!settings) return null;
  const nav = settings.footer_navigation?.[0];
  return (
    <footer className="mt-24 border-t border-gray-200 bg-gray-50">
      <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 text-sm">
        {nav ? (
          <nav aria-label="Footer" className="grid gap-8 md:grid-cols-3" {...nav.$?.items}>
            {nav.items?.map((item, i) => (
              <div key={i} {...nav.$?.[`items__${i}`]}>
                {item.link_group ? (
                  <>
                    <p className="mb-2 font-semibold" {...item.link_group.$?.label}>{item.link_group.label}</p>
                    <ul className="space-y-1">
                      {item.link_group.links?.map((link, j) => (
                        <li key={j}>
                          <SmartLink link={link} className="hover:underline" />
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <NavItemView item={item} />
                )}
              </div>
            ))}
          </nav>
        ) : null}
        {settings.social_links?.links?.length ? (
          <ul className="flex gap-4" {...settings.social_links.$?.links}>
            {settings.social_links.links.map((s, i) => (
              <li key={i}>
                <a href={s.url} className="capitalize hover:underline">{s.platform}</a>
              </li>
            ))}
          </ul>
        ) : null}
        {settings.footer_legal_text ? (
          <p className="text-gray-600" {...settings.$?.footer_legal_text}>{settings.footer_legal_text}</p>
        ) : null}
      </div>
    </footer>
  );
}
