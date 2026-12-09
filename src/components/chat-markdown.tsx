"use client";

import { Children, isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

function extractPlainText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractPlainText).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractPlainText(node.props.children);
  }
  return Children.toArray(node).map(extractPlainText).join("");
}

/**
 * Normalizes CJK punctuation adjacent to bold delimiters so CommonMark
 * reliably parses `**小标题：**正文` and trims accidental whitespace inside `** ... **`.
 */
function normalizeMarkdown(raw: string): string {
  return raw
    .replace(/\*\*[ \t]+([^*\n]+?)[ \t]+\*\*/g, "**$1**")
    .replace(
      /\*\*([^*\n]+?[：:，,。！？!?）】」》”])\*\*(?=[^\s*，。、；：！？）》」”])/g,
      "**$1** "
    );
}

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h1 className="mt-4 mb-2 border-b border-border/60 pb-1.5 font-serif text-[16px] font-semibold tracking-tight text-foreground first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-4 mb-2 border-b border-border/60 pb-1.5 font-serif text-[16px] font-semibold tracking-tight text-foreground first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-3.5 mb-1.5 font-serif text-[14.5px] font-semibold text-foreground first:mt-0">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-2.5 mb-1 text-[13.5px] font-semibold text-foreground first:mt-0">
      {children}
    </h4>
  ),
  p: ({ children }) => (
    <p className="my-2 text-[13.5px] leading-[1.7] text-foreground/90 first:mt-0 last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="my-2 space-y-1.5 pl-4 text-[13.5px] leading-[1.65] text-foreground/90 list-disc marker:text-brand/80">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 space-y-1.5 pl-4 text-[13.5px] leading-[1.65] text-foreground/90 list-decimal marker:font-mono marker:text-xs marker:text-muted-foreground">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-0.5 [&>p]:my-1">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 rounded-r-xl border-l-2 border-brand bg-brand-soft/35 px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground/90 [&>p]:my-1 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-xl border border-border/80 bg-background/60">
      <table className="w-full border-collapse text-xs tabular-nums">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-border/80 bg-secondary/75 text-left text-[11px] font-medium text-muted-foreground">
      {children}
    </thead>
  ),
  tbody: ({ children }) => (
    <tbody className="divide-y divide-border/50">{children}</tbody>
  ),
  tr: ({ children }) => (
    <tr className="transition-colors even:bg-secondary/25">{children}</tr>
  ),
  th: ({ children }) => (
    <th className="px-3 py-2 font-medium whitespace-nowrap">{children}</th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2 align-top text-foreground/90">{children}</td>
  ),
  strong: ({ children }) => {
    const text = extractPlainText(children);
    const hasCurrency = text.includes("¥");
    return (
      <strong
        className={
          hasCurrency
            ? "font-semibold text-brand-deep tabular-nums"
            : "font-semibold text-foreground"
        }
      >
        {children}
      </strong>
    );
  },
  hr: () => <hr className="my-3.5 border-border/70" />,
  pre: ({ children }) => (
    <pre className="my-2.5 overflow-x-auto rounded-xl border border-border/80 bg-[#141413] p-3 font-mono text-xs leading-relaxed text-[#FAF9F5] [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-inherit">
      {children}
    </pre>
  ),
  code: ({ children }) => (
    <code className="rounded bg-secondary/80 px-1.5 py-0.5 font-mono text-[12px] text-foreground">
      {children}
    </code>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-brand-deep underline underline-offset-2 hover:text-brand"
    >
      {children}
    </a>
  ),
};

export function ChatMarkdown({ content }: { content: string }) {
  const normalized = normalizeMarkdown(content);
  return (
    <div className="min-w-0 break-words [overflow-wrap:anywhere]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
