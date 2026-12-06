import { APP_NAME } from "@/config/app";

/**
 * Opening screen, shown for 1.5 s on the first load in a tab session (a
 * reload in the same tab skips it; see the inline script in the layout). Pure CSS so it is
 * visible before JavaScript runs and removes itself without any script.
 * Landscape adaptation of the client's portrait splash.
 */
export function Splash() {
  return (
    <div className="splash" role="status" aria-label={`Memuat ${APP_NAME}`}>
      <div className="splash-inner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/beruang-720.webp"
          alt=""
          width={360}
          height={360}
          className="splash-bear"
          fetchPriority="high"
        />
        <div className="splash-copy">
          <p className="splash-word">{APP_NAME.toUpperCase()}</p>
          <p className="splash-tag">Kirim &ldquo;Berkas Antar Ruang&rdquo;</p>
          <div className="splash-bar" aria-hidden>
            <span />
          </div>
        </div>
      </div>
    </div>
  );
}
