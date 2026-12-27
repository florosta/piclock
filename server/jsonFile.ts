import { closeSync, fsyncSync, openSync, renameSync, writeFileSync } from 'fs'

// Written beside the real file, then renamed over it: a power cut leaves the old
// file or the new one, never half of one.
export function writeJson(file: string, data: unknown) {
  const tmp = `${file}.tmp`
  const fd = openSync(tmp, 'w')
  try {
    writeFileSync(fd, JSON.stringify(data, null, 2))
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  renameSync(tmp, file)
}
