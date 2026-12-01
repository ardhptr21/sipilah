"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import type { ActionState } from "@/app/app/admin/pengguna/actions";

/** Show a toast whenever a server action returns a new result. */
export function useActionToast(state: ActionState, onSuccess?: () => void) {
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success(state.message);
      onSuccess?.();
    } else {
      toast.error(state.message);
    }
  }, [state, onSuccess]);
}
