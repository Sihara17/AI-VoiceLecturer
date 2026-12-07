import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "AI Voice Lecturer", description: "Studio produksi materi pembelajaran maritim" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="id"><body>{children}</body></html>; }
