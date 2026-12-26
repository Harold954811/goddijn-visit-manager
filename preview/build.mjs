// node preview/build.mjs -> preview/dist/guest-page-preview.html (one self-contained file)
import { build } from "vite"; import react from "@vitejs/plugin-react"; import { mkdirSync, writeFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
const { output } = await build({ root, configFile: false, logLevel: "warn", plugins: [react()], build: { write: false, assetsInlineLimit: 1e8 } });
const js = output.find((o) => o.type === "chunk").code.replaceAll("</script", "<\\/script");
const css = output.filter((o) => o.fileName.endsWith(".css")).map((o) => o.source).join("\n");
mkdirSync(`${root}dist`, { recursive: true });
writeFileSync(`${root}dist/guest-page-preview.html`, `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Guest page preview</title><style>${css}</style></head><body><div id="root"></div><script type="module">${js}</script></body></html>`);
