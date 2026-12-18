import Link from "next/link";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { isInternal } from "@/features/chatbot/lib/links";
import { cn } from "@/lib/utils";

/**
 * An article body, rendered as Markdown with GitHub tables and task lists.
 *
 * Staff write it, and the portal shows it to anyone, so raw HTML is never
 * rendered (`skipHtml`). Links to this site stay in the tab; other http(s)
 * links open in a new one; anything else (javascript:, data:) is plain text.
 * Images show as a link to the picture rather than loading it, so an article
 * can't make every reader's browser call out to another server.
 */
const isWebLink = (href: string | undefined): href is string =>
  !!href && /^https?:\/\//i.test(href);

const components: Components = {
  h1: ({ children }) => (
    <h2 className="mt-8 mb-3 text-xl font-semibold tracking-tight text-foreground first:mt-0">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h2 className="mt-8 mb-3 text-xl font-semibold tracking-tight text-foreground first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-6 mb-2 text-base font-semibold text-foreground first:mt-0">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-5 mb-2 text-sm font-semibold text-foreground first:mt-0">
      {children}
    </h4>
  ),
  p: ({ children }) => (
    <p className="my-3 leading-[1.7] first:mt-0 last:mb-0">{children}</p>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  ul: ({ children }) => (
    <ul className="my-3 list-disc space-y-1.5 pl-6 marker:text-muted-foreground">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-3 list-decimal space-y-1.5 pl-6 marker:text-muted-foreground">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-1 leading-[1.7]">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-4 border-l-4 border-brand-accent/40 bg-muted/40 py-2 pr-3 pl-4 text-foreground/90">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-6 border-border" />,
  code: ({ children, className }) => (
    <code
      className={cn(
        "rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground",
        className,
      )}
    >
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="my-4 overflow-x-auto rounded-lg border bg-muted/60 p-4 text-sm [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto rounded-lg border">
      <table className="w-full text-left text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b bg-muted/50 px-3 py-2 font-semibold text-foreground">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b px-3 py-2 align-top last:border-b-0">{children}</td>
  ),
  a: ({ href, children }) => {
    if (isInternal(href)) {
      return (
        <Link
          href={href}
          className="font-medium text-brand-ink underline underline-offset-2"
        >
          {children}
        </Link>
      );
    }

    if (isWebLink(href)) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="font-medium text-brand-ink underline underline-offset-2"
        >
          {children}
        </a>
      );
    }

    return <span>{children}</span>;
  },
  img: ({ src, alt }) =>
    typeof src === "string" && isWebLink(src) ? (
      <a
        href={src}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="font-medium text-brand-ink underline underline-offset-2"
      >
        {alt || "Picture"}
      </a>
    ) : (
      <span>{alt}</span>
    ),
};

export function ArticleMarkdown({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <div className={cn("text-[15px] text-foreground/90", className)}>
      <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
        {children}
      </Markdown>
    </div>
  );
}
