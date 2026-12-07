// Renders a JSON Rich Text Editor document as React elements (no raw HTML, so nothing to sanitize).
// Covers the node types the catalog's editors produce; unknown nodes render their children.
import type { CSLPAttribute, RteNode } from "@/lib/types";

function Text({ node }: { node: RteNode }) {
  let out: React.ReactNode = node.text;
  if (node.inlineCode) out = <code>{out}</code>;
  if (node.bold) out = <strong>{out}</strong>;
  if (node.italic) out = <em>{out}</em>;
  if (node.underline) out = <u>{out}</u>;
  if (node.strikethrough) out = <s>{out}</s>;
  if (node.superscript) out = <sup>{out}</sup>;
  if (node.subscript) out = <sub>{out}</sub>;
  return <>{out}</>;
}

function Node({ node }: { node: RteNode }): React.ReactNode {
  if (node.text !== undefined && !node.type) return <Text node={node} />;
  const children = node.children?.map((c, i) => <Node key={c.uid ?? i} node={c} />);
  const attrs = node.attrs ?? {};
  switch (node.type) {
    case "p":
      return <p>{children}</p>;
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6": {
      const Tag = node.type;
      return <Tag>{children}</Tag>;
    }
    case "ul":
      return <ul className="list-disc pl-6">{children}</ul>;
    case "ol":
      return <ol className="list-decimal pl-6">{children}</ol>;
    case "li":
      return <li>{children}</li>;
    case "blockquote":
      return <blockquote className="border-l-4 pl-4 italic">{children}</blockquote>;
    case "code":
      return (
        <pre className="overflow-x-auto rounded bg-gray-100 p-4 text-sm">
          <code>{children}</code>
        </pre>
      );
    case "hr":
      return <hr />;
    case "a":
      return <a href={String(attrs.url ?? attrs.href ?? "#")} className="underline">{children}</a>;
    case "reference":
      // Embedded image: alt text comes from the image settings in the editor.
      if (attrs.type === "asset" && attrs["asset-link"]) {
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={String(attrs["asset-link"])} alt={String(attrs["asset-alt"] ?? attrs.alt ?? "")} className="h-auto max-w-full" />;
      }
      return null;
    default:
      return <>{children}</>;
  }
}

export default function RichText({ doc, cslp, className = "" }: { doc?: RteNode; cslp?: CSLPAttribute; className?: string }) {
  if (!doc?.children?.length) return null;
  return (
    <div className={`space-y-4 ${className}`} {...cslp}>
      {doc.children.map((c, i) => (
        <Node key={c.uid ?? i} node={c} />
      ))}
    </div>
  );
}
