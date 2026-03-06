import { Auth } from "@auth/core"
import type { Session } from "@auth/core/types"
import { authConfig } from "./auth.config"

/**
 * Check if this is an Auth.js action request
 * Useful for detecting auth-related requests in API routes
 */
export function isAuthAction(pathname: string): boolean {
  return pathname.startsWith("/auth/")
}

/**
 * Handle an Auth.js request
 * Process auth endpoint requests (signin, signout, callback, etc.)
 */
export async function handleAuthAction(request: Request): Promise<Response> {
  return Auth(request, authConfig)
}

/**
 * Get session from request cookies
 * Simplified version - doesn't verify JWT signature
 * For production, implement proper JWT verification
 */
export async function getSessionFromRequest(
  request: Request
): Promise<Session | null> {
  const cookie = request.headers.get("cookie") || ""
  const sessionCookie = cookie
    .split(";")
    .find((c) => c.includes("authjs.session-token"))

  if (!sessionCookie) return null

  try {
    // In production: Parse and verify JWT using jsonwebtoken
    // For now, return null to let client-side session provider handle it
    return null
  } catch (error) {
    console.error("Session verification error:", error)
    return null
  }
}

/**
 * Require authentication
 * Throws 401 if not authenticated
 */
export async function requireAuth(request: Request) {
  const session = await getSessionFromRequest(request)
  if (!session?.user) {
    throw new Response("Unauthorized", { status: 401 })
  }
  return session
}
