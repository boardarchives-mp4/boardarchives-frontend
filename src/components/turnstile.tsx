import { useEffect, useImperativeHandle, useRef, type Ref } from "react"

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
  reset: (id: string) => void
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

export type TurnstileHandle = { reset: () => void }

/** Calls onToken with a fresh token, or null when it expires or is reset. */
export function Turnstile({
  onToken,
  ref,
}: {
  onToken: (token: string | null) => void
  ref?: Ref<TurnstileHandle>
}) {
  const container = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const callback = useRef(onToken)
  useEffect(() => {
    callback.current = onToken
  })
  const { theme } = useTheme()

  useImperativeHandle(ref, () => ({
    reset() {
      callback.current(null)
      if (widget.current) window.turnstile?.reset(widget.current)
    },
  }))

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
      .catch(() => callback.current(null))
    return () => {
      cancelled = true
      if (widget.current) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [theme])

  return <div ref={container} className="min-h-[65px]" />
}
