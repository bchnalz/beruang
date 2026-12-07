/** Minimal RFC 4180 CSV: quotes, escaped quotes, commas or semicolons (Excel in id-ID uses ";"). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((v) => v.trim())).filter((r) => r.some(Boolean));
}

export function toCsv(rows: (string | number | null | undefined)[][]) {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const s = v == null ? "" : String(v);
          return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\r\n");
}

export interface ImportRow {
  username: string;
  name: string;
  email: string | null;
  role: "admin" | "user";
}

const HEADER = {
  username: ["username", "user", "login", "nama pengguna"],
  name: ["nama", "name", "nama lengkap", "full name"],
  email: ["email", "e-mail", "surel"],
  role: ["peran", "role"],
};

/**
 * Columns: username, nama, email (optional), peran (optional: admin/user).
 * A header row is detected by its names; without one, that order is assumed.
 */
export function parseUserImport(text: string): ImportRow[] {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.toLowerCase());
  const find = (names: string[]) => head.findIndex((h) => names.includes(h));
  const hasHeader = find(HEADER.username) >= 0 || find(HEADER.name) >= 0;
  const idx = hasHeader
    ? { username: find(HEADER.username), name: find(HEADER.name), email: find(HEADER.email), role: find(HEADER.role) }
    : { username: 0, name: 1, email: 2, role: 3 };
  return rows.slice(hasHeader ? 1 : 0).map((r) => {
    const role = (r[idx.role] ?? "").toLowerCase();
    return {
      username: (r[idx.username] ?? "").toLowerCase(),
      name: r[idx.name] ?? "",
      email: (idx.email >= 0 && r[idx.email]) || null,
      role: role === "admin" ? "admin" : "user",
    };
  });
}

export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob(["﻿" + text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
