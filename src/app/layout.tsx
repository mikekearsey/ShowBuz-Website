import type { Metadata } from "next";
import { Outfit, Syne } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  display: "swap",
});

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ShowBuz: Diary, deps & invoices for West End & touring musicians",
    template: "%s · ShowBuz",
  },
  description:
    "Every show, every dep, every invoice, all in one diary. ShowBuz is the diary and dep app made for theatre musicians, in the West End and on tour.",
  keywords: [
    "ShowBuz",
    "West End",
    "chair",
    "dep",
    "deputy",
    "musician diary",
  ],
  openGraph: {
    title: "ShowBuz: Diary, deps & invoices for West End & touring musicians",
    description:
      "Every show, every dep, every invoice, all in one diary.",
    type: "website",
    locale: "en_GB",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-GB"
      className={`${outfit.variable} ${syne.variable} antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `history.scrollRestoration="manual";
(function(){
  var html = document.documentElement;
  var hash = location.hash;
  if (hash === "#download" || hash === "#top") {
    history.replaceState(null, "", location.pathname + location.search);
    hash = "";
  }
  html.style.scrollBehavior = "auto";
  function pin(){
    if (!hash) scrollTo(0, 0);
  }
  pin();
  addEventListener("DOMContentLoaded", pin);
  addEventListener("pageshow", pin);
  addEventListener("load", function(){
    pin();
    html.style.scrollBehavior = "";
  });
})();`,
          }}
        />
      </head>
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
