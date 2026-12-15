import type { Metadata } from "next";
import { Poppins, Montserrat } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  title: "NeuroPace — Cognitive Load Heatmap & Adaptive Lecture Engine",
  description:
    "Real-time client-side facial landmark cognitive load tracking, adaptive visual analogies, and instructor confusion heatmaps.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${montserrat.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#0B0F17] text-[#F9FAFB] font-body selection:bg-[#3B82F6]/30 selection:text-white flex flex-col">
        {children}
      </body>
    </html>
  );
}
