import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_MEDIUM,
} from "mediabunny"

/** Longest side of the compressed video, in pixels (720p). */
const MAX_SIDE = 1280

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

/**
 * Re-encodes a video to H.264/AAC MP4 at up to 720p, in the browser.
 * Returns null when the browser can't decode the file, or when the result
 * wouldn't be smaller: the caller then sends the original. Also returns null
 * when aborted.
 */
export async function compressVideo(
  file: File,
  onProgress: (progress: number) => void,
  signal: AbortSignal
): Promise<Blob | null> {
  const input = new Input({
    source: new BlobSource(file),
    formats: ALL_FORMATS,
  })
  try {
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target: new BufferTarget(),
    })
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      video: (track) => {
        const { displayWidth: w, displayHeight: h } = track
        const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
        return {
          width: even(w * scale),
          height: even(h * scale),
          fit: "contain",
          codec: "avc",
          quality: QUALITY_MEDIUM,
          forceTranscode: true,
        }
      },
      audio: { codec: "aac", quality: QUALITY_MEDIUM },
    })
    if (!conversion.isValid) {
      console.warn("Can't compress", file.name, conversion.discardedTracks)
      return null
    }
    if (signal.aborted) return null
    signal.addEventListener("abort", () => void conversion.cancel())
    conversion.onProgress = onProgress
    await conversion.execute()

    const buffer = output.target.buffer
    if (!buffer || buffer.byteLength >= file.size) return null
    return new Blob([buffer], { type: "video/mp4" })
  } catch (error) {
    if (!signal.aborted)
      console.warn("Compression failed for", file.name, error)
    return null
  } finally {
    input.dispose()
  }
}
