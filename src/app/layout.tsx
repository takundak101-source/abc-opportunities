import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import EzoicRouteHandler from "@/components/EzoicRouteHandler";
import { SITE_CONFIG } from "@/lib/site";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.url),
  title: {
    default: `${SITE_CONFIG.name} – Global Jobs, Zimbabwe Vacancies, Fellowships & Scholarships`,
    template: `%s – ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.description,
  keywords: [
    "ABC Opportunities",
    "remote jobs",
    "Zimbabwe jobs",
    "fellowships",
    "scholarships",
    "internships",
    "global opportunities",
    "career advice",
  ],
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_CONFIG.url,
    siteName: SITE_CONFIG.name,
    title: `${SITE_CONFIG.name} – Global Jobs, Zimbabwe Vacancies, Fellowships & Scholarships`,
    description: SITE_CONFIG.description,
    images: [
      {
        url: "/icon-512.png",
        width: 512,
        height: 512,
        alt: SITE_CONFIG.name,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_CONFIG.name} – Global Jobs, Zimbabwe Vacancies, Fellowships & Scholarships`,
    description: SITE_CONFIG.description,
    images: ["/icon-512.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        {/* Prevent flash of wrong theme on page load */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('abc_theme');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();",
          }}
        />
        {/* Site Verification */}
        <meta
          name="ezoic-site-verification"
          content={SITE_CONFIG.ezoicVerification}
        />
        <meta
          name="google-adsense-account"
          content={SITE_CONFIG.adsenseClient}
        />

        {/* Ezoic Privacy / CMP Scripts (Must load before sa.min.js) */}
        <Script
          id="ezoic-cmp-1"
          src="https://cmp.gatekeeperconsent.com/min.js"
          strategy="beforeInteractive"
          data-cfasync="false"
        />
        <Script
          id="ezoic-cmp-2"
          src="https://the.gatekeeperconsent.com/cmp.min.js"
          strategy="beforeInteractive"
          data-cfasync="false"
        />

        {/* Ezoic Standalone Header Script & Analytics */}
        <script async src="//www.ezojs.com/ezoic/sa.min.js" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.ezstandalone = window.ezstandalone || {}; window.ezstandalone.cmd = window.ezstandalone.cmd || [];",
          }}
        />
        <script async src="//ezoicanalytics.com/analytics.js" />

        {/* Google AdSense */}
        <Script
          id="adsense-init"
          async
          strategy="afterInteractive"
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE_CONFIG.adsenseClient}`}
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-screen flex flex-col antialiased">
        <EzoicRouteHandler />
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />

        {/* Infolinks Ads */}
        <Script
          id="infolinks-config"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: "var infolinks_pid = 3450218; var infolinks_wsid = 0;",
          }}
        />
        <Script
          id="infolinks-main"
          strategy="afterInteractive"
          src="https://resources.infolinks.com/js/infolinks_main.js"
        />
      </body>
    </html>
  );
}
