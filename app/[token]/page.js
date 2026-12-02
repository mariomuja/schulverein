import { notFound, redirect } from "next/navigation"
import ClearOpenAttempt from "../../components/ClearOpenAttempt"
import EstablishSession from "../../components/EstablishSession"
import { isJoinAccount, isMembersAdmin } from "../../lib/access"
import { getJoinUser, getUser } from "../../lib/auth"
import { isJoinLoginToken, tokenMatchesSession, tokenPattern } from "../../lib/login"
import { HomeScreen } from "../page"
import { JoinScreen } from "../beitritt/page"

export const dynamic = "force-dynamic"

const joinTitle = "Neues Mitglied - Schulverein des Gymnasiums Heidberg e.V."
const joinDescription = "Ich möchte Mitglied im Schulverein des Gymnasiums Heidberg e.V. in Hamburg werden."

export async function generateMetadata({ params }) {
  const { token } = await params
  if (await isJoinLoginToken(token)) {
    return {
      title: { absolute: joinTitle },
      description: joinDescription,
      openGraph: { title: joinTitle, description: joinDescription },
    }
  }
  return { title: "Förderanträge · Schulverein Gymnasium Heidberg" }
}

export default async function TokenPage({ params, searchParams }) {
  const { token } = await params
  if (!tokenPattern.test(token ?? "")) notFound()
  const joinUser = await getJoinUser()
  if (isJoinAccount(joinUser) && (await tokenMatchesSession(joinUser, token))) {
    return (
      <>
        <ClearOpenAttempt />
        <JoinScreen searchParams={searchParams} />
      </>
    )
  }
  const user = await getUser()
  if (!(await tokenMatchesSession(user, token))) {
    return <EstablishSession token={token} />
  }
  if (isMembersAdmin(user)) redirect("/mitglieder")

  return (
    <>
      <ClearOpenAttempt />
      <HomeScreen searchParams={searchParams} />
    </>
  )
}
