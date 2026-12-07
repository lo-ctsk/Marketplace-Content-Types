import type { Metadata } from "next";
import "./globals.css";

// Each route sets its own title and description from the entry's SEO fields.
export const metadata: Metadata = {
  title: "Contentstack content models",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="text-gray-900">{children}</body>
    </html>
  );
}
