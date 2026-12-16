import type { Metadata } from "next";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { formatMoney, pluralize } from "@/lib/format";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { guestUrl, qrSvg } from "@/lib/qr";
import { getRestaurantBrand } from "@/lib/restaurant-brand";
import { PosterActions } from "./poster-actions";

export const metadata: Metadata = { title: "QR poster" };

export default function QrPage({ params }: PageProps<"/app/[org]/qr">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-[640px] w-full max-w-md rounded-xl" />}>
      <Poster params={params} />
    </Suspense>
  );
}

async function Poster({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const url = guestUrl(ctx.branch.public_code);
  const [program, brand, svg] = await Promise.all([
    getCurrentProgram(ctx.restaurant.organization_id),
    getRestaurantBrand(ctx.restaurant.organization_id),
    qrSvg(url),
  ]);
  // The poster takes the card colour (the logo's, or the default green); raw colours are fine on print sheets.
  const color = brand.brandColor;
  const tint = `color-mix(in srgb, ${color} 12%, white)`;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">QR poster</h1>
          <p className="mt-1 text-sm text-muted">Print it for tables and the counter, or download the QR for your own design.</p>
        </div>
        <PosterActions url={url} svg={svg} />
      </div>

      {/* A5-ish poster: compact on screen so it fits one view, full size when printed */}
      <article
        id="poster"
        className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-white text-[#17140f] shadow-card print:max-w-none print:rounded-none print:border-0 print:shadow-none"
      >
        <div className="px-7 pb-9 pt-6 text-white print:px-12 print:pb-16 print:pt-12" style={{ background: color }}>
          <div className="flex items-center gap-2.5">
            {brand.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- public storage URL, printed
              <img src={brand.logoUrl} alt="" className="size-8 rounded-full bg-white object-cover print:size-14" />
            )}
            <p className="text-sm font-medium opacity-90 print:text-xl">{ctx.restaurant.name}</p>
          </div>
          <p className="mt-2.5 text-2xl font-semibold leading-tight tracking-tight print:mt-5 print:text-5xl">
            {program ? `Visit ${pluralize(program.visits_required, "time")}, get a ${program.reward_title.toLowerCase()}` : "Join our loyalty card"}
          </p>
        </div>
        <div className="-mt-6 px-7">
          <div className="mx-auto w-48 rounded-2xl bg-white p-4 print:w-80 print:p-6 shadow-[0_8px_30px_-6px_rgba(0,0,0,0.2)] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
        <ol className="grid gap-2 px-7 py-5 text-sm print:gap-4 print:px-12 print:py-10 print:text-xl">
          {["Scan with your phone camera", "Enter your number. No app needed", "Show your code when you pay"].map((s, i) => (
            <li key={s} className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold" style={{ background: tint, color }}>
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
        <div className="flex items-center justify-between border-t border-[#e9e5dd] px-7 py-3 text-xs text-[#6b655c] print:px-12 print:py-5 print:text-base">
          <span>{program && program.min_spend_minor > 0 ? `Stamps on bills over ${formatMoney(program.min_spend_minor)}` : "Every visit counts"}</span>
          <span className="flex items-center gap-1.5">
            <LogoMark className="size-4" /> Regulars
          </span>
        </div>
      </article>
    </div>
  );
}
