import { NextRequest } from "next/server";
import { createInvitation, revokeInvitation } from "@/lib/keepsakes";
import { json, owner, run, throttle } from "@/lib/keepsake-http";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  return run(async () => {
    await owner(request);
    await throttle("invitation-create", 5);
    return json({ token: await createInvitation() }, 201);
  });
}
export async function DELETE(request: NextRequest) {
  return run(async () => {
    await owner(request);
    await revokeInvitation();
    return json({ revoked: true });
  });
}
