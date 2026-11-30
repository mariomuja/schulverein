import { isJoinAccount } from "../../../lib/access"
import { getUser } from "../../../lib/auth"
import { joinPosterPdf } from "../../../lib/join-poster"

export const dynamic = "force-dynamic"

export async function GET(request) {
  const user = await getUser()
  if (!isJoinAccount(user)) return Response.redirect(new URL("/", request.url))
  const pdf = await joinPosterPdf()
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Werde-Mitglied.pdf"',
      "Cache-Control": "private, no-store",
    },
  })
}
