import { Link, useLoaderData } from "react-router";
import { db } from "../data/db.server";
import { seo } from "../lib/seo";
import { aboutText } from "../lib/aboutText.server";
import { hostOf, keyOfHost, keyOfName } from "../lib/sources";
import { NOINDEX } from "../site";
import { EditText } from "../components/EditText";
import { SourceIcon } from "../components/SourceIcon";

// All the wording on this page is in content/about.txt.
export function loader() {
  const about = aboutText({ songs: db().songs.length });
  return { ...about, sources: about.sources.map((s) => ({ ...s, icon: keyOfName(s.name) || (s.url ? keyOfHost(hostOf(s.url)) : "") })) };
}

export function meta() {
  return seo({
    title: "About Praise Library",
    description: "Why Praise Library exists, the principles it follows, what is coming next, and the sites whose resources it links to.",
    path: "/about/",
  });
}

const STATUS: Record<string, string> = { next: "Next up", later: "Later", exploring: "Exploring" };

export default function About() {
  const { text, principles, roadmap, sources, problems } = useLoaderData<typeof loader>();
  return (
    <article className="about">
      <EditText file="about.txt" name="About" className="aboutedit" />
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Praise Library</Link> › <span aria-current="page">About</span></nav>
      {NOINDEX && problems.length > 0 && (
        <p><strong>Not understood in about.txt, so not shown:</strong> {problems.join("; ")}</p>
      )}
      <h1>{text.Title}</h1>
      {text.Verse && (
        <blockquote className="verse">
          {text.Verse}
          {text["Verse reference"] && <cite>{text["Verse reference"]}</cite>}
        </blockquote>
      )}
      {text.Introduction && <p className="lead">{text.Introduction}</p>}

      {principles.length > 0 && (
        <section>
          {text["Principles title"] && <h2 className="label">{text["Principles title"]}</h2>}
          <ul className="principles">
            {principles.map((p, i) => <li key={i}><strong>{p.title}</strong> {p.body}</li>)}
          </ul>
        </section>
      )}

      {roadmap.length > 0 && (
        <section>
          {text["Roadmap title"] && <h2 className="label">{text["Roadmap title"]}</h2>}
          <ol className="timeline">
            {roadmap.map((r, i) =>
              r.status === "phase" ? (
                <li key={i} className="phase"><span className="phase-name">{r.when}</span> <strong>{r.title}</strong>{r.body && <p className="muted">{r.body}</p>}</li>
              ) : (
                <li key={i} className={`step st-${r.status}`}>
                  <span className="when">{r.status === "done" ? r.when : STATUS[r.status]}</span>
                  <span><strong>{r.title}</strong>{r.body && <span className="muted"> {r.body}</span>}</span>
                </li>
              ),
            )}
          </ol>
        </section>
      )}

      {sources.length > 0 && (
        <section>
          {text["Sources title"] && <h2 className="label">{text["Sources title"]}</h2>}
          {text["Sources introduction"] && <p className="muted">{text["Sources introduction"]}</p>}
          <ul className="songlist">
            {sources.map((s, i) => (
              <li key={i} className="songrow">
                <SourceIcon k={s.icon} size={24} />
                <span className="songrow-text">
                  {s.url ? <a href={s.url} target="_blank" rel="noopener" className="songrow-title">{s.name}</a> : <span className="songrow-title">{s.name}</span>}
                  <span className="songrow-sub">{[s.subtitle, s.body].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
