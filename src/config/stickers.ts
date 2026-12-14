import data from "./stickers.generated.json";

export interface Sticker {
  id: string; // "<pack>/<name>"
  src: string;
  label: string;
}
export interface StickerPack {
  id: string;
  name: string;
  stickers: Sticker[];
}

export const STICKER_PACKS: StickerPack[] = data.packs;

const byId = new Map(STICKER_PACKS.flatMap((p) => p.stickers.map((s) => [s.id, s] as const)));

// Retired sticker ids still used by old messages, mapped to their replacement.
const aliases: Record<string, string> = data.aliases ?? {};

export const getSticker = (id: string) => byId.get(id) ?? byId.get(aliases[id]) ?? null;
