import Image from "next/image";
import Link from "next/link";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

/** The brand mark (QR frame + cloche), cut from the original artwork with a transparent background. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/logo-mark.png"
      alt=""
      width={128}
      height={128}
      priority
      className={cn("size-8 shrink-0 select-none object-contain", className)}
      draggable={false}
    />
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 font-semibold tracking-tight text-ink", className)} aria-label={`${site.name} home`}>
      <LogoMark />
      <span className="text-[18px]">{site.name}</span>
    </Link>
  );
}
