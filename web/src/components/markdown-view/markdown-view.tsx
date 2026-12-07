"use client";

import { isValidElement, useEffect, useId, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import type { FC, ReactNode } from "react";

interface MarkdownViewProps {
  source: string;
}

const Mermaid: FC<{ code: string }> = ({ code }) => {
  const rawId = useId();
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({ startOnLoad: false, theme: "dark", securityLevel: "strict" });
        const rendered = await mermaid.render(`m${rawId.replace(/[^a-zA-Z0-9]/g, "")}`, code);
        if (alive) setSvg(rendered.svg);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [code, rawId]);

  if (error) {
    return <pre className="mermaid-error">{error}</pre>;
  }
  if (!svg) {
    return <pre className="md-code">{code}</pre>;
  }
  return <div className="mermaid" dangerouslySetInnerHTML={{ __html: svg }} />;
};

export const MarkdownView: FC<MarkdownViewProps> = ({ source }) => (
  <ReactMarkdown
    remarkPlugins={[remarkGfm]}
    components={{
      pre: ({ children }) => {
        const first = Array.isArray(children) ? children[0] : children;
        if (
          isValidElement<{ className?: string; children?: ReactNode }>(first) &&
          typeof first.props.className === "string" &&
          first.props.className.includes("language-mermaid")
        ) {
          return <Mermaid code={String(first.props.children ?? "").trim()} />;
        }
        return <pre className="md-code">{children}</pre>;
      },
    }}
  >
    {source}
  </ReactMarkdown>
);
