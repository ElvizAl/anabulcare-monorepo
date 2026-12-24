import { memo, useEffect, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowUpRight, BookOpen, Check, Copy, Globe } from "lucide-react";
import { toast } from "sonner";
import type { Citation } from "../types/chat.types";

function safeUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url;
  } catch {
    return undefined;
  }
}

// Resolve markers only in prose, leaving code and existing links intact.
type Node = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, string>;
  children?: Node[];
};
function citationLinks(sources: Map<number, Citation>) {
  function visit(node: Node) {
    if (!node.children || ["pre", "code", "a"].includes(node.tagName ?? "")) return;
    node.children = node.children.flatMap((child): Node[] => {
      if (child.tagName === "a") return child.children ?? [];
      if (child.type !== "text" || !child.value) {
        visit(child);
        return [child];
      }
      return child.value.split(/(\[\d+\])/g).map((value, i) => {
        const source = i % 2 ? sources.get(Number(value.slice(1, -1))) : undefined;
        const url = source?.urls.map(safeUrl).find(Boolean);
        if (!source || !url) return { type: "text", value };
        return {
          type: "element",
          tagName: "a",
          properties: {
            href: url.href,
            className: "ac-citation",
            title: source.title,
            ariaLabel: "Sumber " + source.index + ", " + source.title,
            target: "_blank",
            rel: "noopener noreferrer",
          },
          children: [{ type: "text", value: String(source.index) }],
        };
      });
    });
  }
  return () => visit;
}

export const MessageContent = memo(function MessageContent({
  text,
  citations = [],
}: {
  text: string;
  citations?: Citation[];
}) {
  const sources = new Map(citations.map((c) => [c.index, c]));
  const cards = citations.flatMap((c) =>
    c.urls.flatMap((value) => {
      const url = safeUrl(value);
      return url ? [{ url, source: c }] : [];
    }),
  );
  return (
    <>
      <div className="ac-md">
        <Markdown
          skipHtml
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[citationLinks(sources)]}
          components={{
            img: () => null,
          }}
        >
          {text}
        </Markdown>
      </div>
      {cards.length > 0 && (
        <details className="ac-sources">
          <summary>
            <BookOpen size={15} /> Sumber ({cards.length})
          </summary>
          <ul className="ac-reference-grid">
            {cards.map(({ source, url }) => (
              <li key={source.id + url.href}>
                <a href={url.href} target="_blank" rel="noopener noreferrer">
                  <span>
                    <Globe size={13} />
                    {url.hostname}
                    <ArrowUpRight size={14} />
                  </span>
                  <strong>
                    [{source.index}] {source.title}
                  </strong>
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
});

export function CopyMessage({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const label = copied ? "Pesan disalin" : "Salin pesan";
  return (
    <button
      className="ac-icon"
      aria-label={label}
      title={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        } catch {
          toast.error("Tidak bisa menyalin pesan");
        }
      }}
    >
      {copied ? <Check size={15} /> : <Copy size={15} />}
    </button>
  );
}
