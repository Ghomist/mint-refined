import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Renders the tiny markup used by help texts in the i18n files:
 * blocks separated by a blank line; a block whose lines start with "- " is a
 * bullet list, "1. " a numbered list; inline `code` and **bold**.
 */
export default function Prose({ text, className }: { text: string; className?: string }) {
  const blocks = text.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  return (
    <div className={cn("flex flex-col gap-2.5 text-sm leading-relaxed text-foreground/90", className)}>
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every(l => /^- /.test(l)))
          return (
            <ul key={i} className="flex list-disc flex-col gap-1 pl-5 marker:text-muted-foreground">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.slice(2))}</li>
              ))}
            </ul>
          );
        if (lines.every(l => /^\d+\. /.test(l)))
          return (
            <ol key={i} className="flex list-decimal flex-col gap-1 pl-5 marker:text-muted-foreground">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\d+\. /, ""))}</li>
              ))}
            </ol>
          );
        return <p key={i}>{inline(lines.join(" "))}</p>;
      })}
    </div>
  );
}

function inline(s: string): ReactNode {
  return s.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`"))
      return (
        <code key={i} className="selectable rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    if (part.startsWith("**") && part.endsWith("**"))
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    return <Fragment key={i}>{part}</Fragment>;
  });
}
