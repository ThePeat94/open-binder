import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'

const THREADS = Number(process.env.THREADS ?? 3)

type Job = { task: string; offset: number; step: number; count: number; shared: SharedArrayBuffer | undefined }

/** Runs a task of the file for every number below `count`, spread over a few threads with the same arguments. */
export async function parallel<T>(file: string, task: string, count: number, shared?: SharedArrayBuffer): Promise<T[]> {
  const step = Math.min(count, THREADS)
  const results = new Array<T>(count)
  let missing = count
  await Promise.all(
    Array.from({ length: step }, (_, offset) => {
      const worker = new Worker(file, {
        workerData: { task, offset, step, count, shared } satisfies Job,
        argv: process.argv.slice(2),
      })
      return new Promise<void>((resolve, reject) => {
        worker.on('message', ({ index, result }: { index: number; result: T }) => {
          results[index] = result
          missing--
          if (index + step >= count) void worker.terminate()
        })
        worker.on('error', reject)
        worker.on('exit', () => resolve())
      })
    }),
  )
  if (missing) throw new Error(`${missing} results are missing.`)
  return results
}

type Work = (index: number) => unknown

/** Defines a task in a file that `parallel` loads. `prepare` runs once in each thread. */
export async function defineTask(
  name: string,
  prepare: (shared: SharedArrayBuffer) => Work | Promise<Work>,
): Promise<void> {
  const job = workerData as Job | null
  if (isMainThread || job?.task !== name) return
  const work = await prepare(job.shared as SharedArrayBuffer)
  for (let index = job.offset; index < job.count; index += job.step) {
    parentPort?.postMessage({ index, result: await work(index) })
  }
}
