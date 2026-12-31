import { Link } from "react-router";
import { seo } from "../lib/seo";
import { CONTACT, GTM_ID } from "../config";
import { HOSTING } from "../site";

// Describes what this React site actually does. Review with Josh before cutover (action 28).
export function meta() {
  return seo({ title: "Privacy | Praise Library", description: "What Praise Library stores, what it shares and with whom.", path: "/privacy/" });
}

export default function Privacy() {
  return (
    <article className="prose">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Praise Library</Link> › <span aria-current="page">Privacy</span></nav>
      <h1>Privacy</h1>
      <p className="muted small">Last updated January 2027.</p>
      <p>Praise Library is free to use without an account. We collect as little as we can.</p>

      <h2>What stays on your device</h2>
      <ul>
        <li><strong>Playlists, recently viewed songs and your chosen Bible version</strong> are saved in your browser only. We never see them. Clearing your browser data removes them.</li>
        <li><strong>Offline copies.</strong> If you install the site or browse it, pages are saved on your device so they open with a weak signal.</li>
        {GTM_ID
          ? <li>We use <strong>Google Analytics</strong> (through Google Tag Manager) to count visits to each page and which features are used. It sets cookies in your browser. We don't use advertising cookies or show ads.</li>
          : <li>We don't use advertising or tracking cookies.</li>}
      </ul>

      <h2>What we record</h2>
      <ul>
        <li>When a recording is played or a resource link is opened, we record the song, the resource, the time and a random number kept in your browser. This shows which songs are used most, so we can help people find them. It doesn't identify you, and we don't record your IP address with it.</li>
        <li>To keep the site working well, we record how long a page took to appear and any error it ran into, with the page's address, whether it was a phone or a computer, and the kind of connection. This isn't linked to you or to anything else you do here.</li>
        <li>Most searches are also sent to our database to find matching songs, and we don't keep a record of them there.{GTM_ID && " The words you search or filter by also appear in the address of the results page and the All songs page, so Google Analytics receives them with the page visit."}</li>
      </ul>

      <h2>Other services</h2>
      <ul>
        <li><strong>Recordings and videos</strong> play from their own sites (YouTube, Vimeo, Spotify, Apple Music, Bandcamp, SoundCloud, Google Drive and others). When you press play, that site's player loads and its own privacy policy applies.</li>
        <li><strong>Bible text</strong> comes from Bible text providers through our server. They receive the passage requested, not who you are.</li>
        <li><strong>Hosting and data:</strong> the site's pages are served by {HOSTING} and the library is stored with Supabase (in Sydney). Like any website's hosts, these services receive your internet (IP) address when your browser asks them for something.</li>
      </ul>

      <h2>Questions</h2>
      <p>Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a> with any question or request about your data.</p>
    </article>
  );
}
