// Credentials Provider Configuration
// Reference: https://authjs.dev/getting-started/providers/credentials
// Note: For production, use bcryptjs for password hashing

import Credentials from "next-auth/providers/credentials"
import { z } from "zod"

const credentialsSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
})

export const credentialsProvider = () =>
  Credentials({
    credentials: {
      email: { label: "Email", type: "email", placeholder: "user@example.com" },
      password: { label: "Password", type: "password" },
    },
    authorize: async (credentials) => {
      try {
        const parsed = credentialsSchema.parse(credentials)

        // TODO: Implement your user lookup logic
        // This is a placeholder example - replace with real database queries
        if (parsed.email === "demo@example.com" && parsed.password === "password123") {
          return {
            id: "1",
            email: parsed.email,
            name: "Demo User",
            image: null,
          }
        }

        // Return null to indicate auth failure
        return null
      } catch (error) {
        // Invalid credentials format
        return null
      }
    },
  })

export const credentialsEnvVars = `
# Credentials Provider
# For production: Use bcryptjs to hash passwords
# npm install bcryptjs
`
