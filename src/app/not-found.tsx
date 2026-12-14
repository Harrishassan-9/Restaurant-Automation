import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col px-4 py-6 sm:px-10">
      <Logo />
      <main className="flex flex-1 flex-col items-center justify-center text-center">
        <p className="text-sm font-medium text-brand">404</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">This page doesn&apos;t exist</h1>
        <p className="mt-3 max-w-sm text-muted">
          If you scanned a QR code, it may be old or damaged. Ask the restaurant staff for a fresh one.
        </p>
        <div className="mt-8 flex gap-3">
          <Button asChild>
            <Link href="/">Go to homepage</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/support">Contact support</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
