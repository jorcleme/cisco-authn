import { RootComponent, Outlet } from "@tanstack/react-router"
import "./root.css"

/**
 * Root layout component
 * Wraps all pages
 */
export const Route = {
  component: RootLayout,
}

function RootLayout() {
  return (
    <html>
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Cisco Auth Kit - TanStack Start</title>
      </head>
      <body>
        <Outlet />
      </body>
    </html>
  )
}
