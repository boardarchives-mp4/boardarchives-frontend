import type { Video } from "@/lib/api"

/** Suggested caption of a post: one line per video, in carousel order. */
export function defaultCaption(videos: Video[]) {
  const lines = videos.map(describe)
  const numbered =
    lines.length > 1 ? lines.map((l, i) => `${i + 1}. ${l}`) : lines
  // The videos of a post come from one submission, so from one person.
  const username = videos[0]?.instagram_username
  return [...numbered, ...(username ? [`🎥 @${username}`] : [])].join("\n")
}

function describe(v: Video) {
  const angle = v.angle !== null ? ` @ ${v.angle}°` : ""
  const grade = v.grade ? ` (${v.grade})` : ""
  return `${v.boulder_name}${grade} sur ${v.board.name}${angle}`
}
