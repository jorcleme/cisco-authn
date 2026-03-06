import { server$ } from "@tanstack/start"
import type { Session } from "@auth/core/types"

/**
 * Server function to get the current session
 * Use this on the client side to fetch session data
 */
export const getSession = server$(async (): Promise<Session | null> => {
  // In TanStack Start, you can access the request context here
  // For now, return null and implement proper session retrieval
  // See auth.server.ts for session extraction logic
  
  return null
})
