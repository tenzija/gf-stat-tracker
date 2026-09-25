import { NextRequest } from "next/server";
import {
  addReply,
  deleteReply,
  readConversation,
  reactToSticker,
  responseSchema,
} from "@/lib/keepsakes";
import { z } from "zod";
import { actor, json, parse, run, throttle, uuid } from "@/lib/keepsake-http";
import { KeepsakeError } from "@/lib/keepsake-errors";
type Context = { params: Promise<{ id: string }> };
export const runtime = "nodejs";
export async function GET(request: NextRequest, context: Context) {
  return run(async () => {
    await actor(request);
    return json(await readConversation(uuid((await context.params).id)));
  });
}
export async function POST(request: NextRequest, context: Context) {
  return run(async () => {
    const from = await actor(request, true);
    await throttle("conversation:" + from);
    const id = uuid((await context.params).id);
    const data = await parse(request, responseSchema);
    if (data.action === "react") {
      if (from !== "angel")
        throw new KeepsakeError(
          403,
          "This reaction is hers to choose. You can leave a reply below.",
        );
      await reactToSticker(id, data.reaction);
    } else await addReply(id, data.id, data.text, from);
    return json(await readConversation(id));
  });
}
export async function DELETE(request: NextRequest, context: Context) {
  return run(async () => {
    const from = await actor(request, true);
    await throttle("conversation:" + from);
    const id = uuid((await context.params).id);
    const { replyId } = await parse(request, z.object({ replyId: z.uuid() }).strict());
    await deleteReply(id, replyId, from);
    return json(await readConversation(id));
  });
}
