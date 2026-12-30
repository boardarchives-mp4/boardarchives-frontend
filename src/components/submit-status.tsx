import { Progress } from "@/components/ui/progress"
import type { SubmitStatus } from "@/lib/submit"

export function StatusLine({ status }: { status: SubmitStatus }) {
  switch (status.step) {
    case "idle":
    case "captcha":
      return null
    case "compressing":
    case "uploading": {
      const percent = Math.round(status.progress * 100)
      const action = status.step === "compressing" ? "Compression" : "Envoi"
      return (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            {action} de la vidéo {status.current}/{status.total} «&nbsp;
            {status.name}&nbsp;» — {percent}&nbsp;%
          </p>
          <Progress
            value={percent}
            aria-label={`${action} de la vidéo ${status.current}/${status.total}`}
          />
        </div>
      )
    }
    case "sending":
      return (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Envoi de la demande…
        </p>
      )
    case "finishing":
      return (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Finalisation…
        </p>
      )
    case "done":
      return (
        <p
          className="text-sm text-green-600 dark:text-green-500"
          aria-live="polite"
        >
          Envoyé&nbsp;! Vos vidéos sont en attente de validation.
        </p>
      )
    case "error":
      return (
        <p className="text-sm text-destructive" aria-live="polite">
          {status.message}
        </p>
      )
  }
}
