import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Lilita_One } from "next/font/google";
import { APP_NAME, APP_TAGLINE } from "@/config/app";
import { Splash } from "@/components/brand/splash";
import "./globals.css";

const ui = Hanken_Grotesk({
  variable: "--font-ui",
  subsets: ["latin"],
});

// Chunky display face for the splash wordmark only; the app UI stays on one sans.
const display = Lilita_One({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
  // Added to an iPhone home screen it opens full screen, like an app. The status bar is
  // translucent, so the page pads itself below it (see globals.css).
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Android Chrome: the keyboard shrinks the page, so the composer stays visible.
  interactiveWidget: "resizes-content",
  themeColor: "#43364f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${ui.variable} ${display.variable} h-full`} suppressHydrationWarning>
      <body className="h-full">
        {/* The splash plays once per tab session, not on every reload. The install offer is kept for the "Pasang" button. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(sessionStorage.getItem('beruang:splash'))document.documentElement.dataset.splashSeen='1';else sessionStorage.setItem('beruang:splash','1')}catch(e){}" +
              "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__beruangInstall=e})",
          }}
        />
        <Splash />
        {children}
      </body>
    </html>
  );
}
