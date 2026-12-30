import { useState } from "react"

import { StatusLine } from "@/components/submit-status"
import { Turnstile } from "@/components/turnstile"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { SubmitStatus } from "@/lib/submit"

type Props = {
  open: boolean
  onClose: () => void
  busy: boolean
  status: SubmitStatus
  /** Consent given: start compressing. */
  onConfirm: () => void
  /** Captcha solved: send the request. */
  onToken: (token: string) => void
  onCaptchaError: (error: Error) => void
  /** Ask for a new captcha, keeping the compressed videos. */
  onRetry: () => void
}

/** Consent, then compression progress, then the captcha. */
export function SubmitDialog({ open, ...props }: Props) {
  const { busy, onClose } = props
  return (
    <Dialog
      open={open}
      // A running submission can't be cancelled, so keep its progress visible.
      onOpenChange={(o) => !o && !busy && onClose()}
    >
      <DialogContent showCloseButton={!busy}>
        {/* Mounted only while open, so consent is asked for each submission. */}
        <SubmitContent {...props} />
      </DialogContent>
    </Dialog>
  )
}

function SubmitContent({
  busy,
  status,
  onClose,
  onConfirm,
  onToken,
  onCaptchaError,
  onRetry,
}: Omit<Props, "open">) {
  const [consent, setConsent] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const captcha = status.step === "captcha"
  const canRetry = status.step === "error" && status.canRetry

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (consent) onConfirm()
  }

  const cancel = (
    <Button type="button" variant="outline" onClick={onClose}>
      Annuler
    </Button>
  )

  return (
    <>
      <DialogHeader className="pr-8">
        <DialogTitle>Envoyer</DialogTitle>
        <DialogDescription>
          {busy
            ? "Gardez cette page ouverte pendant l’envoi."
            : captcha
              ? "Vidéos prêtes. L’envoi démarre dès la vérification anti-spam effectuée."
              : "Une dernière vérification avant l’envoi."}
        </DialogDescription>
      </DialogHeader>
      <StatusLine status={status} />

      {captcha && (
        <>
          {/* Tokens are single-use: each attempt mounts a new widget. */}
          <Turnstile
            onToken={(token) => token && onToken(token)}
            onLoadError={onCaptchaError}
          />
          <DialogFooter>{cancel}</DialogFooter>
        </>
      )}

      {/* Not automatic, or a lasting error would resend in a loop. */}
      {canRetry && (
        <DialogFooter>
          {cancel}
          <Button type="button" onClick={onRetry}>
            Réessayer
          </Button>
        </DialogFooter>
      )}

      {!busy && !captcha && !canRetry && (
        <form onSubmit={handleSubmit} noValidate className="grid gap-4">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-primary"
              aria-invalid={(submitted && !consent) || undefined}
            />
            <span className={submitted && !consent ? "text-destructive" : ""}>
              Je détiens les droits sur ces vidéos et j’ai le consentement des
              personnes qui y figurent.
            </span>
          </label>
          <DialogFooter>
            {cancel}
            <Button type="submit">Confirmer</Button>
          </DialogFooter>
        </form>
      )}
    </>
  )
}
