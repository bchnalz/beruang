export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0).replace(".", ",")} ${units[i]}`;
}

const timeFmt = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });

export const formatTime = (iso: string) => timeFmt.format(new Date(iso));

export function formatDay(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Hari ini";
  if (d.toDateString() === yesterday.toDateString()) return "Kemarin";
  return dayFmt.format(d);
}

export function formatShortDate(iso: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? formatTime(iso) : shortFmt.format(d);
}

export type FileKind = "image" | "video" | "audio" | "pdf" | "doc" | "sheet" | "archive" | "other";

export function fileKind(contentType: string, name: string): FileKind {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (contentType.startsWith("image/") && !contentType.includes("svg")) return "image";
  if (contentType.startsWith("video/")) return "video";
  if (contentType.startsWith("audio/")) return "audio";
  if (contentType === "application/pdf" || ext === "pdf") return "pdf";
  if (["xls", "xlsx", "csv", "ods"].includes(ext)) return "sheet";
  if (["doc", "docx", "odt", "rtf", "txt", "md", "ppt", "pptx"].includes(ext)) return "doc";
  if (["zip", "rar", "7z", "tar", "gz", "tgz"].includes(ext)) return "archive";
  return "other";
}

export const FILE_KIND_LABEL: Record<FileKind, string> = {
  image: "Gambar",
  video: "Video",
  audio: "Audio",
  pdf: "PDF",
  doc: "Dokumen",
  sheet: "Spreadsheet",
  archive: "Arsip",
  other: "Lainnya",
};

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

/**
 * Types safe to open in the browser tab: they cannot run script. HTML, SVG
 * and anything else always download.
 */
export function canPreviewInline(contentType: string) {
  const t = contentType.toLowerCase().split(";")[0].trim();
  if (t.startsWith("image/")) return !t.includes("svg");
  return t.startsWith("video/") || t.startsWith("audio/") || t === "application/pdf" || t === "text/plain";
}
