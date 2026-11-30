"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReloadButton() {
  return (
    <Button
      className="mt-6"
      variant="neutral"
      onClick={() => window.location.reload()}
    >
      <RotateCw aria-hidden /> Coba lagi
    </Button>
  );
}
