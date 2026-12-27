import { useEffect, useState } from "react"
import { CheckIcon, ExternalLinkIcon, Loader2Icon, XIcon } from "lucide-react"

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  ApiError,
  approveVideo,
  getVideo,
  humanize,
  rejectVideo,
  REJECTION_REASONS,
  retryVideo,
  type RejectionReason,
  type Video,
  type VideoDetail,
} from "@/lib/api"
import {
  formatDate,
  formatDuration,
  formatSize,
  StatusBadge,
} from "@/moderation/format"

type Props = {
  videoId: string | null
  onOpenChange: (open: boolean) => void
  onUnauthorized: () => void
  /** Called with the updated video after approve, reject or retry. */
  onChanged: (video: Video) => void
}

export function ReviewDialog({ videoId, onOpenChange, ...props }: Props) {
  return (
    <Dialog open={videoId !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[95svh] overflow-y-auto sm:max-w-2xl">
        {videoId && (
          <Review
            key={videoId}
            videoId={videoId}
            onClose={() => onOpenChange(false)}
            {...props}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Review({
  videoId,
  onClose,
  onUnauthorized,
  onChanged,
}: Omit<Props, "videoId" | "onOpenChange"> & {
  videoId: string
  onClose: () => void
}) {
  const [video, setVideo] = useState<VideoDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mode, setMode] = useState<"view" | "reject">("view")
  const [caption, setCaption] = useState("")
  const [reason, setReason] = useState<RejectionReason | null>(null)
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [reloads, setReloads] = useState(0)

  useEffect(() => {
    let cancelled = false
    getVideo(videoId)
      .then((v) => {
        if (cancelled) return
        setVideo(v)
        setCaption((c) => c || v.caption || defaultCaption(v))
      })
      .catch((e: ApiError) => {
        if (cancelled) return
        if (e.status === 401) onUnauthorized()
        else setLoadError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [videoId, reloads, onUnauthorized])

  async function run(action: () => Promise<Video>) {
    setBusy(true)
    setActionError(null)
    try {
      const updated = await action()
      onChanged(updated)
      onClose()
    } catch (err) {
      const e = err as ApiError
      if (e.status === 401) return onUnauthorized()
      setActionError(
        e.status === 409
          ? `${e.message} It may have been handled by another moderator.`
          : e.message
      )
      // Show the current state, which may have changed under us.
      if (e.status === 409) setReloads((n) => n + 1)
      setBusy(false)
    }
  }

  if (loadError)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Video</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-destructive">{loadError}</p>
      </>
    )

  if (!video)
    return (
      <div className="flex justify-center py-16">
        <DialogTitle className="sr-only">Loading video</DialogTitle>
        <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
      </div>
    )

  const meta = [
    video.grade,
    video.angle !== null && `${video.angle}°`,
    video.board.name,
  ]
    .filter(Boolean)
    .join(" · ")
  const reviewable = video.status === "pending_review"
  const retryable =
    video.status === "processing_failed" || video.status === "publishing_failed"

  return (
    <div className="grid gap-4">
      <DialogHeader className="pr-8">
        <div className="flex items-center gap-2">
          <DialogTitle className="truncate">{video.boulder_name}</DialogTitle>
          <StatusBadge status={video.status} />
        </div>
        <DialogDescription>
          {meta} ·{" "}
          <a
            href={`https://www.instagram.com/${video.instagram_username}/`}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            @{video.instagram_username}
          </a>
        </DialogDescription>
      </DialogHeader>

      {video.preview_url ? (
        <video
          src={video.preview_url}
          controls
          playsInline
          className="max-h-[55svh] w-full rounded-lg bg-black"
        />
      ) : (
        <p className="rounded-lg bg-muted py-10 text-center text-sm text-muted-foreground">
          No preview available
        </p>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <Detail label="Submitted">{formatDate(video.created_at)}</Detail>
        <Detail label="File">
          {[
            formatSize(video.size_bytes),
            video.width && video.height && `${video.width}×${video.height}`,
            video.duration_seconds != null &&
              formatDuration(video.duration_seconds),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Detail>
        {video.message && (
          <Detail label="Message">
            <span className="whitespace-pre-wrap">{video.message}</span>
          </Detail>
        )}
        {video.reviewed_at && (
          <Detail label="Reviewed">{formatDate(video.reviewed_at)}</Detail>
        )}
        {video.rejection_reason && (
          <Detail label="Rejected for">
            {humanize(video.rejection_reason)}
            {video.rejection_note && ` — ${video.rejection_note}`}
          </Detail>
        )}
        {video.instagram_url && (
          <Detail label="Instagram">
            <a
              href={video.instagram_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline underline-offset-2"
            >
              View post <ExternalLinkIcon className="size-3" />
            </a>
          </Detail>
        )}
        {video.last_error && (
          <Detail label="Last error">
            <span className="text-destructive">{video.last_error}</span>
          </Detail>
        )}
      </dl>

      {reviewable && mode === "view" && (
        <div className="grid gap-1.5">
          <Label htmlFor="caption">Instagram caption</Label>
          <Textarea
            id="caption"
            value={caption}
            maxLength={2200}
            onChange={(e) => setCaption(e.target.value)}
            className="max-h-48"
          />
          <p className="text-right text-xs text-muted-foreground">
            {caption.length} / 2200
          </p>
        </div>
      )}

      {reviewable && mode === "reject" && (
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>Reason</Label>
            <Select
              value={reason}
              onValueChange={(v) => setReason(v as RejectionReason)}
              items={REJECTION_REASONS.map((r) => ({
                value: r,
                label: humanize(r),
              }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select reason" />
              </SelectTrigger>
              <SelectContent>
                {REJECTION_REASONS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {humanize(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="note">Internal note (optional)</Label>
            <Textarea
              id="note"
              value={note}
              maxLength={1000}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Never shown to the uploader"
            />
          </div>
        </div>
      )}

      {actionError && (
        <p className="text-sm text-destructive" aria-live="polite">
          {actionError}
        </p>
      )}

      {(reviewable || retryable) && (
        <DialogFooter>
          {reviewable && mode === "view" && (
            <>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setMode("reject")}
              >
                <XIcon data-icon="inline-start" />
                Reject…
              </Button>
              <Button
                disabled={busy}
                onClick={() => run(() => approveVideo(video.id, caption))}
              >
                <BusyIcon busy={busy} icon={<CheckIcon />} />
                Approve and publish
              </Button>
            </>
          )}
          {reviewable && mode === "reject" && (
            <>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setMode("view")}
              >
                Back
              </Button>
              <Button
                variant="destructive"
                disabled={busy || !reason}
                onClick={() => run(() => rejectVideo(video.id, reason!, note))}
              >
                <BusyIcon busy={busy} icon={<XIcon />} />
                Reject
              </Button>
            </>
          )}
          {retryable && (
            <Button
              disabled={busy}
              onClick={() => run(() => retryVideo(video.id))}
            >
              <BusyIcon busy={busy} />
              Retry{" "}
              {video.status === "processing_failed"
                ? "processing"
                : "publishing"}
            </Button>
          )}
        </DialogFooter>
      )}
    </div>
  )
}

function Detail({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  )
}

function BusyIcon({ busy, icon }: { busy: boolean; icon?: React.ReactNode }) {
  if (busy)
    return <Loader2Icon data-icon="inline-start" className="animate-spin" />
  return icon ? <span data-icon="inline-start">{icon}</span> : null
}

function defaultCaption(v: VideoDetail) {
  const angle = v.angle !== null ? ` @ ${v.angle}°` : ""
  return `${v.boulder_name} (${v.grade}) on ${v.board.name}${angle}\n🎥 @${v.instagram_username}`
}
