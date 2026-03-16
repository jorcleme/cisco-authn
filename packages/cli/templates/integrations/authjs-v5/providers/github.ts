// GitHub OAuth Provider Configuration
// Reference: https://authjs.dev/getting-started/providers/github

import GitHub from "next-auth/providers/github"

export const githubProvider = () =>
  GitHub({
    clientId: process.env.AUTH_GITHUB_ID,
    clientSecret: process.env.AUTH_GITHUB_SECRET,
    allowDangerousEmailAccountLinking: false,
    // Optional: Add GitHub-specific options here
    // profile: async (profile) => {
    //   return {
    //     ...profile,
    //     id: profile.id.toString(),
    //   }
    // },
  })

export const githubEnvVars = `
# GitHub OAuth Configuration
# Create an OAuth App at: https://github.com/settings/developers
# - Application name: Your app name
# - Homepage URL: https://yourdomain.com
# - Authorization callback URL: https://yourdomain.com/api/auth/callback/github
AUTH_GITHUB_ID={{YOUR_GITHUB_CLIENT_ID}}
AUTH_GITHUB_SECRET={{YOUR_GITHUB_CLIENT_SECRET}}
`
