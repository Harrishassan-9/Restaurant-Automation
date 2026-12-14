"use client";

import { Check, CheckCircle2, Gift, Phone, ScanLine, Sparkles, Stamp } from "lucide-react";
import { useEffect, useState } from "react";
import { StampCard } from "@/components/loyalty/stamp-card";
import { cn } from "@/lib/utils";
import { IPhone } from "./iphone";

/*
 * A scripted, looping walkthrough of the real guest flow, derived purely from
 * elapsed time so every frame is deterministic:
 *   scan → phone number → one-time code → card + check-in code → cashier stamps → reward
 */
const SCENES = [
  { key: "scan", label: "Scan the table QR", ms: 2600 },
  { key: "phone", label: "Enter phone number", ms: 2800 },
  { key: "otp", label: "Confirm the code", ms: 2000 },
  { key: "card", label: "Show check-in code", ms: 2200 },
  { key: "stamp", label: "Cashier stamps the visit", ms: 2600 },
  { key: "reward", label: "Reward unlocked", ms: 3200 },
] as const;
type SceneKey = (typeof SCENES)[number]["key"];

const TOTAL = SCENES.reduce((s, x) => s + x.ms, 0);
const TICK = 80;
const PHONE = "0300 1234567";
const OTP = "582014";
const CHECK_IN = "4821";
const BILL = "1,850";
const VISITS = 5;

function sceneAt(t: number): { key: SceneKey; index: number; local: number } {
  let acc = 0;
  for (let i = 0; i < SCENES.length; i++) {
    const s = SCENES[i]!;
    if (t < acc + s.ms) return { key: s.key, index: i, local: t - acc };
    acc += s.ms;
  }
  return { key: "scan", index: 0, local: 0 };
}

