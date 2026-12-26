// node preview/build.mjs -> preview/dist/guests-preview.html, one file that needs nothing else
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";
import { ENV } from "./world.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const { output } = await build({
  root, configFile: false, logLevel: "warn",
  plugins: [
    { name: "stand-in-sign-in", enforce: "pre", resolveId: (id) => (id.endsWith("/supabaseClient") ? `${root}supabaseClient.js` : null) },
    react(),
  ],
  define: { "process.env": JSON.stringify(ENV) },
  build: { write: false, assetsInlineLimit: 1e8, modulePreload: false },
});
const js = output.find((o) => o.type === "chunk").code.replaceAll("</script", "<\\/script");
const css = output.filter((o) => o.fileName.endsWith(".css")).map((o) => o.source).join("\n");
rmSync(`${root}dist`, { recursive: true, force: true });
mkdirSync(`${root}dist`);
writeFileSync(`${root}dist/guests-preview.html`, `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Guests preview</title><style>${css}</style></head><body><div id="root"></div><script type="module">${js}</script></body></html>`);
