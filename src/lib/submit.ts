import {
  completeUpload,
  createUpload,
  putFile,
  type UploadVideo,
} from "@/lib/api"
import { compressedVideo } from "@/lib/compress-queue"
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
  | { step: "captcha" }
  | { step: "sending" }
  | { step: "finishing" }
  | { step: "done" }
  // canRetry: the videos are compressed, only the request has to be sent again.
  | { step: "error"; message: string; canRetry?: boolean }

/** Compressed videos, ready to be declared and uploaded. */
export type PreparedPosts = { files: Blob[]; videos: UploadVideo[] }

const MAX_SIZE = 300_000_000 // CreateUploadRequest size_bytes maximum
const ALLOWED_TYPES = ["video/mp4", "video/quicktime"] as const

/**
 * Waits for the compression of every video, started when each one was added
 * (see compress-queue.ts). Done before the captcha, because Turnstile tokens
 * expire after 5 minutes and compression can take longer.
 */
export async function preparePosts(
  posts: (Post | null)[],
  onStatus: (status: SubmitStatus) => void
): Promise<PreparedPosts> {
  const filled = posts.filter((p): p is Post => p !== null)
  const files: Blob[] = []
  const videos: UploadVideo[] = []
  for (const [n, post] of filled.entries()) {
    const status = {
      step: "compressing",
      current: n + 1,
      total: filled.length,
      name: post.name,
    } as const
    const compressed = await compressedVideo(post.video, (progress) =>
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

  return { files, videos }
}

/**
 * Declares the submission (one Turnstile token for all videos), PUTs each file
 * to its presigned URL, then confirms each one.
 */
export async function sendPosts(
  username: string | null,
  { files, videos }: PreparedPosts,
  songId: string | null,
  turnstileToken: string,
  onStatus: (status: SubmitStatus) => void
) {
  onStatus({ step: "sending" })
  const created = await createUpload({
    instagram_username: username,
    videos,
    // Instagram has no songs on carousels.
    song_id: videos.length === 1 ? songId : null,
    turnstile_token: turnstileToken,
    consent: true,
  })

  for (const [n, { upload }] of created.videos.entries()) {
    const status = {
      step: "uploading",
      current: n + 1,
      total: videos.length,
      name: videos[n].boulder_name,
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
