import { headers } from "next/headers"
import { reportFailure } from "./failure"

const allowedHost = "schulverein.vercel.app"

function configuredKeys() {
  const siteKey = String(process.env.TURNSTILE_SITE_KEY ?? "").trim()
  const secretKey = String(process.env.TURNSTILE_SECRET_KEY ?? process.env.TURNSTILE_SECRET ?? "").trim()
  if (!siteKey || !secretKey) return null
  return { siteKey, secretKey }
}

export function turnstileSiteKey() {
  return configuredKeys()?.siteKey ?? ""
}

export async function verifyTurnstile(token) {
  const keys = configuredKeys()
  if (!keys) return { ok: true, skipped: true }
  const response = String(token ?? "").trim()
  if (!response || response.length > 2048) return { ok: false }
  const body = new URLSearchParams({ secret: keys.secretKey, response })
  const store = await headers()
  const ip = (store.get("x-forwarded-for") ?? "").split(",")[0].trim()
  if (ip) body.set("remoteip", ip)
  try {
    const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    })
    const data = await result.json()
    return { ok: data.success === true && data.hostname === allowedHost }
  } catch (error) {
    await reportFailure("turnstile", error)
    return { ok: false }
  }
}
