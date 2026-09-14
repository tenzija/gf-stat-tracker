import { cookies } from "next/headers";
import { readBoard } from "@/lib/database";
import { hasSession, SESSION_COOKIE } from "@/lib/auth";
import { LoveArcade } from "@/components/love-arcade";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function Page() {
  const cookieStore = await cookies();
  return (
    <LoveArcade
      initialBoard={readBoard()}
      initialOwner={hasSession(cookieStore.get(SESSION_COOKIE)?.value)}
    />
  );
}
