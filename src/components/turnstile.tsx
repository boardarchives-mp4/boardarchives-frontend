import { useEffect, useRef } from "react"

import { useTheme } from "@/components/theme-provider"

// Cloudflare's "always passes" test key, used when none is configured.
const SITE_KEY =
  import.meta.env.VITE_TURNSTILE_SITE_KEY || "1x00000000000000000000AA"
const SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

type TurnstileApi = {
  render: (
    el: HTMLElement,
    options: {
      sitekey: string
      language?: string
      theme?: "light" | "dark" | "auto"
      callback: (token: string) => void
      "expired-callback": () => void
      "error-callback": () => void
    }
  ) => string
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let loading: Promise<TurnstileApi> | null = null
function loadTurnstile() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script")
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => resolve(window.turnstile!)
    script.onerror = () => {
      loading = null
      reject(new Error("Impossible de charger la vérification anti-spam"))
    }
    document.head.appendChild(script)
  })
  return loading
}

/** Calls onToken with a fresh token, or null when it expires. */
export function Turnstile({
  onToken,
  onLoadError,
}: {
  onToken: (token: string | null) => void
  onLoadError: (error: Error) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const callback = useRef(onToken)
  const loadError = useRef(onLoadError)
  useEffect(() => {
    callback.current = onToken
    loadError.current = onLoadError
  })
  const { theme } = useTheme()

  useEffect(() => {
    let cancelled = false
    loadTurnstile()
      .then((api) => {
        if (cancelled || !container.current) return
        widget.current = api.render(container.current, {
          sitekey: SITE_KEY,
          language: "fr",
          theme: theme === "system" ? "auto" : theme,
          callback: (token) => callback.current(token),
          "expired-callback": () => callback.current(null),
          "error-callback": () => callback.current(null),
        })
      })
      .catch((error: Error) => {
        if (!cancelled) loadError.current(error)
      })
    return () => {
      cancelled = true
      if (widget.current) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [theme])

  return <div ref={container} className="min-h-[65px]" />
}
