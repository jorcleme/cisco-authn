import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"

export const Route = createFileRoute("/dashboard")({
  loader: async () => {
    // In TanStack Start, implement server-side protection via server$()
    // For now, this is a client-side example
    // Implement proper loader protection similar to React Router
    return {}
  },
  component: Dashboard,
})

function Dashboard() {
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Fetch session from server
    // In production, implement via server$() to get actual session
    setUser({
      email: "user@cisco.com",
      name: "John Doe",
    })
    setLoading(false)
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800">
      <header className="bg-slate-800/50 border-b border-slate-700 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <div className="flex items-center gap-4">
            <span className="text-slate-300">{user?.email}</span>
            <form action="/api/auth/signout" method="POST">
              <button
                type="submit"
                className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="bg-slate-800 border border-slate-700 rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold text-white mb-4">
            Welcome, {user?.name}
          </h2>
          <div className="space-y-2 text-slate-300">
            <p>
              <span className="font-semibold">Email:</span> {user?.email}
            </p>
          </div>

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
