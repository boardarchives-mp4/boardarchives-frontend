/**
 * Client for the API described in openapi.yaml. Types mirror its schemas.
 * In development, Vite proxies /v1 to the backend (see vite.config.ts).
 */
const BASE = (import.meta.env.VITE_API_URL || "/v1").replace(/\/$/, "")

// ---- Schemas ---------------------------------------------------------------

export type Board = {
  id: string
  name: string
  angle: { min: number; max: number; default: number } | null
}

export type UploadVideo = {
  content_type: "video/mp4" | "video/quicktime"
  size_bytes: number
  boulder_name: string
  grade?: string | null
  board_id: string
  angle: number | null
}

export type SongRef = { id: string; title: string; artist: string }

export type Song = SongRef & {
  duration_seconds: number
  cover_url: string | null
  preview_url: string | null
}

export type CreateUploadRequest = {
  instagram_username?: string | null
  videos: UploadVideo[]
  /** Only with a single video. */
  song_id?: string | null
  message?: string
  turnstile_token: string
  consent: true
}

export type PresignedUpload = {
  url: string
  method: "PUT"
  headers: Record<string, string>
  expires_at: string
}

export type CreateUploadResponse = {
  submission_id: string
  upload_token: string
  videos: { video_id: string; upload: PresignedUpload }[]
}

export type UploadStatus = {
  video_id: string
  status:
    | "pending_upload"
    | "processing"
    | "in_review"
    | "published"
    | "rejected"
    | "failed"
    | "expired"
    | "removed"
  instagram_url?: string | null
}

export type Moderator = { id: string; email: string; display_name: string }

export const VIDEO_STATUSES = [
  "pending_review",
  "processing",
  "approved",
  "publishing",
  "published",
  "processing_failed",
  "publishing_failed",
  "rejected",
  "pending_upload",
  "expired",
  "removed",
] as const
export type VideoStatus = (typeof VIDEO_STATUSES)[number]

export type Video = {
  id: string
  submission_id: string
  status: VideoStatus
  instagram_username?: string | null
  boulder_name: string
  grade?: string | null
  board: { id: string; name: string }
  angle: number | null
  song: SongRef | null
  message?: string | null
  size_bytes: number
  duration_seconds?: number | null
  width?: number | null
  height?: number | null
  created_at: string
  updated_at: string
}

export type VideoDetail = Video & {
  preview_url?: string | null
  caption?: string | null
  instagram_url?: string | null
  reviewed_by?: string | null
  reviewed_at?: string | null
  rejection_reason?: string | null
  rejection_note?: string | null
  last_error?: string | null
}

/** Its videos are in the order of the carousel. */
export type Submission = { id: string; videos: VideoDetail[] }

export const REJECTION_REASONS = [
  "off_topic",
  "low_quality",
  "privacy",
  "harassment",
  "copyright",
  "illegal_content",
  "spam",
  "other",
] as const
export type RejectionReason = (typeof REJECTION_REASONS)[number]

export const TAKEDOWN_STATUSES = ["open", "removed", "declined"] as const
export type TakedownStatus = (typeof TAKEDOWN_STATUSES)[number]

export type Takedown = {
  id: string
  status: TakedownStatus
  video_id?: string | null
  instagram_url: string
  reason: string
  details?: string | null
  contact_email?: string | null
  created_at: string
  resolved_at?: string | null
}

export type Page<T> = { items: T[]; next_cursor: string | null }

// ---- Errors ----------------------------------------------------------------

/** An RFC 9457 problem, or a network failure (status 0). */
export class ApiError extends Error {
  readonly status: number
  readonly type: string
  readonly errors: { field: string; message: string }[]

  constructor(
    status: number,
    type: string,
    message: string,
    errors: { field: string; message: string }[] = []
  ) {
    super(message)
    this.status = status
    this.type = type
    this.errors = errors
  }
}

async function request<T>(
  path: string,
  init: RequestInit & { json?: unknown } = {}
): Promise<T> {
  const { json, ...rest } = init
  const headers = new Headers(rest.headers)
  if (json !== undefined) headers.set("Content-Type", "application/json")
  let res: Response
  try {
    res = await fetch(BASE + path, {
      ...rest,
      headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      // Sends the moderator session cookie, also when the API is on another origin.
      credentials: "include",
    })
  } catch {
    throw new ApiError(0, "network", "Impossible de joindre le serveur")
  }
  if (!res.ok) throw await toError(res)
  if (res.status === 204 || res.headers.get("Content-Length") === "0")
    return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

async function toError(res: Response) {
  const body = await res.json().catch(() => null)
  const retry = res.headers.get("Retry-After")
  let message: string =
    body?.detail ?? body?.title ?? `Erreur du serveur (${res.status})`
  if (res.status === 429)
    message = retry
      ? `Trop de requêtes, réessayez dans ${retry}\u00a0s`
      : "Trop de requêtes, réessayez plus tard"
  return new ApiError(
    res.status,
    body?.type ?? "about:blank",
    message,
    body?.errors
  )
}

const query = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== "") q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ""
}

