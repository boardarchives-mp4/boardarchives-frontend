import { cn } from "cn"

import { humanize } from "@/lib/api"

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
})

export const formatDate = (iso: string) => dateFormat.format(new Date(iso))

export function formatSize(bytes: number) {
  if (bytes < 1e6) return `${Math.round(bytes / 1e3)}\u00a0ko`
  return `${(bytes / 1e6).toFixed(1).replace(".", ",")}\u00a0Mo`
}

export function formatDuration(seconds: number) {
  const s = Math.round(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

const TONES: Record<string, string> = {
  pending_review: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  open: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  approved: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  publishing: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  processing: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  published: "bg-green-500/15 text-green-700 dark:text-green-400",
  processing_failed: "bg-destructive/15 text-destructive",
  publishing_failed: "bg-destructive/15 text-destructive",
  rejected: "bg-muted text-muted-foreground",
  declined: "bg-muted text-muted-foreground",
  removed: "bg-muted text-muted-foreground",
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[status] ?? "bg-muted text-muted-foreground"
      )}
    >
      {humanize(status)}
    </span>
  )
}
