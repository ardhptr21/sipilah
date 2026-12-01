"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

// Neo Brutalism toasts (PRD §15.6): ink border, hard shadow, colour by outcome.
// Light only (dark mode is out of scope), so no theme switching.
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      richColors
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--card)",
          "--normal-text": "var(--ink)",
          "--normal-border": "var(--ink)",
          "--success-bg": "var(--primary)",
          "--success-text": "var(--ink)",
          "--success-border": "var(--ink)",
          "--error-bg": "var(--destructive)",
          "--error-text": "var(--ink)",
          "--error-border": "var(--ink)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "cn-toast !border-3 !shadow-brutal !font-heading !text-sm !font-bold",
          description: "!font-sans !font-normal",
          actionButton:
            "!h-9 !rounded-md !border-2 !border-ink !bg-card !px-3 !font-heading !text-sm !font-bold !text-ink",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
