import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

export default defineConfig({
  base: process.env.BASE_PATH || "/",
  define: {
    __SITE_URL__: JSON.stringify((process.env.SITE_URL || "https://songs.praiselibrary.com").replace(/\/$/, "")),
    __ASSET_URL__: JSON.stringify((process.env.PREVIEW_URL || process.env.SITE_URL || "https://songs.praiselibrary.com").replace(/\/$/, "")),
    __NOINDEX__: JSON.stringify(process.env.NOINDEX === "1"),
    __HOSTING__: JSON.stringify(process.env.HOSTING || "GitHub Pages"),
    __REPO__: JSON.stringify(process.env.GITHUB_REPOSITORY || "PraiseLibrary/praiselibrary-test"),
  },
  plugins: [reactRouter()],
});
