import { cn } from "cn";
import Image from "next/image";
import Link from "next/link";

// SiPilah 3R logo: Tugu Muda in a 3R loop (docs/brand). The small variant is
// drawn for 16–64 px, which covers every place the app shows it. Served from
// /public so the service worker caches it for offline pages.

export function LogoMark({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src="/brand/logo-mark-small.svg"
      alt=""
      width={size}
      height={size}
      unoptimized
      priority
      className={cn("shrink-0", className)}
    />
  );
}

/** Logo + wordmark, linking home. */
export function LogoLink({
  href = "/",
  size = 40,
  className,
  textClassName = "text-xl",
}: {
  href?: string;
  size?: number;
  className?: string;
  textClassName?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("flex items-center gap-2", className)}
      aria-label="SiPilah 3R, beranda"
    >
      <LogoMark size={size} />
      <span className={cn("font-heading font-bold", textClassName)}>
        SiPilah 3R
      </span>
    </Link>
  );
}
