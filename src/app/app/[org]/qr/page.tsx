import type { Metadata } from "next";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { formatMoney, pluralize } from "@/lib/format";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { guestUrl, qrSvg } from "@/lib/qr";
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
  const program = await getCurrentProgram(ctx.restaurant.organization_id);
  const url = guestUrl(ctx.branch.public_code);
  const svg = await qrSvg(url);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">QR poster</h1>
          <p className="mt-1 text-sm text-muted">Print it for tables and the counter, or download the QR for your own design.</p>
        </div>
        <PosterActions url={url} svg={svg} />
      </div>

      {/* A5-ish poster, prints edge to edge */}
      <article
        id="poster"
        className="mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-line bg-white text-[#17140f] shadow-card print:max-w-none print:rounded-none print:border-0 print:shadow-none"
      >
        <div className="bg-[#0B8A5E] px-8 pb-10 pt-8 text-white">
          <p className="text-sm font-medium opacity-85">{ctx.restaurant.name}</p>
          <p className="mt-3 text-3xl font-semibold leading-tight tracking-tight">
            {program ? `Visit ${pluralize(program.visits_required, "time")}, get a ${program.reward_title.toLowerCase()}` : "Join our loyalty card"}
          </p>
        </div>
        <div className="-mt-6 px-8">
          <div className="mx-auto w-64 rounded-2xl bg-white p-5 shadow-[0_8px_30px_-6px_rgba(0,0,0,0.2)] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
        <ol className="grid gap-3 px-8 py-8 text-sm">
          {["Scan with your phone camera", "Enter your number. No app needed", "Show your code when you pay"].map((s, i) => (
            <li key={s} className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#e5f5ee] text-xs font-semibold text-[#0B8A5E]">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        <div className="flex items-center justify-between border-t border-[#e9e5dd] px-8 py-4 text-xs text-[#6b655c]">
          <span>{program && program.min_spend_minor > 0 ? `Stamps on bills over ${formatMoney(program.min_spend_minor)}` : "Every visit counts"}</span>
          <span className="flex items-center gap-1.5">
            <LogoMark className="size-4" /> Regulars
          </span>
        </div>
      </article>
    </div>
  );
}
