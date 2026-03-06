import { server$ } from "@tanstack/start"
import { handleAuthAction } from "~/auth/auth.server"

/**
 * Server function to handle sign-in
 * Called when user submits sign-in form
 */
export const handleSignIn = server$(async (formData: FormData) => {
  const request = new Request("http://localhost/auth/signin", {
    method: "POST",
    body: formData,
  })

  const response = await handleAuthAction(request)

  // Return redirect location if Auth.js sends a redirect
  if (response.status >= 300 && response.status < 400) {
    return {
      redirect: response.headers.get("location") || "/",
    }
  }

  // Otherwise return the response as-is
  return {
    ok: response.ok,
    status: response.status,
  }
})
