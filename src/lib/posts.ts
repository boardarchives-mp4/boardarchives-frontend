export const BOARDS = ["Kilterboard", "Moonboard"] as const
export type Board = (typeof BOARDS)[number]

// Only the Kilterboard is adjustable; Moonboard posts carry no angle.
export const ANGLE_MIN = 0
export const ANGLE_MAX = 70
export const ANGLE_DEFAULT = 40

// Font scale with V-scale equivalents, as shown on both board apps.
export const GRADES = [
  "4/V0",
  "5/V1",
  "5+/V2",
  "6A/V3",
  "6A+/V3",
  "6B/V4",
  "6B+/V4",
  "6C/V5",
  "6C+/V5",
  "7A/V6",
  "7A+/V7",
  "7B/V8",
  "7B+/V8",
  "7C/V9",
  "7C+/V10",
  "8A/V11",
  "8A+/V12",
  "8B/V13",
  "8B+/V14",
  "8C/V15",
  "8C+/V16",
]

export type Post = {
  name: string
  grade: string
  board: Board
  angle: number | null // null for Moonboard
  video: File
  /** blob: URL for `video`; owned by the grid, revoked when replaced. */
  videoUrl: string
}

export const MAX_POSTS = 20
const COLUMNS = 3
const INITIAL_CELLS = 9

/**
 * Cells shown in the grid: 9 to start, plus a new row once every visible cell
 * is filled, up to MAX_POSTS. Rows holding a post never disappear.
 */
export function visibleCells(posts: (Post | null)[]) {
  const last = posts.findLastIndex(Boolean)
  let count = Math.max(INITIAL_CELLS, Math.ceil((last + 1) / COLUMNS) * COLUMNS)
  if (posts.slice(0, count).every(Boolean)) count += COLUMNS
  return Math.min(count, MAX_POSTS)
}

export function postMeta(post: Post) {
  return [post.grade, post.angle !== null && `${post.angle}°`, post.board]
    .filter(Boolean)
    .join(" · ")
}

/** What the server receives as the `data` field, alongside one file per post. */
export type SubmissionData = {
  username: string
  posts: {
    slot: number
    name: string
    grade: string
    board: string
    angle: number | null
    file: string
    compressed: boolean
    originalSize: number
    size: number
  }[]
}
