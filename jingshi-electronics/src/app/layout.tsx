import type { Metadata } from "next";
import { company } from "@/data/company";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${company.shortName}｜${company.tagline}`,
    template: `%s｜${company.shortName}`,
  },
  description: company.description,
  keywords: [
    "晶世电子",
    "东莞电子元器件",
    "电阻电容电感",
    "MOS",
    "IC集成电路",
    "电源管理芯片",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full">
      <body className="flex min-h-full flex-col antialiased">{children}</body>
    </html>
  );
}
