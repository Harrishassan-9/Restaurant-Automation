import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, Card } from "@/components/ui/misc";
import { listUsers } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { formatDate, isoDaysAgo } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";
import { UserActions } from "./user-actions";
import { Suspense } from "react";
import { PageSkeleton } from "../page-skeleton";

export const metadata: Metadata = { title: "Users" };

const PAGE_SIZE = 25;

interface Membership {
  id: string;
  name: string;
  slug: string;
  role: string;
}

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminUsers(props: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminUsersContent {...props} />
    </Suspense>
  );
}

async function AdminUsersContent({ searchParams }: PageProps<"/admin/users">) {
  const me = await requirePlatformAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const { rows, total } = await listUsers(q || null, page, PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) => `/admin/users?${new URLSearchParams({ ...(q && { q }), page: String(p) })}`;

  const now = Date.parse(isoDaysAgo(0));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 animate-fade-up">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <p className="mt-1 text-sm text-muted">Everyone who can sign in: restaurant owners, managers, cashiers and the platform team.</p>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <form action="/admin/users" className="w-full max-w-xs">
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search name or email, then Enter"
              maxLength={80}
              leading={<Search className="size-4" />}
              aria-label="Search users"
              className="h-9"
            />
          </form>
          <p className="text-[13px] text-muted">
            {q ? `${total} matching "${q}"` : `${total} ${total === 1 ? "user" : "users"}`}
            {q && (
              <Link href="/admin/users" className="ml-2 font-medium text-ink hover:underline">
                Clear
              </Link>
            )}
          </p>
          <Button asChild variant="ghost" size="sm" className="ml-auto">
            <a href={`/admin/users/export${q ? `?q=${encodeURIComponent(q)}` : ""}`} download>
              <Download className="size-3.5" /> Export CSV
            </a>
          </Button>
        </div>

        {rows.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-muted">No users match &quot;{q}&quot;.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-subtle">
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-3 py-2.5 font-medium">Role</th>
                  <th className="px-3 py-2.5 font-medium">Restaurant</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Last active</th>
                  <th className="px-3 py-2.5 font-medium">Joined</th>
                  <th className="w-12 px-3 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((u) => {
                  const restaurants = (u.restaurants as unknown as Membership[]) ?? [];
                  const suspended = !!u.banned_until && Date.parse(u.banned_until) > now;
                  const name = u.full_name ?? u.email;
                  const role = u.is_platform_admin ? "Platform admin" : restaurants[0] ? (ROLE[restaurants[0].role] ?? restaurants[0].role) : null;
                  return (
                    <tr key={u.id} className="transition-colors hover:bg-surface-2/40">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                            style={{ background: avatarColor(u.id) }}
                            aria-hidden="true"
                          >
                            {initialsOf(name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {name}
                              {u.id === me.id && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}
                            </p>
                            <p className="truncate text-xs text-muted">{[u.full_name ? u.email : null, u.phone ? formatPkMobile(u.phone) : null].filter(Boolean).join(" · ")}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {role ? <Badge tone={u.is_platform_admin ? "brand" : "neutral"}>{role}</Badge> : <span className="text-subtle">No role yet</span>}
                      </td>
                      <td className="max-w-[240px] px-3 py-2.5">
                        {restaurants.length === 0 ? (
                          <span className="text-subtle">{u.is_platform_admin ? "Platform team" : "None yet"}</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {restaurants.map((r) => (
                              <Link
                                key={r.id}
                                href={`/admin/restaurants/${r.id}`}
                                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line px-1.5 py-0.5 text-[13px] transition-colors hover:border-line-strong"
                              >
                                <span className="flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-brand text-[10px] font-semibold text-brand-ink">
                                  {r.name.trim()[0]?.toUpperCase()}
                                </span>
                                <span className="truncate">{r.name}</span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="inline-flex items-center gap-1.5 text-[13px]">
                          <span className={suspended ? "size-1.5 rounded-full bg-danger" : "size-1.5 rounded-full bg-success"} />
                          {suspended ? "Suspended" : "Active"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[13px] text-muted">{u.last_sign_in_at ? ago(now, u.last_sign_in_at) : <span className="text-subtle">Not yet</span>}</td>
                      <td className="px-3 py-2.5 text-[13px] text-muted">{formatDate(u.created_at, { day: "numeric", month: "short", year: "numeric" })}</td>
                      <td className="px-3 py-1.5 text-right">
                        {u.id !== me.id && <UserActions userId={u.id} name={name} isAdmin={u.is_platform_admin} suspended={suspended} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[13px] text-muted">
            <span>
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Button asChild variant="secondary" size="sm">
                  <Link href={link(page - 1)}>
                    <ChevronLeft className="size-4" /> Previous
                  </Link>
                </Button>
              )}
              {page < pages && (
                <Button asChild variant="secondary" size="sm">
                  <Link href={link(page + 1)}>
                    Next <ChevronRight className="size-4" />
                  </Link>
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

const ROLE: Record<string, string> = { owner: "Owner", manager: "Manager", staff: "Cashier" };

const initialsOf = (name: string) =>
  name
    .replace(/@.*/, "")
    .replace(/[^\p{L}\s._-]/gu, " ")
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

// Stable per-user colour from a small palette that reads on both themes.
const AVATAR = ["#0B8A5E", "#B45309", "#1D4ED8", "#9F1239", "#6D28D9", "#0E7490", "#4D7C0F", "#BE185D"];
const avatarColor = (id: string) => AVATAR[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % AVATAR.length]!;

function ago(now: number, iso: string) {
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (mins < 60) return mins <= 1 ? "Just now" : `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return formatDate(iso, { day: "numeric", month: "short", year: "numeric" });
}
