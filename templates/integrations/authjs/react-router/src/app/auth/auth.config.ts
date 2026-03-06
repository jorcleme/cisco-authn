import type { AuthConfig } from "@auth/core"
import type { OIDCConfig } from "@auth/core/providers"

interface CiscoIdentityProfile {
  sub: string
  email: string
  email_verified: boolean
  name?: string
  given_name?: string
  family_name?: string
  picture?: string
  aud: string
  iss: string
  iat: number
  exp: number
}

/**
 * Custom Cisco OIDC Provider
 * Follows the pattern of built-in OIDC providers (Keycloak, Okta, etc.)
 */
function CiscoIdentity<P extends CiscoIdentityProfile>(
  options: {
    clientId: string
    clientSecret: string
    issuer: string
    name?: string
  }
): OIDCConfig<P> {
  return {
    id: "cisco-identity",
    name: options.name || "Cisco Identity",
    type: "oidc",
    options: {
      clientId: options.clientId,
      clientSecret: options.clientSecret,
      issuer: options.issuer,
    },
  }
}

export const authConfig: AuthConfig = {
  // Use JWT session strategy (no database required)
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
    updateAge: 24 * 60 * 60,   // Update every 24 hours
  },

  // Custom secret for JWT encryption
  secret: process.env.AUTH_SECRET,

  // Trust the X-Forwarded-Proto header (important for reverse proxies)
  trustHost: true,

  // Configure providers
  providers: [
    CiscoIdentity({
      clientId: process.env.AUTH_CISCO_CLIENT_ID || "",
      clientSecret: process.env.AUTH_CISCO_CLIENT_SECRET || "",
      issuer: process.env.AUTH_CISCO_ISSUER || "https://identity.cisco.com",
      name: "Cisco Identity",
    }),
  ],

  // Callbacks for customization
  callbacks: {
    // Called when JWT is created or updated
    async jwt({ token, account, profile }) {
      if (account) {
        // Store access token and expiration for refresh logic
        token.accessToken = account.access_token
        token.refreshToken = account.refresh_token
        token.expiresAt = account.expires_at
      }

      if (profile) {
        token.email = profile.email
        token.name = profile.name
        token.picture = profile.picture
      }

      // Check if token needs refresh (optional: implement refresh token rotation)
      if (token.expiresAt && Date.now() > (token.expiresAt as number) * 1000) {
        console.warn("Token expired - refresh needed")
        // Implement refresh token flow if needed
      }

      return token
    },

    // Called when session is retrieved
    async session({ session, token }) {
      session.accessToken = token.accessToken as string
      session.user.email = token.email as string
      return session
    },

    // Called when user attempts to sign in
    async signIn({ profile }) {
      // Add custom authorization logic here
      // Example: Check if user's email domain is allowed
      const allowedDomains = (process.env.AUTH_ALLOWED_DOMAINS || "").split(",")
      if (allowedDomains.length > 0 && profile?.email) {
        const domain = profile.email.split("@")[1]
        return allowedDomains.includes(domain)
      }
      return true
    },

    // Called on successful sign-in
    async redirect({ url, baseUrl }) {
      // Allow relative URLs
      if (url.startsWith("/")) return `${baseUrl}${url}`
      // Allow same-origin URLs
      if (new URL(url).origin === baseUrl) return url
      return baseUrl
    },
  },

  pages: {
    signIn: "/auth/signin",
    error: "/auth/error",
  },

  // Enable debug logging in development
  debug: process.env.NODE_ENV === "development",
}
