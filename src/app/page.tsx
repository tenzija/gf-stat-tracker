import { cookies } from "next/headers";
import { readBoard } from "@/lib/database";
import { hasSession, SESSION_COOKIE } from "@/lib/auth";
import { LoveArcade } from "@/components/love-arcade";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export default async function Page() {
  const cookieStore = await cookies();
  const [board, owner] = await Promise.all([
    readBoard(),
    hasSession(cookieStore.get(SESSION_COOKIE)?.value),
  ]);
  return <LoveArcade initialBoard={board} initialOwner={owner} />;
}
