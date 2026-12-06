// Scans public/stickers/<pack>/ and writes src/config/stickers.generated.json.
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, extname, basename } from "node:path";

const root = join(process.cwd(), "public", "stickers");
const exts = new Set([".webp", ".png", ".gif", ".svg", ".jpg", ".jpeg"]);
const packs = [];

for (const dir of readdirSync(root).sort()) {
  const full = join(root, dir);
  if (!statSync(full).isDirectory()) continue;
  const metaPath = join(full, "pack.json");
  const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, "utf8")) : {};
  const stickers = readdirSync(full)
    .filter((f) => exts.has(extname(f).toLowerCase()))
    .sort()
    .map((f) => {
      const id = basename(f, extname(f));
      return { id: `${dir}/${id}`, src: `/stickers/${dir}/${f}`, label: id.replace(/[-_]+/g, " ") };
    });
  if (stickers.length) packs.push({ id: dir, name: meta.name ?? dir, order: meta.order ?? 99, stickers });
}

packs.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
const out = join(process.cwd(), "src", "config", "stickers.generated.json");
writeFileSync(out, JSON.stringify({ packs }, null, 2) + "\n");
console.log(`stickers: ${packs.length} paket, ${packs.reduce((n, p) => n + p.stickers.length, 0)} stiker`);
