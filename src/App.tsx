import { useState } from "react"
import {
  AtSignIcon,
  Loader2Icon,
  PencilIcon,
  Trash2Icon,
  PlayIcon,
  PlusIcon,
} from "lucide-react"

import { PostDialog } from "@/components/post-dialog"
import { VideoDialog } from "@/components/video-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MAX_POSTS, postMeta, visibleCells, type Post } from "@/lib/posts"
import { submitPosts, type SubmitStatus } from "@/lib/submit"

export function App() {
  const [username, setUsername] = useState("")
  const [posts, setPosts] = useState<(Post | null)[]>(() =>
    Array(MAX_POSTS).fill(null)
  )
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const [dialogIndex, setDialogIndex] = useState(0)
  const [watchIndex, setWatchIndex] = useState<number | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [status, setStatus] = useState<SubmitStatus>({ step: "idle" })
  const busy = status.step === "compressing" || status.step === "sending"

  const filled = posts.filter(Boolean).length
  const usernameValid = /^[A-Za-z0-9._]{1,30}$/.test(username)

  function openSlot(i: number) {
    setDialogIndex(i)
    setOpenIndex(i)
  }

  function setPost(i: number, post: Post | null) {
    const old = posts[i]
    if (old && old.videoUrl !== post?.videoUrl)
      URL.revokeObjectURL(old.videoUrl)
    setPosts((prev) => prev.map((p, j) => (j === i ? post : p)))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (busy || !usernameValid || filled === 0) return
    try {
      await submitPosts(username, posts, setStatus)
    } catch (error) {
      setStatus({
        step: "error",
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col gap-6 p-4 sm:p-6">
      <h1 className="text-xl font-semibold">boardarchives.mp4</h1>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <div className="grid gap-1.5">
          <Label htmlFor="username">Instagram username</Label>
          <div className="relative">
            <AtSignIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/^@/, ""))}
              placeholder="username"
              className="pl-8"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={(submitted && !usernameValid) || undefined}
            />
          </div>
          {submitted && !usernameValid && (
            <p className="text-xs text-destructive">
              Enter a valid Instagram username (letters, numbers, . and _)
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1">
          {posts.slice(0, visibleCells(posts)).map((post, i) => (
            <Tile
              key={i}
              post={post}
              onEdit={() => openSlot(i)}
              onWatch={() => setWatchIndex(i)}
              onDelete={() => setPost(i, null)}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-4">
          <p
            className={
              submitted && filled === 0
                ? "text-sm text-destructive"
                : "text-sm text-muted-foreground"
            }
          >
            {filled === 0
              ? "Add at least one post"
              : `${filled} / ${MAX_POSTS} posts`}
          </p>
          <Button type="submit" size="lg" disabled={busy}>
            {busy && (
              <Loader2Icon data-icon="inline-start" className="animate-spin" />
            )}
            Submit
          </Button>
        </div>
        <StatusLine status={status} />
      </form>

      <PostDialog
        open={openIndex !== null}
        onOpenChange={(o) => !o && setOpenIndex(null)}
        index={dialogIndex}
        post={posts[dialogIndex]}
        onSave={(p) => setPost(dialogIndex, p)}
        onClear={() => setPost(dialogIndex, null)}
      />

      <VideoDialog
        post={watchIndex === null ? null : posts[watchIndex]}
        onOpenChange={(o) => !o && setWatchIndex(null)}
        onEdit={() => {
          const i = watchIndex!
          setWatchIndex(null)
          openSlot(i)
        }}
        onDelete={() => {
          setPost(watchIndex!, null)
          setWatchIndex(null)
        }}
      />
    </main>
  )
}

function Tile({
  post,
  onEdit,
  onWatch,
  onDelete,
}: {
  post: Post | null
  onEdit: () => void
  onWatch: () => void
  onDelete: () => void
}) {
  const tile = "group relative aspect-[4/5] overflow-hidden bg-muted"
  const focus = "outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

  if (!post) {
    return (
      <button
        type="button"
        onClick={onEdit}
        className={`${tile} ${focus}`}
        aria-label="Add post"
      >
        <PlusIcon className="absolute top-1/2 left-1/2 size-6 -translate-1/2 text-muted-foreground transition-transform group-hover:scale-110" />
      </button>
    )
  }

  return (
    <div className={tile}>
      <button
        type="button"
        onClick={onWatch}
        className={`absolute inset-0 ${focus} focus-visible:ring-inset`}
        aria-label={`Watch ${post.name}`}
      >
        <video
          src={`${post.videoUrl}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          className="absolute inset-0 size-full object-cover"
        />
        <PlayIcon className="absolute top-1/2 left-1/2 size-8 -translate-1/2 fill-white text-white opacity-0 drop-shadow transition-opacity group-hover:opacity-90" />
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent p-2 pt-6 text-left text-white">
          <p className="truncate text-xs font-medium">{post.name}</p>
          <p className="truncate text-[0.65rem] opacity-80">{postMeta(post)}</p>
        </div>
      </button>
      <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          onClick={onEdit}
          aria-label={`Edit ${post.name}`}
          className="shadow-sm"
        >
          <PencilIcon />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          onClick={onDelete}
          aria-label={`Delete ${post.name}`}
          className="text-destructive shadow-sm hover:bg-destructive hover:text-white"
        >
          <Trash2Icon />
        </Button>
      </div>
    </div>
  )
}

function StatusLine({ status }: { status: SubmitStatus }) {
  switch (status.step) {
    case "idle":
      return null
    case "compressing":
      return (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Compressing video {status.current}/{status.total} “{status.name}” —{" "}
          {Math.round(status.progress * 100)}%
        </p>
      )
    case "sending":
      return (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Uploading and sending…
        </p>
      )
    case "done":
      return (
        <p
          className="text-sm text-green-600 dark:text-green-500"
          aria-live="polite"
        >
          Sent! Thanks for your submission.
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

export default App
