import { json } from "@tanstack/start"
import { handleAuthAction, isAuthAction } from "~/auth/auth.server"

/**
 * Catch-all API route for Auth.js
 * Handles: /api/auth/signin, /api/auth/signout, /api/auth/callback/*, etc.
 */
export async function GET({ request }: { request: Request }) {
  return handleAuthAction(request)
}

export async function POST({ request }: { request: Request }) {
  return handleAuthAction(request)
}
