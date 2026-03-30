import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const colorsPath = path.join(projectRoot, 'beads_colors.json')

const raw = await fs.readFile(colorsPath, 'utf-8')
const colors = JSON.parse(raw)

if (!colors || typeof colors !== 'object') {
  throw new Error('beads_colors.json is invalid: expected object root.')
}

const entries = Object.entries(colors)
if (entries.length < 200) {
  throw new Error(`beads_colors.json expected >= 200 colors, received ${entries.length}.`)
}

for (const [code, value] of entries.slice(0, 20)) {
  const rgb = value?.rgb
  if (!Array.isArray(rgb) || rgb.length !== 3) {
    throw new Error(`Color ${code} has invalid rgb shape.`)
  }

  for (const channel of rgb) {
    if (!Number.isInteger(channel) || channel < 0 || channel > 255) {
      throw new Error(`Color ${code} has invalid rgb value ${channel}.`)
    }
  }
}

console.log(`smoke-data: OK (${entries.length} colors checked)`)


