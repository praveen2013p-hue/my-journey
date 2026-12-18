import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { getMoneyToolsData } from "@/lib/money-tools/data";
import { buildReport } from "@/lib/money-tools/report";
import { reportToPdf, reportToXlsx } from "@/lib/money-tools/report-files";
import { fyLabel } from "@/lib/money-tools/tax";

export const dynamic = "force-dynamic";

/** GET /api/reports/money?format=pdf|xlsx&fy=2025 (fy = start year of the financial year; leave out for every year). */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "pdf";
  const fyParam = url.searchParams.get("fy");
  const fy = fyParam && /^\d{4}$/.test(fyParam) ? Number(fyParam) : null;

  const data = await getMoneyToolsData(session.userId);
  const model = buildReport(data, fy);
  const base = `money-report-${fy == null ? "all-years" : fyLabel(fy).replace(/\s/g, "-")}-${data.today}`;

  if (format === "xlsx") {
    const buffer = await reportToXlsx(model);
    return new NextResponse(new Blob([new Uint8Array(buffer)]), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${base}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }
  const pdf = await reportToPdf(model);
  return new NextResponse(new Blob([new Uint8Array(pdf)]), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${base}.pdf"`, "Cache-Control": "no-store" },
  });
}
