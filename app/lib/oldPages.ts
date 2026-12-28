// Pages of the old Bubble site that have no page of the same name here, and where each goes now.
// Used in the browser (oldLinks.ts) and by scripts/postbuild.mjs, which also writes them as permanent
// redirects for Cloudflare. Keep this file plain: no imports.
export const OLD_PAGES: Record<string, string> = {
  "/index": "/", // the main page's own name (GitHub Pages serves Home there, so root.tsx corrects the address first)
  "/hymns": "/", // the main page until October 2026
  "/old_index": "/",
  "/browse": "/songs/",
  "/my-library": "/playlists/",
  "/music-history": "/about/",
  "/donate": "/", // hidden for now; remove this line when the Donate page is switched on in routes.ts
};
