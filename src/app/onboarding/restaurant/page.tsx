import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { CreateRestaurantForm } from "./create-restaurant-form";

export const metadata: Metadata = { title: "Add your restaurant" };

/** For signed-in users who verified their email but never finished registering. */
export default function CreateRestaurantPage() {
  return (
    <div className="flex min-h-dvh flex-col px-4 py-6 sm:px-10">
      <div className="flex items-center justify-between">
        <Logo href="/app" />
        <form action={signOut}>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink">
            <LogOut className="size-4" /> Sign out
          </button>
        </form>
      </div>
      <main className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-[400px] animate-fade-up">
          <h1 className="text-2xl font-semibold tracking-tight">Add your restaurant</h1>
          <p className="mt-2 text-sm text-muted">Your account is ready. Tell us about your restaurant to finish setting up.</p>
          <CreateRestaurantForm />
        </div>
      </main>
    </div>
  );
}
