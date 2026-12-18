import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { sendPush } from "@/lib/push/send";

export const dynamic = "force-dynamic";

/** Settings > "Send a test": buzzes only the signed-in person's phones. */
export async function POST(): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sent = await sendPush(
    { type: "alerts", title: "My Journey", body: "Notifications are working 🎉", url: "/settings", tag: "test" },
    session.userId,
  );
  return NextResponse.json({ sent });
}
