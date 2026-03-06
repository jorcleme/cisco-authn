import type { Route } from "./+types/index"
import { Form, Link } from "react-router"

/**
 * Home page with sign-in option
 */
export default function Index({ loaderData }: Route.ComponentProps) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center">
      <div className="max-w-md w-full">
        <div className="bg-slate-800 border border-slate-700 rounded-lg shadow-lg p-8 text-center">
          <h1 className="text-3xl font-bold text-white mb-2">Cisco Auth Kit</h1>
          <p className="text-slate-300 mb-8">
            Auth.js Integration with Cisco Identity
          </p>

          <Form method="get" action="/auth/signin?callbackUrl=/dashboard">
            <button
              type="submit"
              className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
            >
              Sign In with Cisco Identity
            </button>
          </Form>

          <div className="mt-8 pt-6 border-t border-slate-700">
            <p className="text-slate-400 text-sm mb-4">
              This template demonstrates how to integrate Auth.js (@auth/core) with React Router v7
              using a custom Cisco OIDC identity provider.
            </p>

            <div className="text-left space-y-2 text-slate-300 text-sm">
              <p className="font-semibold text-white mb-3">Features:</p>
              <ul className="space-y-1 list-disc list-inside">
                <li>JWT-based session strategy (no database required)</li>
                <li>Custom OIDC provider configuration</li>
                <li>Protected routes with authentication checks</li>
                <li>Server-side session management</li>
              </ul>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-700">
            <p className="text-slate-400 text-xs">
              <Link
                to="/dashboard"
                className="text-blue-400 hover:text-blue-300 underline"
              >
                Try visiting /dashboard
              </Link>
              {" "}to see authentication in action
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
