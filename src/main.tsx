import { lazy, StrictMode, Suspense } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"

// Loaded separately, so the public page doesn't download the moderator code.
const ModerationApp = lazy(() =>
  import("@/moderation/moderation-app.tsx").then((m) => ({
    default: m.ModerationApp,
  }))
)

// The host must serve index.html for /moderation too (Vite does in development,
// the deploy workflow copies it there). BASE_URL is "/<repo>/" on GitHub Pages.
const isModeration =
  location.pathname.replace(/\/$/, "") ===
  `${import.meta.env.BASE_URL}moderation`

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider defaultTheme="dark">
      {isModeration ? (
        <Suspense>
          <ModerationApp />
        </Suspense>
      ) : (
        <App />
      )}
    </ThemeProvider>
  </StrictMode>
)
