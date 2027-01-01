// Reads content/about.txt (the About page wording Josh edits in GitHub) at build time.
// Lines are "Label: words"; the parts of a list item are separated by "|". File order is page order.
// A line that isn't understood is listed in `problems`: the test copy shows it on the page, and the
// site itself won't publish with one (tests/pages.mjs).
import { readFileSync } from "node:fs";
import { join } from "node:path";

const LABELS = ["Title", "Verse", "Verse reference", "Introduction", "Principles title", "Roadmap title", "Sources title", "Sources introduction"] as const;
type Label = (typeof LABELS)[number];
export type AboutStep = { status: "phase" | "done" | "next" | "later" | "exploring"; when: string; title: string; body: string };

export function aboutText(counts: Record<string, number> = {}) {
  const text = Object.fromEntries(LABELS.map((k) => [k, ""])) as Record<Label, string>;
  const principles: { title: string; body: string }[] = [];
  const roadmap: AboutStep[] = [];
  const sources: { name: string; subtitle: string; body: string; url: string }[] = [];
  const problems: string[] = [];

  readFileSync(join(process.cwd(), "content", "about.txt"), "utf8").split(/\r?\n/).forEach((raw, n) => {
    const line = raw.trim().replace(/\{(\w+)\}/g, (m, name) => (name in counts ? counts[name].toLocaleString("en-AU") : m));
    if (!line || line.startsWith("#")) return;
    const bad = () => problems.push(`Line ${n + 1}: ${line.slice(0, 60)}`);
    const colon = line.indexOf(":");
    if (colon < 0) return bad();
    const label = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    const parts = value.split("|").map((p) => p.trim());
    const rest = (from: number) => parts.slice(from).join(" | ");

    const single = LABELS.find((k) => k.toLowerCase() === label);
    if (single) text[single] = value;
    else if (label === "principle" && parts[0]) principles.push({ title: parts[0], body: rest(1) });
    else if (label === "phase" && parts[1]) roadmap.push({ status: "phase", when: parts[0], title: parts[1], body: rest(2) });
    else if (label === "done" && parts[1]) roadmap.push({ status: "done", when: parts[0], title: parts[1], body: rest(2) });
    else if ((label === "next" || label === "later" || label === "exploring") && parts[0]) roadmap.push({ status: label, when: "", title: parts[0], body: rest(1) });
    else if (label === "source" && parts[0]) {
      const url = /^https?:\/\/\S+$/.test(parts.at(-1)!) ? parts.pop()! : "";
      sources.push({ name: parts[0], subtitle: parts[1] || "", body: rest(2), url });
    } else bad();
  });
  text.Title ||= "About Praise Library";
  return { text, principles, roadmap, sources, problems };
}
