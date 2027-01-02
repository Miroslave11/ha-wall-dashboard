// Webová část aplikace pro Android → dist-mobile/. APK je veřejné ke stažení, proto se z public/ bere
// jen demo config.json: soukromý config.local.json (adresa, entity, token) se do něj nesmí dostat.
import { copyFileSync, readdirSync, renameSync } from "node:fs";
import { build } from "vite";

const OUT = "dist-mobile";
await build({ mode: "android", build: { outDir: OUT, emptyOutDir: true } });
renameSync(`${OUT}/mobil.html`, `${OUT}/index.html`);
copyFileSync("public/config.json", `${OUT}/config.json`);

const extra = readdirSync(OUT).filter((f) => !["assets", "config.json", "index.html"].includes(f));
if (extra.length) throw new Error(`V ${OUT} je nečekaný soubor: ${extra.join(", ")}`);
