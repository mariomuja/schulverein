import { boardUser } from "../../../lib/auth"
import { chatSnapshot, cleanChatText } from "../../../lib/chat"
import { reportFailure } from "../../../lib/failure"

export const dynamic = "force-dynamic"

const empty = { online: [], notice: "", messages: [] }
const quiet = { headers: { "Cache-Control": "no-store" } }

function payload(snapshot) {
  return Response.json(snapshot, quiet)
}

export async function GET(request) {
  const user = await boardUser()
  if (!user) return Response.json(empty, { status: 401, ...quiet })
  const deliverMentions = request ? new URL(request.url).searchParams.get("hinweis") === "1" : false
  try {
    return payload(await chatSnapshot(user, null, null, { deliverMentions }))
  } catch (error) {
    await reportFailure("chat", error)
    return Response.json(empty, { status: 500, ...quiet })
  }
}

export async function POST(request) {
  const user = await boardUser()
  if (!user) return Response.json(empty, { status: 401, ...quiet })
  let text = ""
  try {
    const body = await request.json()
    text = body?.text
  } catch {
    return Response.json({ error: "text" }, { status: 400, ...quiet })
  }
  if (!cleanChatText(text)) return Response.json({ error: "text" }, { status: 400, ...quiet })
  try {
    return payload(await chatSnapshot(user, cleanChatText(text)))
  } catch (error) {
    await reportFailure("chat", error)
    return Response.json(empty, { status: 500, ...quiet })
  }
}

export async function DELETE(request) {
  const user = await boardUser()
  if (!user) return Response.json(empty, { status: 401, ...quiet })
  let id = 0
  try {
    const body = await request.json()
    id = Number(body?.id)
  } catch {
    return Response.json({ error: "id" }, { status: 400, ...quiet })
  }
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "id" }, { status: 400, ...quiet })
  try {
    return payload(await chatSnapshot(user, null, id))
  } catch (error) {
    await reportFailure("chat", error)
    return Response.json(empty, { status: 500, ...quiet })
  }
}
