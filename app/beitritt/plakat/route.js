import { readFile } from "fs/promises"
import path from "path"
import { isJoinAccount } from "../../../lib/access"
import { getJoinUser } from "../../../lib/auth"
import { joinLanguage } from "../../../lib/join-i18n.mjs"
import { joinPosterPdf } from "../../../lib/join-poster"

export const dynamic = "force-dynamic"

export async function GET(request) {
  const user = await getJoinUser()
  if (!isJoinAccount(user)) return Response.redirect(new URL("/", request.url))
  const lang = joinLanguage(new URL(request.url).searchParams.get("sprache"))
  const filename = lang === "de" ? "werde-mitglied.pdf" : `werde-mitglied-${lang}.pdf`
  const pdf = lang === "de"
    ? await joinPosterPdf()
    : await readFile(path.join(process.cwd(), "public", "join", `poster-${lang}.pdf`))
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  })
}
