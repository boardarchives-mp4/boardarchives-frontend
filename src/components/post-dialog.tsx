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
import type { Board } from "@/lib/api"
import type { Boards } from "@/lib/use-boards"
import { GRADES, type Post } from "@/lib/posts"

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
  angle: "",
  video: null,
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  post: Post | null
  index: number
  boards: Boards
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
  boards,
  onSave,
  onClear,
  onClose,
}: Omit<Props, "open" | "onOpenChange"> & { onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(
    post ? { ...post, angle: String(post.angle ?? "") } : emptyDraft
  )
  const range = draft.board?.angle ?? null
  const [submitted, setSubmitted] = useState(false)

  const errors = {
    name: !draft.name.trim(),
    board: !draft.board,
    angle: range !== null && parseAngle(draft.angle, range) === null,
    video: !draft.video,
  }
  const show = (field: keyof typeof errors) => submitted && errors[field]

  function setBoard(board: Board) {
    setDraft((d) => ({
      ...d,
      board,
      // Keep a typed angle when switching between boards that have one.
      angle: board.angle ? d.angle || String(board.angle.default) : "",
    }))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    onSave({
      name: draft.name.trim(),
      grade: draft.grade,
      board: draft.board!,
      angle: range ? parseAngle(draft.angle, range) : null,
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
          Tous les champs sont obligatoires, sauf la cotation. L’angle ne
          concerne que les boards inclinables.
        </DialogDescription>
      </DialogHeader>

      <Field label="Nom du bloc" htmlFor="name" error={show("name")}>
        <Input
          id="name"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="ex. Burden of Dreams"
          aria-invalid={show("name") || undefined}
          autoComplete="off"
        />
      </Field>

      <Field label="Board" error={show("board")}>
        <Select
          value={draft.board?.id ?? null}
          items={boards.items.map((b) => ({ value: b.id, label: b.name }))}
          onValueChange={(id) => {
            const board = boards.items.find((b) => b.id === id)
            if (board) setBoard(board)
          }}
          disabled={boards.items.length === 0}
        >
          <SelectTrigger
            className="w-full"
            aria-invalid={show("board") || undefined}
          >
            <SelectValue placeholder={boardPlaceholder(boards)} />
          </SelectTrigger>
          <SelectContent>
            {boards.items.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {boards.error && (
          <p className="text-xs text-destructive">
            {boards.error}{" "}
            <button
              type="button"
              className="underline underline-offset-2"
              onClick={boards.reload}
            >
              Réessayer
            </button>
          </p>
        )}
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Cotation">
          <Select
            value={draft.grade}
            onValueChange={(v) => setDraft({ ...draft, grade: v })}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Sans cotation" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={null}>Sans cotation</SelectItem>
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
            show("angle") && `Nombre entier de ${range?.min} à ${range?.max}`
          }
        >
          <Input
            id="angle"
            type="number"
            inputMode="numeric"
            min={range?.min}
            max={range?.max}
            step={1}
            value={range ? draft.angle : ""}
            placeholder={range ? undefined : "Non inclinable"}
            disabled={!range}
            onChange={(e) => setDraft({ ...draft, angle: e.target.value })}
            aria-invalid={show("angle") || undefined}
          />
        </Field>
      </div>

      <Field label="Vidéo" htmlFor="video" error={show("video")}>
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
            Effacer
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => onClose()}>
          Annuler
        </Button>
        <Button type="submit">Enregistrer</Button>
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
          {typeof error === "string" ? error : "Obligatoire"}
        </p>
      )}
    </div>
  )
}

function parseAngle(
  value: string,
  range: { min: number; max: number }
): number | null {
  if (!/^\d+$/.test(value.trim())) return null
  const n = Number(value)
  return n >= range.min && n <= range.max ? n : null
}

function boardPlaceholder(boards: Boards) {
  if (boards.loading) return "Chargement des boards…"
  if (boards.error) return "Boards indisponibles"
  return "Sélectionner…"
}
