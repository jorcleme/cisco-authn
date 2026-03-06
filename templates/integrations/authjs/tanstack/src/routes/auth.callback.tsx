import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"

export const Route = createFileRoute("/auth/callback")({
  component: AuthCallback,
})

function AuthCallback() {
  const [status, setStatus] = useState("Completing sign-in...")

  useEffect(() => {
    // Auth.js handles the callback server-side
    // This page is just a landing page while the session is being established
    const timer = setTimeout(() => {
      window.location.href = "/dashboard"
    }, 2000)

    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-lg shadow-lg p-8 text-center">
        <div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-2">Sign In</h1>
        <p className="text-slate-400">{status}</p>
        <p className="text-slate-500 text-sm mt-4">
          Redirecting to dashboard...
        </p>
      </div>
    </div>
  )
}
