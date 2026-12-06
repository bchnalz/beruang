import { initials } from "@/lib/format";

const tones = ["bg-lavender text-ink", "bg-dust text-ink", "bg-sage/50 text-ink", "bg-apricot/45 text-ink"];

function toneFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return tones[Math.abs(h) % tones.length];
}

export function Avatar({ id, name, size = 32 }: { id: string; name: string; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${toneFor(id)}`}
    >
      {initials(name) || "?"}
    </span>
  );
}
