import { useState } from "react"
import { Loader2Icon, RefreshCwIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  humanize,
  listVideos,
  VIDEO_STATUSES,
  type Video,
  type VideoStatus,
} from "@/lib/api"
import { formatDate, formatSize, StatusBadge } from "@/moderation/format"
import { ReviewDialog } from "@/moderation/review-dialog"
import { usePaged } from "@/moderation/use-paged"

export function VideoList({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [status, setStatus] = useState<VideoStatus>("pending_review")
  const [openId, setOpenId] = useState<string | null>(null)
  const list = usePaged(
    status,
    (cursor) => listVideos(status, cursor),
    onUnauthorized
  )

  return (
    <section className="flex flex-col gap-4">
      <Toolbar
        value={status}
        options={VIDEO_STATUSES}
        onChange={(s) => setStatus(s as VideoStatus)}
        onReload={list.reload}
        loading={list.loading}
      />

      {list.error && <p className="text-sm text-destructive">{list.error}</p>}
      {!list.loading && !list.error && list.items.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Aucune vidéo avec ce statut.
        </p>
      )}

      {list.items.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {list.items.map((v) => (
            <li key={v.id}>
              <VideoRow video={v} onOpen={() => setOpenId(v.id)} />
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

      <ReviewDialog
        videoId={openId}
        onOpenChange={(o) => !o && setOpenId(null)}
        onUnauthorized={onUnauthorized}
        onChanged={(v) => {
          // The video left this status: take it out of the list.
          if (v.status !== status) list.remove(v.id)
        }}
      />
    </section>
  )
}

function VideoRow({ video, onOpen }: { video: Video; onOpen: () => void }) {
  const meta = [
    video.grade,
    video.angle !== null && `${video.angle}°`,
    video.board.name,
  ]
    .filter(Boolean)
    .join(" · ")
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{video.boulder_name}</p>
        <p className="truncate text-sm text-muted-foreground">
          {meta}
          {video.instagram_username && ` · @${video.instagram_username}`}
        </p>
      </div>
      <div className="hidden shrink-0 text-right text-xs text-muted-foreground sm:block">
        <p>{formatDate(video.created_at)}</p>
        <p>{formatSize(video.size_bytes)}</p>
      </div>
      <StatusBadge status={video.status} />
    </button>
  )
}

export function Toolbar({
  value,
  options,
  onChange,
  onReload,
  loading,
}: {
  value: string
  options: readonly string[]
  onChange: (value: string) => void
  onReload: () => void
  loading: boolean
}) {
  return (
    <div className="flex items-center gap-2">
      <Select
        value={value}
        onValueChange={(v) => v && onChange(v)}
        items={options.map((o) => ({ value: o, label: humanize(o) }))}
      >
        <SelectTrigger className="w-52" aria-label="Statut">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {humanize(o)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="outline"
        size="icon"
        onClick={onReload}
        disabled={loading}
        aria-label="Actualiser"
      >
        <RefreshCwIcon className={loading ? "animate-spin" : undefined} />
      </Button>
    </div>
  )
}
