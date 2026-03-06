import { createFileRoute } from "@tanstack/react-router"
import { Form } from "@tanstack/react-router"

export const Route = createFileRoute("/auth/signin")({
  component: SignIn,
})

function SignIn() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-lg shadow-lg p-8">
        <h1 className="text-2xl font-bold text-white mb-6 text-center">
          Sign In
        </h1>

        <form action="/api/auth/signin" method="POST" className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-300 mb-1">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              placeholder="your.email@cisco.com"
              className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="submit"
            className="w-full px-4 py-2 bg-blue-600 text-white rounded font-semibold hover:bg-blue-700 transition-colors"
          >
            Continue with Cisco Identity
          </button>
        </form>

        <div className="mt-4 text-center text-slate-400 text-sm">
          <p>You will be redirected to Cisco Identity to complete the login.</p>
        </div>
      </div>
    </div>
  )
}
