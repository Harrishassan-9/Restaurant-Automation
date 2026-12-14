import { site } from "@/lib/site";

// Placeholder home page. The real marketing page (with "Register your
// restaurant" and the live guest-card demo) lands in Milestone 1.
export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-xl animate-fade-up text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
          <span className="size-1.5 rounded-full bg-brand" />
          Foundation ready
        </span>
        <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{site.tagline}</h1>
        <p className="mt-4 text-pretty text-muted">{site.description}</p>

        <div className="mx-auto mt-10 max-w-sm rounded-xl border border-line bg-surface p-5 text-left shadow-card">
          <p className="text-sm font-medium">Next up</p>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>Register your restaurant · OTP sign-in</li>
            <li>Loyalty card setup with live preview</li>
            <li>Guest card on QR · cashier stamp screen</li>
          </ul>
        </div>
      </div>
    </main>
  );
}
