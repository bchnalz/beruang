import { initials } from "@/lib/format";

const tones = ["bg-lavender text-night", "bg-dust text-night", "bg-sage text-night", "bg-apricot text-night"];

/** Same person, same colour: the avatar tone and the name colour share an index. */
export function toneIndex(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % tones.length;
}

const toneFor = (id: string) => tones[toneIndex(id)];

/** Name colours matching the avatar tones, each ≥ 5.7:1 on cream. */
export const NAME_TONES = ["text-amethyst-strong", "text-dust-ink", "text-sage-ink", "text-apricot-ink"];
export const nameTone = (id: string) => NAME_TONES[toneIndex(id)];

export type PresenceState = "online" | "idle" | "offline";

export const PRESENCE_LABEL: Record<PresenceState, string> = {
  online: "Online",
  idle: "Tidak aktif sebentar",
  offline: "Offline",
};

/** Initials avatar; with `presence`, a status dot in the corner (online green, idle hollow amber). */
export function Avatar({
  id,
  name,
  size = 32,
  presence,
}: {
  id: string;
  name: string;
  size?: number;
  presence?: PresenceState | null;
}) {
  const dot = Math.max(8, Math.round(size * 0.32));
  return (
    <span aria-hidden className="relative inline-grid shrink-0" style={{ width: size, height: size }}>
      <span
        style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
        className={`grid place-items-center rounded-full font-semibold ${toneFor(id)}`}
      >
        {initials(name) || "?"}
      </span>
      {presence && presence !== "offline" && (
        <span
          title={PRESENCE_LABEL[presence]}
          style={{ width: dot, height: dot }}
          className={`absolute -bottom-px -right-px rounded-full ring-2 ring-[var(--avatar-ring,var(--paper))] ${
            presence === "online" ? "bg-[#3f9a6b]" : "border-2 border-[#c98a2b] bg-[var(--avatar-ring,var(--paper))]"
          }`}
        />
      )}
    </span>
  );
}
