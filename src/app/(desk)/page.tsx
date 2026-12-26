import { StaffDesk } from "@/components/staff-desk";
import { staffView } from "@/lib/queue-service";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  return <StaffDesk initial={await staffView()} />;
}
