/** Giới hạn 1 request Edge TTS đồng thời trên worker. */
let tail: Promise<void> = Promise.resolve()

export async function withTtsConcurrency<T>(run: () => Promise<T>): Promise<T> {
  const prior = tail
  let release!: () => void
  tail = new Promise<void>((resolve) => {
    release = resolve
  })
  await prior
  try {
    return await run()
  } finally {
    release()
  }
}