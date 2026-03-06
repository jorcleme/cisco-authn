import { Auth } from "@auth/core"
import type { Session } from "@auth/core/types"
import { authConfig } from "./auth.config"

/**
 * Process an Auth.js request
 * Call this in your action/loader to handle /auth/* routes
 */
export async function handleAuthAction(request: Request): Promise<Response> {
  return Auth(request, authConfig)
}

/**
 * Get the current session from a request
 * Use in loaders to protect routes
 * 
 * NOTE: This is a simplified implementation. In production, you should:
 * 1. Parse the session JWT from cookies using the AUTH_SECRET
 * 2. Verify the JWT signature using jsonwebtoken or similar
 * 3. Return the decoded session object
 */
export async function getSessionFromRequest(
  request: Request
): Promise<Session | null> {
  // Extract session from cookies
  const cookie = request.headers.get("cookie") || ""
  
  // Auth.js stores session in a cookie (name varies by config)
  // By default it's `authjs.session-token` or `__Secure-authjs.session-token` (HTTPS)
  const sessionCookie = cookie
    .split(";")
    .find((c) => c.includes("authjs.session-token"))

  if (!sessionCookie) return null

  try {
    // In production: Parse and verify JWT using jsonwebtoken
    // For now, this is a placeholder - implement proper JWT verification
    return null
  } catch (error) {
    console.error("Session verification error:", error)
    return null
  }
}

/**
 * Require authentication in a loader
 * Redirects to signin if not authenticated
 */
export async function requireAuth(request: Request) {
  const session = await getSessionFromRequest(request)
  if (!session?.user) {
    throw new Response("Unauthorized", { status: 401 })
  }
  return session
}
