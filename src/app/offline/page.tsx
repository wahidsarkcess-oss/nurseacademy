import type { Metadata } from "next";
import { OfflineLibrary } from "@/components/offline/offline-library";

export const metadata: Metadata = { title: "Saved for offline" };
// Built once at deploy time. It holds no personal data: everything shown comes from this device.
export const dynamic = "force-static";

export default function OfflinePage() {
  return <OfflineLibrary />;
}
