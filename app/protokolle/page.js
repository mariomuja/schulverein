import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function OldDocumentsPage({ searchParams }) {
  const params = await searchParams
  const hint = Array.isArray(params?.hinweis) ? params.hinweis[0] : params?.hinweis
  redirect(hint ? `/dokumente?hinweis=${encodeURIComponent(hint)}` : "/dokumente")
}
