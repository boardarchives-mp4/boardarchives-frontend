import { useState } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  ANGLE_DEFAULT,
  ANGLE_MAX,
  ANGLE_MIN,
  BOARDS,
  GRADES,
  type Board,
  type Post,
} from "@/lib/posts"

type Draft = {
  name: string
  grade: string | null
  board: Board | null
  angle: string // raw input text, validated on save
  video: File | null
}

const emptyDraft: Draft = {
  name: "",
  grade: null,
  board: null,
  angle: String(ANGLE_DEFAULT),
  video: null,
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  post: Post | null
  index: number
  onSave: (post: Post) => void
  onClear: () => void
}

export function PostDialog({ open, onOpenChange, ...props }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {/* Mounted only while open, so the form starts fresh on each slot. */}
        <PostForm
          key={props.index}
          onClose={() => onOpenChange(false)}
          {...props}
        />
      </DialogContent>
    </Dialog>
  )
}

function PostForm({
  post,
  index,
  onSave,
  onClear,
  onClose,
}: Omit<Props, "open" | "onOpenChange"> & { onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(
    post ? { ...post, angle: String(post.angle ?? ANGLE_DEFAULT) } : emptyDraft
  )
  const [submitted, setSubmitted] = useState(false)

  const errors = {
    name: !draft.name.trim(),
    grade: !draft.grade,
    board: !draft.board,
    angle: draft.board === "Kilterboard" && parseAngle(draft.angle) === null,
    video: !draft.video,
  }
  const show = (field: keyof typeof errors) => submitted && errors[field]

  const angleEnabled = draft.board === "Kilterboard"

  function setBoard(board: Board) {
    setDraft((d) => ({ ...d, board }))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    onSave({
      name: draft.name.trim(),
      grade: draft.grade!,
      board: draft.board!,
      angle: angleEnabled ? parseAngle(draft.angle) : null,
      video: draft.video!,
      // Reuse the existing URL if the video wasn't changed.
      videoUrl:
        post && post.video === draft.video
          ? post.videoUrl
          : URL.createObjectURL(draft.video!),
    })
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Bloc #{index + 1}</DialogTitle>
        <DialogDescription>
          All fields are required. Angle applies to Kilterboard only.
        </DialogDescription>
      </DialogHeader>

      <Field label="Boulder name" htmlFor="name" error={show("name")}>
        <Input
          id="name"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="e.g. Burden of Dreams"
          aria-invalid={show("name") || undefined}
          autoComplete="off"
        />
      </Field>

      <Field label="Board" error={show("board")}>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {BOARDS.map((b) => (
            <Button
              key={b}
              type="button"
              role="radio"
              aria-checked={draft.board === b}
              variant={draft.board === b ? "default" : "outline"}
              aria-invalid={show("board") || undefined}
              onClick={() => setBoard(b)}
            >
              {b}
            </Button>
          ))}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Grade" error={show("grade")}>
          <Select
            value={draft.grade}
            onValueChange={(v) => setDraft({ ...draft, grade: v })}
          >
            <SelectTrigger
              className="w-full"
              aria-invalid={show("grade") || undefined}
            >
              <SelectValue placeholder="Select grade" />
            </SelectTrigger>
            <SelectContent>
              {GRADES.map((g) => (
                <SelectItem key={g} value={g}>
                  {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          label="Angle (°)"
          htmlFor="angle"
          error={
            show("angle") && `Whole number from ${ANGLE_MIN} to ${ANGLE_MAX}`
          }
        >
          <Input
            id="angle"
            type="number"
            inputMode="numeric"
            min={ANGLE_MIN}
            max={ANGLE_MAX}
            step={1}
            value={angleEnabled ? draft.angle : ""}
            placeholder={angleEnabled ? undefined : "Kilterboard only"}
            disabled={!angleEnabled}
            onChange={(e) => setDraft({ ...draft, angle: e.target.value })}
            aria-invalid={show("angle") || undefined}
          />
        </Field>
      </div>

      <Field label="Video" htmlFor="video" error={show("video")}>
        <Input
          id="video"
          type="file"
          accept="video/*"
          aria-invalid={show("video") || undefined}
          onChange={(e) =>
            setDraft({ ...draft, video: e.target.files?.[0] ?? null })
          }
        />
        {draft.video && (
          <p className="truncate text-xs text-muted-foreground">
            {draft.video.name}
          </p>
        )}
      </Field>

      <DialogFooter>
        {post && (
          <Button
            type="button"
            variant="destructive"
            className="sm:mr-auto"
            onClick={() => {
              onClear()
              onClose()
            }}
          >
            Clear post
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => onClose()}>
          Cancel
        </Button>
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  )
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string
  htmlFor?: string
  error?: boolean | string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={htmlFor} className={cn(error && "text-destructive")}>
        {label}
      </Label>
      {children}
      {error && (
        <p className="text-xs text-destructive">
          {typeof error === "string" ? error : "Required"}
        </p>
      )}
    </div>
  )
}

function parseAngle(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null
  const n = Number(value)
  return n >= ANGLE_MIN && n <= ANGLE_MAX ? n : null
}
