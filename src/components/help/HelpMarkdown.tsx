import Link from "next/link";
import type { ReactNode } from "react";

/** Inline: **bold**, `code`, [text](url). Our own content only, so no HTML is accepted. */
function inline(text: string, key = 0): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[1]) out.push(<strong key={k}>{m[1]}</strong>);
    else if (m[2])
      out.push(
        <code key={k} className="rounded bg-slate-100 px-1 py-0.5 text-[0.9em]">
          {m[2]}
        </code>,
      );
    else if (m[3]) {
      const href = m[4];
      out.push(
        href.startsWith("/") ? (
          <Link key={k} href={href} className="text-indigo-600 hover:underline">
            {m[3]}
          </Link>
        ) : (
          <a key={k} href={href} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
            {m[3]}
          </a>
        ),
      );
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Renders the help centre's light Markdown: ## headings, - bullets, 1. steps, > tips, paragraphs. */
export default function HelpMarkdown({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  const lines = source.trim().split("\n");
  let i = 0;
  let n = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }
    const k = n++;
    if (line.startsWith("## ")) {
      blocks.push(
        <h2 key={k} className="mt-6 text-lg font-semibold text-slate-900">
          {inline(line.slice(3), k)}
        </h2>,
      );
      i++;
    } else if (/^- /.test(line) || /^\d+\. /.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\d+\. /.test(lines[i].trim()) : /^- /.test(lines[i].trim()))) {
        items.push(lines[i].trim().replace(ordered ? /^\d+\. / : /^- /, ""));
        i++;
      }
      const cls = "mt-3 space-y-1.5 pl-6 text-slate-700";
      const lis = items.map((t, j) => <li key={j}>{inline(t, k * 100 + j)}</li>);
      blocks.push(
        ordered ? (
          <ol key={k} className={`${cls} list-decimal`}>
            {lis}
          </ol>
        ) : (
          <ul key={k} className={`${cls} list-disc`}>
            {lis}
          </ul>
        ),
      );
    } else if (line.startsWith("> ")) {
      blocks.push(
        <p key={k} className="mt-4 rounded-md border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          {inline(line.slice(2), k)}
        </p>,
      );
      i++;
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(## |- |\d+\. |> )/.test(lines[i].trim())) {
        para.push(lines[i].trim());
        i++;
      }
      blocks.push(
        <p key={k} className="mt-3 text-slate-700">
          {inline(para.join(" "), k)}
        </p>,
      );
    }
  }
  return <div className="leading-relaxed [&>*:first-child]:mt-0">{blocks}</div>;
}
