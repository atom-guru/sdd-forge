import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SDD Forge",
  description: "Write a SOC 2 system description that holds together.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
