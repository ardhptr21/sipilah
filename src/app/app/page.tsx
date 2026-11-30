import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TileGridSkeleton } from "@/components/skeletons";
import { homePathFor } from "@/lib/roles";
import { requireUser } from "@/server/auth/session";

// /app sends each user to the home page for their role (PRD §14).
export default function AppIndex() {
  return (
    <Suspense fallback={<TileGridSkeleton />}>
      <RoleRedirect />
    </Suspense>
  );
}

async function RoleRedirect(): Promise<null> {
  const user = await requireUser("/app");
  redirect(homePathFor(user));
}
