import type { Route } from "./+types/+auth.$action"
import { handleAuthAction } from "~/auth/auth.server"

/**
 * Catch-all route for all Auth.js endpoints:
 * - POST /auth/signin
 * - POST /auth/signout
 * - GET /auth/callback/cisco-identity
 * - etc.
 */
export async function action({ request, params }: Route.ActionArgs) {
  // Handle all HTTP methods
  const response = await handleAuthAction(request)
  return response
}

/**
 * Also handle GET requests (e.g., /auth/signin page, /auth/callback)
 */
export async function loader({ request }: Route.LoaderArgs) {
  // Auth.js handles GET requests too
  const response = await handleAuthAction(request)
  
  // Return text/html for sign-in pages, JSON for API responses
  if (response.headers.get("content-type")?.includes("application/json")) {
    return response
  }

  return response
}
