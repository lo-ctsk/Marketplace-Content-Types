// Renders one URL: site header, the Page or Article, and the footer.
// Used by the server route in production and by <Preview> in preview mode.
import RichText from "./RichText";
import Sections, { FeedSection } from "./Sections";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import { MediaImage } from "./ui";
import type { ArticleEntry, RouteData } from "@/lib/types";

function ArticleView({ article }: { article: ArticleEntry }) {
  const date = article.publish_date ? new Date(article.publish_date).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" }) : null;
  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-4">
        <h1 className="text-4xl font-bold md:text-5xl" {...article.$?.title}>
          {article.title}
        </h1>
        <p className="text-lg text-gray-700" {...article.$?.summary}>
          {article.summary}
        </p>
        <p className="text-sm text-gray-600">
          {article.authors?.length ? (
            <span {...article.$?.authors}>By {article.authors.map((a) => a.title).join(", ")}</span>
          ) : null}
          {date ? (
            <>
              {" · "}
              <time dateTime={article.publish_date} {...article.$?.publish_date}>
                {date}
              </time>
            </>
          ) : null}
        </p>
      </header>
      <MediaImage media={article.hero_image} priority />
      <RichText doc={article.body} cslp={article.$?.body} className="prose max-w-none" />
      {article.related ? (
        <div {...article.$?.related}>
          <FeedSection block={article.related} />
        </div>
      ) : null}
    </article>
  );
}

export default function RouteView({ data }: { data: RouteData }) {
  return (
    <>
      <SiteHeader settings={data.settings} />
      <main className="mx-auto max-w-5xl px-4 py-12">
        {data.kind === "page" ? (
          <Sections sections={data.entry.sections} parent={data.entry} field="sections" />
        ) : (
          <ArticleView article={data.entry} />
        )}
      </main>
      <SiteFooter settings={data.settings} />
    </>
  );
}
