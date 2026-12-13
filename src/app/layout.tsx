import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "NurseAcademy", template: "%s · NurseAcademy" },
  description:
    "Study nursing with structured lessons, practice exams, clinical skills guides, calculators and flashcards. Sample content is labelled and is not official examination material.",
  applicationName: "NurseAcademy",
};

export const viewport: Viewport = {
  themeColor: "#172744",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GH" className="h-full antialiased">
      <body className="min-h-full">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
