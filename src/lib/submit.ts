import {
  completeUpload,
  createUpload,
  putFile,
  type UploadVideo,
} from "@/lib/api"
import type { Post } from "@/lib/posts"

export type SubmitStatus =
  | { step: "idle" }
  | {
      step: "compressing" | "uploading"
      current: number
      total: number
      name: string
      progress: number
    }
  | { step: "finishing" }
  | { step: "done" }
  | { step: "error"; message: string }

const MAX_SIZE = 300_000_000 // CreateUploadRequest size_bytes maximum
const ALLOWED_TYPES = ["video/mp4", "video/quicktime"] as const

/**
 * Compresses every video, declares the submission (one Turnstile token for
 * all videos), PUTs each file to its presigned URL, then confirms each one.
 */
export async function submitPosts(
  username: string | null,
  posts: (Post | null)[],
  turnstileToken: string,
  onStatus: (status: SubmitStatus) => void
) {
  const filled = posts.filter((p): p is Post => p !== null)
  // Loaded on demand: the encoder is large and only needed at submit time.
  const { compressVideo } = await import("@/lib/compress")

  const files: Blob[] = []
  const videos: UploadVideo[] = []
  for (const [n, post] of filled.entries()) {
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
    const type = contentType(blob, post.video.name)
    if (!type)
      throw new Error(
        `«\u00a0${post.name}\u00a0»\u00a0: seules les vidéos MP4 et MOV sont acceptées`
      )
    if (blob.size > MAX_SIZE)
      throw new Error(
        `«\u00a0${post.name}\u00a0» est trop volumineuse (300\u00a0Mo maximum)`
      )

    files.push(blob)
    videos.push({
      content_type: type,
      size_bytes: blob.size,
      boulder_name: post.name,
      grade: post.grade,
      board_id: post.board.id,
      angle: post.angle,
    })
  }

  const created = await createUpload({
    instagram_username: username,
    videos,
    turnstile_token: turnstileToken,
    consent: true,
  })

  for (const [n, { upload }] of created.videos.entries()) {
    const status = {
      step: "uploading",
      current: n + 1,
      total: filled.length,
      name: filled[n].name,
    } as const
    onStatus({ ...status, progress: 0 })
    await putFile(upload, files[n], (progress) =>
      onStatus({ ...status, progress })
    )
  }

  onStatus({ step: "finishing" })
  for (const { video_id } of created.videos)
    await completeUpload(video_id, created.upload_token)
  onStatus({ step: "done" })
}

function contentType(blob: Blob, filename: string) {
  const type = (ALLOWED_TYPES as readonly string[]).includes(blob.type)
    ? blob.type
    : // Some browsers leave File.type empty; fall back on the extension.
      /\.mp4$/i.test(filename)
      ? "video/mp4"
      : /\.mov$/i.test(filename)
        ? "video/quicktime"
        : null
  return type as UploadVideo["content_type"] | null
}
