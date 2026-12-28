import type { Config } from "@react-router/dev/config";

// Static site: every page is pre-rendered to an HTML file at build time from data/cache
// (downloaded from Supabase by scripts/fetch-data.mjs), so search engines and visitors
// with JavaScript off get the full content. After the first page, navigation happens in the
// browser, which keeps the player playing.
export default {
  ssr: false,
  // BASE_PATH is "/praiselibrary-test/" on the test copy (the repository's name); "/" on a real domain.
  basename: process.env.BASE_PATH || "/",
  async prerender() {
    const { allPaths } = await import("./app/data/db.server");
    return allPaths();
  },
} satisfies Config;
