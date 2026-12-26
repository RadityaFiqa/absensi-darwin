import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import PwaRegister from "@/components/PwaRegister";
import InstallPrompt from "@/components/InstallPrompt";

// Kenyal typefaces: Fredoka for headings, labels and buttons; Nunito Sans for body text.
const fredoka = localFont({
  src: "./fonts/Fredoka-Variable.woff2",
  variable: "--font-fredoka",
  weight: "300 700",
  display: "swap",
});

const nunitoSans = localFont({
  src: "./fonts/NunitoSans-Variable.woff2",
  variable: "--font-nunito",
  weight: "200 1000",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Absensi BULOG",
  applicationName: "Absensi BULOG",
  description: "Sistem Presensi Digital Mobile - Perum BULOG Kantor Wilayah Kalimantan Selatan",
  appleWebApp: {
    capable: true,
    title: "Absensi BULOG",
    statusBarStyle: "black",
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#16181f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      data-theme="dark"
      className={`${fredoka.variable} ${nunitoSans.variable} h-full antialiased dark`}
    >
      <body className="min-h-full bg-bg text-ink font-sans flex justify-center items-stretch">
        <PwaRegister />
        <main className="w-full max-w-md bg-bg min-h-screen flex flex-col relative sm:border-x sm:border-outline-soft overflow-y-auto">
          {children}
        </main>
        <InstallPrompt />
      </body>
    </html>
  );
}
