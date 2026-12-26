import type { Metadata } from "next";
import { Chivo, Chivo_Mono } from "next/font/google";
import "./globals.css";

const chivo = Chivo({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-chivo" });
const chivoMono = Chivo_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-chivo-mono" });

export const metadata: Metadata = {
  title: { default: "Serial: queue desk", template: "%s | Serial" },
  description: "One fair queue for walk-ins and appointments, with waiting times customers can check on their phone.",
  robots: { index: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${chivo.variable} ${chivoMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
