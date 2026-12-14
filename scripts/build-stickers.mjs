// Scans public/stickers/<pack>/ and writes src/config/stickers.generated.json.
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, extname, basename } from "node:path";

const root = join(process.cwd(), "public", "stickers");
const exts = new Set([".webp", ".png", ".gif", ".svg", ".jpg", ".jpeg"]);
const packs = [];
const aliases = {};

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
  // Optional pack.json "stickers": file names (no extension) in picker order; the rest follow A–Z.
  const rank = (s) => {
    const i = (meta.stickers ?? []).indexOf(s.id.slice(dir.length + 1));
    return i < 0 ? Infinity : i;
  };
  stickers.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
  // Optional pack.json "aliases": { "old-name": "new-name" } keeps stickers in old messages showing.
  for (const [from, to] of Object.entries(meta.aliases ?? {})) aliases[`${dir}/${from}`] = `${dir}/${to}`;
  if (stickers.length) packs.push({ id: dir, name: meta.name ?? dir, order: meta.order ?? 99, stickers });
}

packs.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
const out = join(process.cwd(), "src", "config", "stickers.generated.json");
writeFileSync(out, JSON.stringify({ packs, aliases }, null, 2) + "\n");
console.log(`stickers: ${packs.length} paket, ${packs.reduce((n, p) => n + p.stickers.length, 0)} stiker`);
