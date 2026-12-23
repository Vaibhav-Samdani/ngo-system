import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Maharana Pratap Gau Upchar Kendra, Sanganer",
    template: "%s | Maharana Pratap Gau Upchar Kendra",
  },
  description:
    "Accounting, donation management, and reporting portal for Maharana Pratap Gau Upchar Kendra, Sanganer.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background text-text font-sans antialiased overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}