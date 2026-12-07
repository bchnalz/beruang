import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE } from "@/config/app";

/** Lets Beruang be installed as a desktop app (Chrome/Edge: "Install"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_TAGLINE,
    start_url: "/",
    display: "standalone",
    background_color: "#f7f0ea",
    theme_color: "#7a6a8a",
    icons: [{ src: "/icon.png", sizes: "256x256", type: "image/png", purpose: "any" }],
  };
}
