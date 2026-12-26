import type { Metadata } from "next";
import { Chivo_Mono } from "next/font/google";
import "./globals.css";

const chivo = Chivo_Mono({ subsets: ["latin"], weight: ["400", "500", "800"], variable: "--font-chivo" });

export const metadata: Metadata = {
  title: { default: "Serial: queue desk", template: "%s | Serial" },
  description: "One fair queue for walk-ins and appointments, with waiting times customers can check on their phone.",
  robots: { index: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={chivo.variable}>
      <body>{children}</body>
    </html>
  );
}
