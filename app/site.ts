// Build settings, fixed at build time by vite.config.ts.
declare const __SITE_URL__: string;
declare const __NOINDEX__: boolean;
// Where the site will finally live (canonical links, sitemap, structured data).
export const SITE_URL: string = __SITE_URL__;
// true on the test copy and on any preview, so search engines don't index it.
export const NOINDEX: boolean = __NOINDEX__;
// Whether visits, plays and link clicks are counted: only at the site's own address, so a copy of the live build at a
// temporary address (praise-library.pages.dev) sends nothing to Google Analytics or the listening stats.
export const counting = () => !NOINDEX && typeof window !== "undefined" && window.location.host === new URL(SITE_URL).host;
// Where this build's own files are served from (the preview's address until the move, then the same as SITE_URL).
declare const __ASSET_URL__: string;
export const ASSET_URL: string = __ASSET_URL__;
// Who serves the site's files, for the Privacy page. Set HOSTING in the publishing workflow when the host changes.
declare const __HOSTING__: string;
export const HOSTING: string = __HOSTING__;
// The GitHub repository this build came from ("owner/name"; GitHub sets it), for "Edit Home text".
declare const __REPO__: string;
export const REPO: string = __REPO__;
