import type { Post, SubmissionData } from "@/lib/posts"

export type SubmitStatus =
  | { step: "idle" }
  | {
      step: "compressing"
      current: number
      total: number
      name: string
      progress: number
    }
  | { step: "sending" }
  | { step: "done" }
  | { step: "error"; message: string }

export async function submitPosts(
  username: string,
  posts: (Post | null)[],
  onStatus: (status: SubmitStatus) => void
) {
  const filled = posts.flatMap((p, i) => (p ? [{ post: p, slot: i + 1 }] : []))
  const form = new FormData()
  const data: SubmissionData = { username, posts: [] }
  const used = new Set<string>()
  // Loaded on demand: the encoder is large and only needed at submit time.
  const { compressVideo } = await import("@/lib/compress")

  for (const [n, { post, slot }] of filled.entries()) {
    const status = {
      step: "compressing",
      current: n + 1,
      total: filled.length,
      name: post.name,
    } as const
    onStatus({ ...status, progress: 0 })
    const compressed = await compressVideo(post.video, (progress) =>
      onStatus({ ...status, progress })
    )

    const blob = compressed ?? post.video
    const ext = compressed ? "mp4" : extension(post.video.name)
    const file = uniqueName(fileSafe(post.name), ext, used)

    form.append("videos", blob, file)
    data.posts.push({
      slot,
      name: post.name,
      grade: post.grade,
      board: post.board,
      angle: post.angle,
      file,
      compressed: compressed !== null,
      originalSize: post.video.size,
      size: blob.size,
    })
  }

  form.append("data", JSON.stringify(data))
  onStatus({ step: "sending" })

  const res = await fetch("/api/submit", { method: "POST", body: form })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error ?? `Server error (${res.status})`)
  }
  onStatus({ step: "done" })
}

/** Keeps the boulder name readable, only dropping characters filesystems reject. */
function fileSafe(name: string) {
  const safe = name
    .replace(/[/\\:*?"<>|\p{Cc}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
  return safe.slice(0, 100) || "boulder"
}

function extension(filename: string) {
  const match = /\.([A-Za-z0-9]{1,5})$/.exec(filename)
  return match ? match[1].toLowerCase() : "mp4"
}

/** Two boulders with the same name become "Name.mp4" and "Name (2).mp4". */
function uniqueName(base: string, ext: string, used: Set<string>) {
  let name = `${base}.${ext}`
  for (let i = 2; used.has(name.toLowerCase()); i++)
    name = `${base} (${i}).${ext}`
  used.add(name.toLowerCase())
  return name
}
