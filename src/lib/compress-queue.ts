/**
 * Compresses videos in the background, one at a time, from the moment they are
 * added. Running several at once can exhaust the encoder or memory of a phone.
 */
type Job = {
  file: File
  abort: AbortController
  progress: number
  onProgress?: (progress: number) => void
  /** Null when the original has to be sent, see compressVideo. */
  result: Promise<Blob | null>
  resolve: (result: Blob | null) => void
  reject: (error: unknown) => void
}

const jobs = new Map<File, Job>() // Every known video, finished ones included.
let pending: Job[] = []
let running = false

/** Starts compressing a video, unless it's already queued or done. */
export function enqueueVideo(file: File) {
  let job = jobs.get(file)
  if (!job) {
    let resolve!: Job["resolve"], reject!: Job["reject"]
    const result = new Promise<Blob | null>((res, rej) => {
      resolve = res
      reject = rej
    })
    result.catch(() => {}) // Reported to compressedVideo, if it's waiting.
    job = {
      file,
      abort: new AbortController(),
      progress: 0,
      result,
      resolve,
      reject,
    }
    jobs.set(file, job)
    pending.push(job)
    void run()
  }
  return job
}

/** Waits for a video, which goes before the other ones still waiting. */
export function compressedVideo(
  file: File,
  onProgress: (progress: number) => void
) {
  const job = enqueueVideo(file)
  job.onProgress = onProgress
  onProgress(job.progress)
  if (pending.includes(job))
    pending = [job, ...pending.filter((j) => j !== job)]
  return job.result
}

/** Forgets a video, stopping its compression if needed. */
export function cancelVideo(file: File) {
  const job = jobs.get(file)
  if (!job) return
  jobs.delete(file)
  pending = pending.filter((j) => j !== job)
  job.abort.abort()
  job.resolve(null)
}

export function cancelAllVideos() {
  for (const file of [...jobs.keys()]) cancelVideo(file)
}

async function run() {
  if (running) return
  running = true
  for (let job = pending.shift(); job; job = pending.shift()) {
    const { file, abort, resolve, reject } = job
    try {
      // Loaded on demand: the encoder is large.
      const { compressVideo } = await import("@/lib/compress")
      resolve(
        await compressVideo(
          file,
          (progress) => {
            job.progress = progress
            job.onProgress?.(progress)
          },
          abort.signal
        )
      )
    } catch (error) {
      // The encoder couldn't be loaded: try again at submit time.
      if (jobs.get(file) === job) jobs.delete(file)
      reject(error)
    }
  }
  running = false
}
