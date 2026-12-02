import { NextResponse } from "next/server"

const reserved = new Set([
  "mitglieder",
  "vorlagen",
  "statistik",
  "export",
  "api",
  "beleg",
  "anmelden",
  "beitritt",
])

function joinPathAllowed(pathname) {
  if (pathname === "/beitritt" || pathname.startsWith("/beitritt/")) return true
  const parts = pathname.split("/").filter(Boolean)
  if (parts.length !== 1 || reserved.has(parts[0])) return false
  return /^[A-Za-z0-9_-]{20,128}$/.test(parts[0])
}

export function middleware(request) {
  const joinSession = request.cookies.get("sv_join")?.value
  if (!joinSession) return NextResponse.next()
  const { pathname } = request.nextUrl
  if (joinPathAllowed(pathname)) return NextResponse.next()
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new NextResponse(null, { status: 403 })
  }
  return NextResponse.redirect(new URL("/beitritt", request.url))
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|pdf|css|js|map|txt|woff2?)$).*)"],
}
