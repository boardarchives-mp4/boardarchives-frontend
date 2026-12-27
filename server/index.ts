import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { serve } from "@hono/node-server"
import { serveStatic } from "@hono/node-server/serve-static"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import nodemailer from "nodemailer"

import {
  BOARDS,
  GRADES,
  MAX_POSTS,
  ANGLE_MAX,
  ANGLE_MIN,
  type SubmissionData,
} from "../src/lib/posts.ts"

const env = (key: string, fallback?: string) => {
  const value = process.env[key] ?? fallback
  if (value === undefined)
    throw new Error(`Missing env var ${key} (see .env.example)`)
  return value
}

const PORT = Number(env("PORT", "3001"))
const MAIL_TO = env("MAIL_TO", "louis.pasquier@outlook.com")
const MAX_UPLOAD_MB = Number(env("MAX_UPLOAD_MB", "100"))

// Without SMTP settings (local development), emails are written to outbox/ instead.
const DRY_RUN = !process.env.SMTP_HOST
const transport = DRY_RUN
  ? nodemailer.createTransport({ streamTransport: true, buffer: true })
  : nodemailer.createTransport({
      host: env("SMTP_HOST"),
      port: Number(env("SMTP_PORT", "587")),
      secure: env("SMTP_SECURE", "false") === "true",
      auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") },
    })
const MAIL_FROM = DRY_RUN
  ? "dry-run@localhost"
  : env("MAIL_FROM", "") || env("SMTP_USER")
if (DRY_RUN) console.warn("SMTP_HOST not set: emails will be saved to outbox/")

const app = new Hono()

app.post(
  "/api/submit",
  bodyLimit({
    maxSize: MAX_UPLOAD_MB * 1024 * 1024,
    onError: (c) =>
      c.json(
        { error: `Videos are too large (max ${MAX_UPLOAD_MB} MB in total)` },
        413
      ),
  }),
  async (c) => {
    const form = await c.req.formData()
    const raw = form.get("data")
    let data: SubmissionData
    try {
      data = JSON.parse(typeof raw === "string" ? raw : "")
    } catch {
      return c.json({ error: "Invalid submission" }, 400)
    }

    const videos = new Map<string, File>()
    for (const v of form.getAll("videos"))
      if (v instanceof File) videos.set(v.name, v)

    const problem = validate(data, videos)
    if (problem) return c.json({ error: problem }, 400)

    const attachments = await Promise.all(
      data.posts.map(async (p) => ({
        filename: p.file,
        content: Buffer.from(await videos.get(p.file)!.arrayBuffer()),
        contentType: videos.get(p.file)!.type || "video/mp4",
      }))
    )
    attachments.push({
      filename: "submission.json",
      content: Buffer.from(JSON.stringify(data, null, 2)),
      contentType: "application/json",
    })

    try {
      const info = await transport.sendMail({
        from: MAIL_FROM,
        to: MAIL_TO,
        subject: `New board submission from @${data.username} (${data.posts.length} post${data.posts.length > 1 ? "s" : ""})`,
        text: textBody(data),
        html: htmlBody(data),
        attachments,
      })
      if (DRY_RUN) {
        mkdirSync("outbox", { recursive: true })
        const file = `outbox/${new Date().toISOString().replace(/[:.]/g, "-")}.eml`
        writeFileSync(file, info.message as Buffer)
        console.log("Saved", file)
      }
    } catch (error) {
      console.error("sendMail failed:", error)
      return c.json(
        { error: "Couldn't send the email, please try again later" },
        502
      )
    }
    return c.json({ ok: true })
  }
)

// In production, serve the built site from the same server.
if (existsSync("dist/index.html")) {
  const index = readFileSync("dist/index.html", "utf8")
  app.use("/*", serveStatic({ root: "./dist" }))
  app.get("*", (c) => c.html(index))
}

serve({ fetch: app.fetch, port: PORT }, ({ port }) =>
  console.log(`Server listening on http://localhost:${port}`)
)

function validate(
  data: SubmissionData,
  videos: Map<string, File>
): string | null {
  if (
    typeof data?.username !== "string" ||
    !/^[A-Za-z0-9._]{1,30}$/.test(data.username)
  )
    return "Invalid Instagram username"
  if (
    !Array.isArray(data.posts) ||
    data.posts.length < 1 ||
    data.posts.length > MAX_POSTS
  )
    return "Invalid number of posts"
  for (const p of data.posts) {
    if (typeof p.name !== "string" || !p.name.trim() || p.name.length > 200)
      return "Invalid boulder name"
    if (!GRADES.includes(p.grade)) return `Invalid grade for "${p.name}"`
    if (!(BOARDS as readonly string[]).includes(p.board))
      return `Invalid board for "${p.name}"`
    const angleOk =
      p.board === "Kilterboard"
        ? Number.isInteger(p.angle) &&
          p.angle! >= ANGLE_MIN &&
          p.angle! <= ANGLE_MAX
        : p.angle === null
    if (!angleOk) return `Invalid angle for "${p.name}"`
    if (!videos.has(p.file)) return `Missing video for "${p.name}"`
  }
  return null
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

function textBody({ username, posts }: SubmissionData) {
  return [
    `Instagram: @${username}`,
    `Posts: ${posts.length}`,
    "",
    ...posts.map((p) =>
      [
        `#${p.slot} ${p.name}`,
        `  Grade: ${p.grade}`,
        `  Board: ${p.board}`,
        `  Angle: ${p.angle === null ? "—" : `${p.angle}°`}`,
        `  Video: ${p.file} (${mb(p.size)}${p.compressed ? `, compressed from ${mb(p.originalSize)}` : ", original"})`,
      ].join("\n")
    ),
  ].join("\n")
}

function htmlBody({ username, posts }: SubmissionData) {
  const esc = (s: string) =>
    s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
  const td = (s: string) =>
    `<td style="padding:6px 10px;border:1px solid #ddd">${s}</td>`
  const th = (s: string) =>
    `<th style="padding:6px 10px;border:1px solid #ddd;background:#f5f5f5;text-align:left">${s}</th>`
  const rows = posts
    .map(
      (p) =>
        `<tr>${[
          String(p.slot),
          esc(p.name),
          esc(p.grade),
          esc(p.board),
          p.angle === null ? "—" : `${p.angle}°`,
          `${esc(p.file)}<br><small>${mb(p.size)}${p.compressed ? ` (from ${mb(p.originalSize)})` : " (original)"}</small>`,
        ]
          .map(td)
          .join("")}</tr>`
    )
    .join("")
  const ig = `https://www.instagram.com/${encodeURIComponent(username)}/`
  return `<div style="font-family:system-ui,sans-serif;font-size:14px">
<p><strong>Instagram:</strong> <a href="${ig}">@${esc(username)}</a></p>
<table style="border-collapse:collapse">
<tr>${["#", "Boulder", "Grade", "Board", "Angle", "Video"].map(th).join("")}</tr>
${rows}
</table>
<p style="color:#666">Videos are attached under the file names above. A machine-readable copy is attached as submission.json.</p>
</div>`
}
