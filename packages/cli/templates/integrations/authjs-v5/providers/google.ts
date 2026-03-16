// Google OAuth Provider Configuration
// Reference: https://authjs.dev/getting-started/providers/google

import Google from "next-auth/providers/google"

export const googleProvider = () =>
  Google({
    clientId: process.env.AUTH_GOOGLE_ID,
    clientSecret: process.env.AUTH_GOOGLE_SECRET,
    allowDangerousEmailAccountLinking: false,
    // Required: Force refresh token on first sign-in
    authorization: {
      params: {
        access_type: "offline",
        prompt: "consent",
      },
    },
    // Optional: Customize profile mapping
    // profile: async (profile) => {
    //   return {
    //     ...profile,
    //     id: profile.sub,
    //   }
    // },
  })

export const googleEnvVars = `
# Google OAuth Configuration
# Create OAuth credentials at: https://console.cloud.google.com/
# - Application type: Web application
# - Authorized redirect URIs: https://yourdomain.com/api/auth/callback/google
AUTH_GOOGLE_ID={{YOUR_GOOGLE_CLIENT_ID}}
AUTH_GOOGLE_SECRET={{YOUR_GOOGLE_CLIENT_SECRET}}
`
