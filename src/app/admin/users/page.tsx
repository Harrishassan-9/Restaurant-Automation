import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, Card, PageHeader } from "@/components/ui/misc";
import { listUsers } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { formatDate } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";
import { InviteAdmin } from "./invite-admin";
import { UserActions } from "./user-actions";

export const metadata: Metadata = { title: "Users" };

const PAGE_SIZE = 25;

interface Membership {
  id: string;
  name: string;
  slug: string;
  role: string;
}

export default async function AdminUsers({ searchParams }: PageProps<"/admin/users">) {
  const me = await requirePlatformAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const { rows, total } = await listUsers(q || null, page, PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) => `/admin/users?${new URLSearchParams({ ...(q && { q }), page: String(p) })}`;

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Users"
        description={`${total} restaurant owners, managers, cashiers and admins.`}
        actions={
          <div className="flex gap-2">
            <Button asChild variant="secondary" size="sm">
              <a href={`/admin/users/export${q ? `?q=${encodeURIComponent(q)}` : ""}`} download>
                <Download className="size-3.5" /> CSV
              </a>
            </Button>
            <InviteAdmin />
          </div>
        }
      />
      <form className="flex max-w-md gap-2" action="/admin/users">
        <div className="flex-1">
          <Input name="q" defaultValue={q} placeholder="Search by name or email" leading={<Search className="size-4" />} aria-label="Search users" />
        </div>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-muted">No users match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-left text-xs text-muted">
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-3 py-3 font-medium">Restaurants</th>
                  <th className="px-3 py-3 font-medium">Access</th>
                  <th className="px-3 py-3 font-medium">Last sign-in</th>
                  <th className="px-3 py-3 font-medium">Joined</th>
                  <th className="w-12 px-3 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((u) => {
                  const restaurants = (u.restaurants as unknown as Membership[]) ?? [];
                  const suspended = !!u.banned_until && new Date(u.banned_until) > new Date();
                  return (
                    <tr key={u.id} className="align-top">
                      <td className="px-5 py-3">
                        <p className="font-medium">{u.full_name ?? "—"}</p>
                        <p className="text-xs text-muted">{u.email}</p>
                        {u.phone && <p className="text-xs text-muted">{formatPkMobile(u.phone)}</p>}
                      </td>
                      <td className="px-3 py-3">
                        {restaurants.length === 0 ? (
                          <span className="text-muted">No restaurant</span>
                        ) : (
                          <ul className="grid gap-1">
                            {restaurants.map((r) => (
                              <li key={r.id} className="flex items-center gap-2">
                                <Link href={`/admin/restaurants/${r.id}`} className="truncate hover:text-brand">
                                  {r.name}
                                </Link>
                                <Badge className="capitalize">{r.role}</Badge>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {u.is_platform_admin && <Badge tone="brand">Platform admin</Badge>}
                          {suspended ? <Badge tone="danger">Suspended</Badge> : <Badge tone="success">Active</Badge>}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-muted">
                        {u.last_sign_in_at ? formatDate(u.last_sign_in_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Never"}
                      </td>
                      <td className="px-3 py-3 text-muted">{formatDate(u.created_at, { day: "numeric", month: "short", year: "numeric" })}</td>
                      <td className="px-3 py-2">
                        {u.id !== me.id && <UserActions userId={u.id} name={u.full_name ?? u.email} isAdmin={u.is_platform_admin} suspended={suspended} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-muted">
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