export function HeroDemo() {
  const [t, setT] = useState(SCENES[0].ms + SCENES[1].ms + SCENES[2].ms + 200);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setT((v) => (v + TICK) % TOTAL), TICK);
    return () => clearInterval(id);
  }, []);

  const { key, index, local } = sceneAt(t);

  const stamps = key === "stamp" ? (local > 900 ? 3 : 2) : key === "reward" ? (local > 700 ? 5 : 4) : 2;
  const rewardUnlocked = key === "reward" && local > 1100;

  return (
    <div className="relative mx-auto w-full max-w-[540px] lg:ml-auto lg:mr-0 lg:translate-x-10 xl:translate-x-16">
      <div aria-hidden="true" className="absolute left-1/2 top-1/2 -z-10 size-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand/20 blur-3xl" />

      <IPhone>
        <div key={key} className="h-full animate-[fade-in_0.35s_ease-out]">
          {key === "scan" && <ScanScreen local={local} />}
          {key === "phone" && <PhoneScreen local={local} />}
          {key === "otp" && <OtpScreen local={local} />}
          {(key === "card" || key === "stamp" || key === "reward") && (
            <CardScreen stamps={stamps} animate={key !== "card"} rewardUnlocked={rewardUnlocked} showCode={!rewardUnlocked} />
          )}
        </div>
      </IPhone>

      {/* Cashier terminal, appears while the visit is stamped */}
      <div
        className={cn(
          "absolute bottom-16 left-0 hidden w-[200px] rounded-2xl border border-line bg-surface p-3.5 shadow-pop transition-all duration-500 sm:block",
          key === "stamp" || key === "reward" ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
        )}
      >
        <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-subtle">
          <Stamp className="size-3.5" /> Cashier
        </p>
        <div className="mt-2.5 grid grid-cols-4 gap-1.5">
          {CHECK_IN.split("").map((d, i) => (
            <span key={i} className="flex h-9 items-center justify-center rounded-md border border-line-strong font-mono text-base font-semibold">
              {d}
            </span>
          ))}
        </div>
        <div className="mt-2.5 flex items-center justify-between rounded-md border border-line px-2.5 py-2 text-sm">
          <span className="text-subtle">Rs</span>
          <span className="font-semibold tabular-nums">{BILL}</span>
        </div>
        <div
          className={cn(
            "mt-2.5 flex h-9 items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors duration-300",
            (key === "stamp" && local > 900) || key === "reward" ? "bg-success-soft text-success" : "bg-brand text-brand-ink",
          )}
        >
          {(key === "stamp" && local > 900) || key === "reward" ? (
            <>
              <CheckCircle2 className="size-4" /> Stamp added
            </>
          ) : (
            "Stamp visit"
          )}
        </div>
      </div>

      {/* Step tracker */}
      <ol className="absolute right-0 top-14 hidden w-[184px] gap-0.5 rounded-2xl border border-line bg-surface/90 p-2.5 shadow-pop backdrop-blur sm:grid">
        {SCENES.map((s, i) => (
          <li key={s.key} className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors duration-300", i === index ? "bg-brand-soft font-medium text-brand" : i < index ? "text-muted" : "text-subtle")}>
            <span
              className={cn(
                "flex size-4 shrink-0 items-center justify-center rounded-full border text-[9px]",
                i < index ? "border-success bg-success text-white" : i === index ? "border-brand" : "border-line-strong",
              )}
            >
              {i < index ? <Check className="size-2.5" strokeWidth={3} /> : null}
            </span>
            {s.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ----------------------------------------------------------------------------- Screens */

function ScanScreen({ local }: { local: number }) {
  return (
    <div className="relative flex h-full flex-col items-center justify-center bg-[#111] text-white">
      <p className="absolute top-6 text-xs font-medium text-white/70">Camera</p>
      <div className="relative size-48">
        <div className="absolute inset-6 rounded-lg bg-white p-3">
          <FakeQr />
        </div>
        {["left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl", "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-2xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-2xl"].map((c) => (
          <span key={c} className={cn("absolute size-10 border-[#ffcc00]", c)} />
        ))}
        <span className="absolute inset-x-4 h-0.5 bg-[#ffcc00] shadow-[0_0_12px_#ffcc00]" style={{ top: `${15 + ((local / 12) % 70)}%` }} />
      </div>
      <div
        className={cn(
          "absolute bottom-24 flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-xs font-medium text-[#17140f] shadow-lg transition-all duration-300",
          local > 1500 ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0",
        )}
      >
        <ScanLine className="size-4 text-[#0B8A5E]" /> regulars.app · Chai &amp; Co.
      </div>
    </div>
  );
}

function GuestHeader() {
  return (
    <div className="px-5 pb-3">
      <p className="text-[13px] font-semibold">Chai &amp; Co.</p>
      <p className="text-[11px] text-[#6b655c]">F-7 Markaz, Islamabad</p>
    </div>
  );
}

function PhoneScreen({ local }: { local: number }) {
  const typed = PHONE.slice(0, Math.max(0, Math.floor((local - 300) / 110)));
  const pressed = local > 2200;
  return (
    <div className="flex h-full flex-col">
      <GuestHeader />
      <div className="px-5">
        <StampCard restaurantName="Chai & Co." brandColor="#0B8A5E" rewardTitle="Free brownie" visitsRequired={VISITS} stamps={0} className="!p-4" />
        <p className="mt-5 text-[15px] font-semibold">Visit 5 times, get a free brownie.</p>
        <p className="mt-1 text-xs text-[#6b655c]">Free to join. No app needed.</p>
        <div className="mt-4 flex h-11 items-center gap-2 rounded-xl border-2 border-[#0B8A5E] bg-white px-3 text-[15px]">
          <Phone className="size-4 text-[#9a948a]" />
          <span className="tabular-nums">{typed}</span>
          <span className="h-5 w-0.5 animate-pulse bg-[#0B8A5E]" />
        </div>
        <div className={cn("mt-3 flex h-12 items-center justify-center rounded-xl bg-[#0B8A5E] text-[15px] font-semibold text-white transition-transform duration-150", pressed && "scale-95")}>
          Send code
        </div>
      </div>
    </div>
  );
}

function OtpScreen({ local }: { local: number }) {
  const filled = Math.min(OTP.length, Math.floor(local / 200));
  return (
    <div className="flex h-full flex-col">
      <GuestHeader />
      <div className="px-5 pt-6 text-center">
        <p className="text-lg font-semibold">Enter the code</p>
        <p className="mt-1 text-xs text-[#6b655c]">Sent to 0300 1234567</p>
        <div className="mt-6 grid grid-cols-6 gap-1.5">
          {OTP.split("").map((d, i) => (
            <span
              key={i}
              className={cn(
                "flex h-12 items-center justify-center rounded-xl border-2 bg-white font-mono text-xl font-semibold transition-colors",
                i < filled ? "border-[#d8d2c6]" : i === filled ? "border-[#0B8A5E]" : "border-[#e9e5dd]",
              )}
            >
              {i < filled ? d : ""}
            </span>
          ))}
        </div>
        <div className="mt-5 flex h-12 items-center justify-center rounded-xl bg-[#0B8A5E] text-[15px] font-semibold text-white">Get my card</div>
      </div>
    </div>
  );
}

function CardScreen({ stamps, animate, rewardUnlocked, showCode }: { stamps: number; animate: boolean; rewardUnlocked: boolean; showCode: boolean }) {
  return (
    <div className="flex h-full flex-col">
      <GuestHeader />
      <div className="grid gap-3 px-5">
        <StampCard
          restaurantName="Chai & Co."
          brandColor="#0B8A5E"
          rewardTitle="Free brownie"
          visitsRequired={VISITS}
          stamps={stamps}
          animateStamp={animate ? stamps - 1 : undefined}
          className="!p-4"
        />
        {showCode ? (
          <div className="rounded-2xl border border-[#e9e5dd] bg-white p-4 text-center">
            <p className="text-[11px] text-[#6b655c]">Show this code to the cashier</p>
            <p className="mt-1 font-mono text-4xl font-semibold tracking-[0.3em]">{CHECK_IN}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-[10px] text-[#9a948a]">
              <span className="size-1.5 animate-pulse rounded-full bg-[#15803d]" /> Waiting for the cashier
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border-2 border-dashed border-[#15803d]/40 bg-[#e9f7ee] p-4 animate-[stamp_0.6s_cubic-bezier(0.34,1.56,0.64,1)]">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-[#15803d] text-white">
                <Gift className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">Free brownie unlocked!</p>
                <p className="text-[11px] text-[#6b655c]">Show this on your next visit</p>
              </div>
            </div>
          </div>
        )}
        {rewardUnlocked && (
          <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#0B8A5E]">
            <Sparkles className="size-3.5" /> Card complete, see you soon
          </p>
        )}
      </div>
    </div>
  );
}

/** Deterministic QR-looking pattern (decorative only). */
function FakeQr() {
  const n = 21;
  const cells: boolean[] = [];
  for (let i = 0; i < n * n; i++) cells.push(((i * 7919) % 13) % 3 === 0 || ((i * 104729) % 7) === 1);
  const finder = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="size-full" shapeRendering="crispEdges" aria-hidden="true">
      {cells.map((on, i) => {
        const r = Math.floor(i / n);
        const c = i % n;
        if (finder(r, c)) return null;
        return on ? <rect key={i} x={c} y={r} width="1" height="1" fill="#17140f" /> : null;
      })}
      {[
        [0, 0],
        [0, n - 7],
        [n - 7, 0],
      ].map(([r, c]) => (
        <g key={`${r}-${c}`}>
          <rect x={c} y={r} width="7" height="7" fill="#17140f" />
          <rect x={c! + 1} y={r! + 1} width="5" height="5" fill="#fff" />
          <rect x={c! + 2} y={r! + 2} width="3" height="3" fill="#17140f" />
        </g>
      ))}
    </svg>
  );
}
