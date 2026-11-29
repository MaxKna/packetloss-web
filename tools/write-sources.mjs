#!/usr/bin/env node
// Schreibt public/content/sources.json: die Quellen, die die Web-App zur Laufzeit lädt.
// Eine Quelle ist ein Ordner mit gültiger Kennung und manifest.json.
import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'content')
const valid = (id) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)
const sources = readdirSync(dir, { withFileTypes: true })
  .filter((d) => (d.isDirectory() || d.isSymbolicLink()) && valid(d.name) && existsSync(join(dir, d.name, 'manifest.json')))
  .map((d) => d.name)
  .sort()
writeFileSync(join(dir, 'sources.json'), JSON.stringify({ sources }, null, 1) + '\n')
console.log(`sources.json: ${sources.join(', ') || '(keine)'}`)
