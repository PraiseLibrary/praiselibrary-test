// "We'd love to hear from you": the contact card at the foot of every page, with the wording of the old Bubble site.
// The emails open ready to fill in; "Contribute a resource" names the page the visitor is on.
import { useState } from "react";
import { useLocation } from "react-router";
import { CONTACT } from "../config";
import { SITE_URL } from "../site";
import { Icon } from "./Icons";

const mail = (subject: string, body: string) => `mailto:${CONTACT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, "\r\n"))}`;

// Who to ask about using a song. Add a row when a book is added.
const OWNERS: { what: string; who: string; links?: [string, string][]; note?: string }[] = [
  { what: "Purple, Orange and Blue Worship Books", who: "The Worship Book committee", links: [["Copyright FAQs", "https://www.theworshipbook.com/copyright-faqs.html"], ["Contact the committee", "https://www.theworshipbook.com/contact.html"]] },
  { what: "Green Hymn Book (Christadelphian Hymn Book)", who: "The Christadelphian, Birmingham", links: [["Contact The Christadelphian", "https://thechristadelphian.com/contact-us/"]] },
  { what: "Praise the Lord", who: "The Hoddesdon Committee", links: [["Contact Hoddesdon", "https://www.hoddesdon.info/contact-us/"]] },
  { what: "Recordings, videos and sheet music", who: "The artist, channel or website that published it", note: "Open the link from the song’s page and use the contact details there." },
];

export function ContactCard() {
  const path = useLocation().pathname.replace(/\/*$/, "/");
  const [open, setOpen] = useState(false);
  const [copy, setCopy] = useState("Copy address");
  const said = (text: string) => { setCopy(text); setTimeout(() => setCopy("Copy address"), 2000); };
  return (
    <section className="contact" aria-labelledby="contact-title">
      <div className="contact-in">
        <div>
          <h2 id="contact-title">We’d love to hear from you</h2>
          <p>
            Praise Library is looked after by volunteers. Email us a new quote, a correction or a resource we’re missing, or an idea
            for the site. On a song’s page, “Contribute a resource” adds a link to that song for you.
          </p>
        </div>
        <div className="contact-acts">
          <p className="contact-email">
            <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
            <button type="button" className="btn plain" onClick={() => {
              (navigator.clipboard ? navigator.clipboard.writeText(CONTACT) : Promise.reject()).then(() => said("Copied"), () => said("Couldn’t copy"));
            }}><span aria-live="polite">{copy}</span></button>
          </p>
          <p className="contact-btns">
            <a className="btn" href={mail(path.startsWith("/song/") ? "Suggestion for a song" : "Suggestion for Praise Library", `Page: ${SITE_URL}${path}\n\nWhat would you like to add or fix? A new quote, a correction or a resource (please include a link if you have one).\n\n`)}>Contribute a resource</a>
            <a className="btn" href={mail("Feature idea for Praise Library", "What would you like the site to do?\n\n")}>Suggest a feature</a>
            <button type="button" className="btn" aria-expanded={open} aria-controls="contact-rights" onClick={() => setOpen(!open)}>Copyright and permissions <Icon name="down" size={16} width={2.4} /></button>
          </p>
        </div>
      </div>
      <div id="contact-rights" className="contact-rights" hidden={!open}>
        <h3>Ask the song’s owner</h3>
        <p>
          Praise Library doesn’t host songs, lyrics or recordings. It links to them where their owners have published them, so
          permission to copy, project, perform or record a song comes from its owner, not from us.
        </p>
        <ul>
          {OWNERS.map((o) => (
            <li key={o.what}>
              <span>{o.what}</span>
              <strong>{o.who}</strong>
              {o.links && <span className="contact-links">{o.links.map(([label, url]) => <a key={url} href={url} target="_blank" rel="noopener">{label}</a>)}</span>}
              {o.note && <span>{o.note}</span>}
            </li>
          ))}
        </ul>
        <p>
          Own a song or recording and want its link changed or taken off Praise Library?{" "}
          <a href={mail("Link change or removal request", "Song page or link:\n\nWhat should change?\n\nYour connection to it (composer, performer, publisher ...):\n\n")}>Email us</a> and we’ll sort it out.
        </p>
      </div>
    </section>
  );
}
