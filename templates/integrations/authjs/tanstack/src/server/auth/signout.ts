import { server$ } from "@tanstack/start"
import { handleAuthAction } from "~/auth/auth.server"

/**
 * Server function to handle sign-out
 * Clears the session and redirects to home
 */
export const handleSignOut = server$(async () => {
  const request = new Request("http://localhost/auth/signout", {
    method: "POST",
  })

  const response = await handleAuthAction(request)

  // Auth.js returns a redirect response
  return {
    redirect: response.headers.get("location") || "/",
  }
})
