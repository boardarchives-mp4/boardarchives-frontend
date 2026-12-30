import { useState } from "react"
import { ExternalLinkIcon, Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  ApiError,
  humanize,
  listTakedowns,
  resolveTakedown,
  TAKEDOWN_STATUSES,
  type Takedown,
  type TakedownStatus,
} from "@/lib/api"
import { formatDate, StatusBadge } from "@/moderation/format"
import { ReviewDialog } from "@/moderation/review-dialog"
import { usePaged } from "@/moderation/use-paged"
import { Toolbar } from "@/moderation/video-list"

type Decision = "removed" | "declined"

export function TakedownList({
  onUnauthorized,
}: {
  onUnauthorized: () => void
}) {
  const [status, setStatus] = useState<TakedownStatus>("open")
  const [resolving, setResolving] = useState<{
    takedown: Takedown
    decision: Decision
  } | null>(null)
  const [videoId, setVideoId] = useState<string | null>(null)
  const list = usePaged(
    status,
    (cursor) => listTakedowns(status, cursor),
    onUnauthorized
  )

  return (
    <section className="flex flex-col gap-4">
      <Toolbar
        value={status}
        options={TAKEDOWN_STATUSES}
        onChange={(s) => setStatus(s as TakedownStatus)}
        onReload={list.reload}
        loading={list.loading}
      />

      {list.error && <p className="text-sm text-destructive">{list.error}</p>}
      {!list.loading && !list.error && list.items.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Aucune demande avec ce statut.
        </p>
      )}

      {list.items.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {list.items.map((t) => (
            <li key={t.id} className="grid gap-2 px-4 py-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <a
                    href={t.instagram_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-full items-center gap-1 truncate font-medium underline-offset-2 hover:underline"
                  >
                    <span className="truncate">{t.instagram_url}</span>
                    <ExternalLinkIcon className="size-3 shrink-0" />
                  </a>
                  <p className="text-sm text-muted-foreground">
                    {humanize(t.reason)} · {formatDate(t.created_at)}
                    {t.contact_email && ` · ${t.contact_email}`}
                  </p>
                </div>
                <StatusBadge status={t.status} />
              </div>
              {t.details && (
                <p className="text-sm whitespace-pre-wrap">{t.details}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {t.video_id ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setVideoId(t.video_id!)}
                  >
                    Voir la vidéo
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Ne correspond à aucune vidéo connue
                  </span>
                )}
                {t.status === "open" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-auto"
                      onClick={() =>
                        setResolving({ takedown: t, decision: "declined" })
                      }
                    >
                      Rejeter
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        setResolving({ takedown: t, decision: "removed" })
                      }
                    >
                      Retirer la vidéo
                    </Button>
                  </>
                )}
                {t.resolved_at && (
                  <span className="ml-auto text-xs text-muted-foreground">
                    Traitée le {formatDate(t.resolved_at)}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {list.hasMore && (
        <Button
          variant="outline"
          className="self-center"
          disabled={list.loading}
          onClick={list.loadMore}
        >
          {list.loading && (
            <Loader2Icon data-icon="inline-start" className="animate-spin" />
          )}
          Afficher plus
        </Button>
      )}

      <ResolveDialog
        target={resolving}
        onClose={() => setResolving(null)}
        onUnauthorized={onUnauthorized}
        onResolved={(t) => {
          if (t.status !== status) list.remove(t.id)
          setResolving(null)
        }}
      />

      <ReviewDialog
        videoId={videoId}
        onOpenChange={(o) => !o && setVideoId(null)}
        onUnauthorized={onUnauthorized}
        onChanged={() => {}}
      />
    </section>
  )
}

function ResolveDialog({
  target,
  onClose,
  onUnauthorized,
  onResolved,
}: {
  target: { takedown: Takedown; decision: Decision } | null
  onClose: () => void
  onUnauthorized: () => void
  onResolved: (t: Takedown) => void
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && (
          <ResolveForm
            key={target.takedown.id + target.decision}
            {...target}
            onClose={onClose}
            onUnauthorized={onUnauthorized}
            onResolved={onResolved}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ResolveForm({
  takedown,
  decision,
  onClose,
  onUnauthorized,
  onResolved,
}: {
  takedown: Takedown
  decision: Decision
  onClose: () => void
  onUnauthorized: () => void
  onResolved: (t: Takedown) => void
}) {
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const remove = decision === "removed"

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onResolved(await resolveTakedown(takedown.id, decision, note))
    } catch (err) {
      const e = err as ApiError
      if (e.status === 401) return onUnauthorized()
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>
          {remove ? "Retirer la vidéo\u00a0?" : "Rejeter la demande\u00a0?"}
        </DialogTitle>
        <DialogDescription>
          {remove
            ? "Supprimez d’abord la publication Instagram à la main. Toutes les vidéos de cette publication seront ensuite marquées comme retirées et leurs fichiers stockés seront supprimés."
            : "La vidéo reste publiée."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="resolve-note">Note</Label>
        <Textarea
          id="resolve-note"
          value={note}
          maxLength={1000}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button
          type="submit"
          variant={remove ? "destructive" : "default"}
          disabled={busy}
        >
          {busy && (
            <Loader2Icon data-icon="inline-start" className="animate-spin" />
          )}
          {remove ? "Retirer la vidéo" : "Rejeter"}
        </Button>
      </DialogFooter>
    </form>
  )
}
