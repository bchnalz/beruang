import type { Metadata } from "next";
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
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${ui.variable} ${display.variable} h-full`} suppressHydrationWarning>
      <body className="h-full">
        {/* The splash plays once per tab session, not on every reload. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(sessionStorage.getItem('beruang:splash'))document.documentElement.dataset.splashSeen='1';else sessionStorage.setItem('beruang:splash','1')}catch(e){}",
          }}
        />
        <Splash />
        {children}
      </body>
    </html>
  );
}
