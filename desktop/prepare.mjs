// Copies the web app into desktop/web, which is what the desktop app shows.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = fileURLToPath(new URL("web", import.meta.url));
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const name of ["index.html", "css", "js", "icons", "fonts"]) cpSync(`${root}/${name}`, `${out}/${name}`, { recursive: true });
