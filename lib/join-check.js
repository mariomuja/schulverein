import { query } from "./db"

export async function joinDuplicateCheckEnabled() {
  const { rows } = await query(
    `SELECT join_duplicate_check FROM settings WHERE id = 1`,
  )
  const value = rows[0]?.join_duplicate_check
  return value == null ? true : Boolean(value)
}
