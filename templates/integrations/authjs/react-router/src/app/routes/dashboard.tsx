import type { Route } from "./+types/dashboard"
import { requireAuth } from "~/auth/auth.server"
import { useLoaderData, Form } from "react-router"
import { useState } from "react"

/**
 * Loader: Protect this route - require authentication
 */
export async function loader({ request }: Route.LoaderArgs) {
  const session = await requireAuth(request)
  return { user: session?.user }
}

/**
 * Action: Handle signout
 */
export async function action({ request }: Route.ActionArgs) {
  if (request.method === "POST") {
    // Redirect to Auth.js signout endpoint which will handle the logout
    return new Response(null, {
      status: 302,
      headers: { Location: "/auth/signout" },
    })
  }
  return null
}

/**
 * Component: Protected dashboard
 */
export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800">
      <header className="bg-slate-800/50 border-b border-slate-700 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <div className="flex items-center gap-4">
            <span className="text-slate-300">{user?.email}</span>
            <Form method="post">
              <button
                type="submit"
                className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
              >
                Sign Out
              </button>
            </Form>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="bg-slate-800 border border-slate-700 rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold text-white mb-4">
            Welcome, {user?.name || user?.email}
          </h2>
          <div className="space-y-2 text-slate-300">
            <p>
              <span className="font-semibold">Email:</span> {user?.email}
            </p>
            {user?.name && (
              <p>
                <span className="font-semibold">Name:</span> {user.name}
              </p>
            )}
          </div>

          {user?.image && (
            <img
              src={user.image}
              alt="Profile"
              className="w-16 h-16 rounded-full mt-4 border-2 border-slate-600"
            />
          )}

          <div className="mt-6 p-4 bg-slate-700 rounded text-slate-200 text-sm">
            <p className="font-semibold mb-2">Session Info:</p>
            <p>You are logged in via Cisco Identity</p>
            <p className="mt-2 text-slate-400">
              Session will expire after 30 days of inactivity.
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
