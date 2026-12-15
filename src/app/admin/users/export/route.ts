import { NextResponse, type NextRequest } from "next/server";
import { listUsers } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { toCsv } from "@/lib/csv";
import { createLogger } from "@/lib/logger";
import { formatPkMobile } from "@/lib/phone";

const log = createLogger("admin.users.export");

export async function GET(request: NextRequest) {
  const admin = await requirePlatformAdmin();
  const q = request.nextUrl.searchParams.get("q")?.trim().slice(0, 80) || null;
  const requestId = request.headers.get("x-request-id") ?? undefined;
  try {
    const { rows } = await listUsers(q, 1, 200);
    const csv = toCsv(
      ["Name", "Email", "Phone", "Restaurants", "Platform admin", "Suspended", "Last sign-in", "Joined"],
      rows.map((u) => [
        u.full_name,
        u.email,
        u.phone ? formatPkMobile(u.phone) : "",
        ((u.restaurants as unknown as { name: string; role: string }[]) ?? []).map((r) => `${r.name} (${r.role})`).join("; "),
        u.is_platform_admin ? "yes" : "no",
        u.banned_until && new Date(u.banned_until) > new Date() ? "yes" : "no",
        u.last_sign_in_at?.slice(0, 10),
        u.created_at.slice(0, 10),
      ]),
    );
    log.info("users exported", { rows: rows.length, adminId: admin.id, requestId });
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="regulars-users-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    log.error("users export failed", { requestId, error: err });
    return new NextResponse("Export failed", { status: 500 });
  }
}
