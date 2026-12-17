import type { Metadata } from "next";
import { RecordOverview } from "./history-index";

export const metadata: Metadata = { title: "History" };

export const dynamic = "force-dynamic";

/** The reader before an entry is open: the record as a whole (desktop; on a
 *  phone the index, the layout's, is the page). */
export default function HistoryPage() {
  return <RecordOverview />;
}