// ---- Public ----------------------------------------------------------------

export const listBoards = () =>
  request<{ items: Board[] }>("/boards").then((r) => r.items)

/** The trending songs when `q` is empty. */
export const searchSongs = (q: string) =>
  request<{ items: Song[] }>(`/songs${query({ q })}`).then((r) => r.items)

export const createUpload = (body: CreateUploadRequest) =>
  request<CreateUploadResponse>("/uploads", { method: "POST", json: body })

export const completeUpload = (videoId: string, token: string) =>
  request<UploadStatus>(`/uploads/${videoId}/complete`, {
    method: "POST",
    headers: { "X-Upload-Token": token },
  })

/** PUTs a file to its presigned URL, reporting progress from 0 to 1. */
export function putFile(
  upload: PresignedUpload,
  file: Blob,
  onProgress: (progress: number) => void
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(upload.method, upload.url)
    for (const [k, v] of Object.entries(upload.headers))
      xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) =>
      e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(
            new ApiError(
              xhr.status,
              "upload",
              `Échec de l’envoi (${xhr.status})`
            )
          )
    xhr.onerror = () =>
      reject(
        new ApiError(0, "network", "Échec de l’envoi, vérifiez votre connexion")
      )
    xhr.send(file)
  })
}

// ---- Moderators ------------------------------------------------------------

export const login = (email: string, password: string) =>
  request<Moderator>("/auth/login", {
    method: "POST",
    json: { email, password },
  })

export const logout = () => request<void>("/auth/logout", { method: "POST" })

export const getCurrentModerator = () => request<Moderator>("/auth/me")

export const listVideos = (status: VideoStatus, cursor?: string) =>
  request<Page<Video>>(`/moderation/videos${query({ status, cursor })}`)

export const getVideo = (id: string) =>
  request<VideoDetail>(`/moderation/videos/${id}`)

export const getSubmission = (id: string) =>
  request<Submission>(`/moderation/submissions/${id}`)

/**
 * Makes one post of `video_ids`, which must be all the videos to review.
 * Without `song_id` the uploader's song is kept; null removes it.
 */
export const approveSubmission = (
  id: string,
  body: { video_ids: string[]; caption: string; song_id?: string | null }
) =>
  request<Submission>(`/moderation/submissions/${id}/approve`, {
    method: "POST",
    json: body,
  })

export const rejectVideo = (
  id: string,
  reason: RejectionReason,
  note?: string
) =>
  request<Video>(`/moderation/videos/${id}/reject`, {
    method: "POST",
    json: { reason, note: note || undefined },
  })

export const retryVideo = (id: string) =>
  request<Video>(`/moderation/videos/${id}/retry`, { method: "POST" })

export const listTakedowns = (status: TakedownStatus, cursor?: string) =>
  request<Page<Takedown>>(
    `/moderation/takedown-requests${query({ status, cursor })}`
  )

export const resolveTakedown = (
  id: string,
  decision: "removed" | "declined",
  note?: string
) =>
  request<Takedown>(`/moderation/takedown-requests/${id}/resolve`, {
    method: "POST",
    json: { decision, note: note || undefined },
  })

/** French labels for the statuses and reasons of the API. */
const LABELS: Record<string, string> = {
  // Video statuses
  pending_review: "À valider",
  processing: "En traitement",
  approved: "Approuvée",
  publishing: "En cours de publication",
  published: "Publiée",
  processing_failed: "Échec du traitement",
  publishing_failed: "Échec de la publication",
  rejected: "Refusée",
  pending_upload: "En attente d’envoi",
  expired: "Expirée",
  removed: "Retirée",
  // Takedown statuses
  open: "Ouverte",
  declined: "Rejetée",
  // Rejection and takedown reasons
  off_topic: "Hors sujet",
  low_quality: "Mauvaise qualité",
  privacy: "Vie privée",
  i_am_in_the_video: "Je suis dans la vidéo",
  harassment: "Harcèlement",
  copyright: "Droits d’auteur",
  illegal_content: "Contenu illégal",
  spam: "Spam",
  other: "Autre",
}

/** "pending_review" → "À valider"; unknown values are only made readable. */
export const humanize = (value: string) =>
  LABELS[value] ??
  value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ")
