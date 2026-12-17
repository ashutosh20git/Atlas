import type { Metadata, Viewport } from "next";
import { Source_Code_Pro, Source_Sans_3 } from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { site } from "@/config/site";
import { visibleSubjects } from "@/lib/content";
import "./globals.css";

const sans = Source_Sans_3({ variable: "--font-source-sans", subsets: ["latin"], weight: ["400", "600"] });
const mono = Source_Code_Pro({ variable: "--font-source-code", subsets: ["latin"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: { default: `${site.name}: Semester 6 practicals`, template: `%s | ${site.name}` },
  description: "Practical preparation for TY E&TC Semester 6 at PICT: lab manuals, simulations, quizzes and viva questions.",
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  const subjects = visibleSubjects().map((s) => ({ slug: s.slug, name: s.name, subtitle: s.menuSubtitle }));
  return (
    <html lang="en-IN" className={`${sans.variable} ${mono.variable} antialiased`}>
      <body>
        <AppShell subjects={subjects}>{children}</AppShell>
      </body>
    </html>
  );
}
