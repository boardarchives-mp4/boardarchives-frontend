import { useEffect, useState } from "react"
import { Loader2Icon, LogOutIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  ApiError,
  getCurrentModerator,
  login,
  logout,
  type Moderator,
} from "@/lib/api"
import { TakedownList } from "@/moderation/takedown-list"
import { VideoList } from "@/moderation/video-list"

type Session =
  | { state: "checking" }
  | { state: "anonymous" }
  | { state: "error"; message: string }
  | { state: "signed-in"; moderator: Moderator }

/** The /moderation page: login, then the review queue and takedown requests. */
export function ModerationApp() {
  const [session, setSession] = useState<Session>({ state: "checking" })

  useEffect(() => {
    getCurrentModerator()
      .then((moderator) => setSession({ state: "signed-in", moderator }))
      .catch((e: ApiError) =>
        setSession(
          e.status === 401
            ? { state: "anonymous" }
            : { state: "error", message: e.message }
        )
      )
  }, [])

  // Any 401 later on (expired session) sends the moderator back to the login.
  const onUnauthorized = () => setSession({ state: "anonymous" })

  switch (session.state) {
    case "checking":
      return (
        <Centered>
          <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
        </Centered>
      )
    case "error":
      return (
        <Centered>
          <p className="text-sm text-destructive">{session.message}</p>
          <Button variant="outline" onClick={() => location.reload()}>
            Réessayer
          </Button>
        </Centered>
      )
    case "anonymous":
      return (
        <LoginForm
          onLogin={(moderator) => setSession({ state: "signed-in", moderator })}
        />
      )
    case "signed-in":
      return (
        <Dashboard
          moderator={session.moderator}
          onLogout={onUnauthorized}
          onUnauthorized={onUnauthorized}
        />
      )
  }
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-4">
      {children}
    </main>
  )
}

function LoginForm({ onLogin }: { onLogin: (m: Moderator) => void }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onLogin(await login(email.trim(), password))
    } catch (err) {
      const e = err as ApiError
      setError(
        e.status === 401 ? "E-mail ou mot de passe incorrect" : e.message
      )
      setBusy(false)
    }
  }

  return (
    <Centered>
      <form onSubmit={handleSubmit} className="grid w-full max-w-xs gap-4">
        <div>
          <h1 className="text-xl font-semibold">boardarchives.mp4</h1>
          <p className="text-sm text-muted-foreground">Connexion modérateur</p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="password">Mot de passe</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={256}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && (
          <p className="text-sm text-destructive" aria-live="polite">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy && (
            <Loader2Icon data-icon="inline-start" className="animate-spin" />
          )}
          Se connecter
        </Button>
      </form>
    </Centered>
  )
}

const TABS = [
  { id: "videos", label: "Vidéos" },
  { id: "takedowns", label: "Demandes de retrait" },
] as const

function Dashboard({
  moderator,
  onLogout,
  onUnauthorized,
}: {
  moderator: Moderator
  onLogout: () => void
  onUnauthorized: () => void
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("videos")

  async function handleLogout() {
    // Logged out either way: a 401 means the session was already gone.
    await logout().catch(() => {})
    onLogout()
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Moderation</h1>
          <p className="text-sm text-muted-foreground">
            {moderator.display_name}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleLogout}>
          <LogOutIcon data-icon="inline-start" />
          Se déconnecter
        </Button>
      </header>

      <nav className="flex gap-1 border-b" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === t.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "videos" ? (
        <VideoList onUnauthorized={onUnauthorized} />
      ) : (
        <TakedownList onUnauthorized={onUnauthorized} />
      )}
    </main>
  )
}
