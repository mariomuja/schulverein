import { boardUser } from "../../../lib/auth"
import { query } from "../../../lib/db"

export const dynamic = "force-dynamic"

export async function GET() {
  const user = await boardUser()
  if (!user) {
    return Response.json({ ids: [] }, { status: 401, headers: { "Cache-Control": "no-store" } })
  }

  const result = await query(`SELECT id FROM applications ORDER BY id`)
  return Response.json(
    { ids: result.rows.map((row) => row.id) },
    { headers: { "Cache-Control": "no-store" } },
  )
}
