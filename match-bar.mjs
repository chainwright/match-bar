#!/usr/bin/env node
// Where do your embedding model's scores sit, and which match bar separates questions you can answer from ones you can't?
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'

const HELP = `match-bar --url http://127.0.0.1:12434/engines/v1 --model ai/mxbai-embed-large

Embeds articles and questions through any OpenAI-compatible /embeddings endpoint
and shows what each match bar keeps and lets through.

  --bar 0.45             the bar you use now
  --articles file.json   [{ "question": "", "answer": "" }]
  --questions file.json  { "asked": [{ "q": "", "article": 0 }], "uncovered": [{ "q": "" }] }
  --query-prefix, --article-prefix   text some models want in front
  --key-env NAME         environment variable that holds the API key
  --json                 every score, for your own plots

Without files it uses 48 GitHub help articles and 240 questions from this repository.`

let o
try { o = parseArgs({ options: { url: { type: 'string' }, model: { type: 'string' }, bar: { type: 'string', default: '0.45' }, articles: { type: 'string' }, questions: { type: 'string' }, 'query-prefix': { type: 'string', default: '' }, 'article-prefix': { type: 'string', default: '' }, 'key-env': { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } }).values } catch (e) { console.error(e.message); process.exit(2) }
if (o.help || !o.url || !o.model) { console.log(HELP); process.exit(o.help ? 0 : 2) }
if (Boolean(o.articles) !== Boolean(o.questions)) { console.error('Give both --articles and --questions, or neither.'); process.exit(2) }
const now = Number(o.bar)
if (!(now > 0 && now < 1)) { console.error('--bar is a number between 0 and 1'); process.exit(2) }
const read = (f, d) => JSON.parse(fs.readFileSync(f || path.join(import.meta.dirname, 'data', d), 'utf8'))
const articles = read(o.articles, 'articles.json'), { asked, uncovered } = read(o.questions, 'questions.json')
for (const a of asked) if (!articles[a.article]) { console.error(`"${a.q}" points at article ${a.article}, which is not in the file`); process.exit(2) }

async function embed(texts) {
  const out = []
  for (let i = 0; i < texts.length; i += 16) {
    const r = await fetch(o.url.replace(/\/$/, '') + '/embeddings', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(o['key-env'] && { Authorization: `Bearer ${process.env[o['key-env']]}` }) }, body: JSON.stringify({ model: o.model, input: texts.slice(i, i + 16) }) }).catch((e) => { console.error(`Could not reach ${o.url}: ${e.cause?.code || e.message}`); process.exit(1) })
    if (!r.ok) { console.error(`The endpoint answered ${r.status}: ${(await r.text()).slice(0, 300)}`); process.exit(1) }
    out.push(...(await r.json()).data.sort((a, b) => a.index - b.index).map((d) => { const n = Math.hypot(...d.embedding); return d.embedding.map((x) => x / n) }))
  }
  return out
}
const A = await embed(articles.map((a) => `${o['article-prefix']}${a.question}\n\n${a.answer}`))
const all = [...asked, ...uncovered], V = await embed(all.map((q) => o['query-prefix'] + q.q))
const rows = all.map((q, i) => {
  const s = A.map((a) => a.reduce((t, x, k) => t + x * V[i][k], 0)), order = s.map((_, k) => k).sort((a, b) => s[b] - s[a])
  return { ...q, covered: i < asked.length, best: order[0], score: s[order[0]], rank: q.article === undefined ? null : order.indexOf(q.article) + 1 }
})
const yes = rows.filter((r) => r.covered), no = rows.filter((r) => !r.covered), at = (b) => ({ bar: b, kept: yes.filter((r) => r.score >= b).length, through: no.filter((r) => r.score >= b).length })
// The bar where the share of answerable questions kept, less the share of the others let through, is largest.
const gain = (x) => x.kept / yes.length - x.through / no.length
const best = Array.from({ length: 91 }, (_, i) => at((i + 5) / 100)).reduce((a, b) => (gain(b) > gain(a) + 1e-9 ? b : a))
if (o.json) { console.log(JSON.stringify({ model: o.model, now: at(now), best, rows }, null, 1)); process.exit(0) }

console.log(`\n${o.model}, ${articles.length} articles, ${yes.length} questions they answer, ${no.length} they don't\n\nBest score per question   ▒ answered by an article   █ not covered\n`)
for (let b = 0; b < 20; b++) {
  const lo = b / 20, n = (l) => l.filter((r) => r.score >= lo && r.score < lo + 0.05).length, y = n(yes), z = n(no)
  if (y || z || Math.abs(lo - now) < 0.001) console.log(`${lo.toFixed(2)} ${Math.abs(lo - now) < 0.025 && lo <= now + 1e-9 ? '→' : ' '} ${'▒'.repeat(y)}${'█'.repeat(z)}`)
}
const kinds = [...new Set(no.map((r) => r.kind).filter(Boolean))]
const split = (b) => (kinds.length > 1 ? ` (${kinds.map((k) => `${no.filter((r) => r.kind === k && r.score >= b).length} ${k}`).join(', ')})` : '')
const pc = (a, b) => `${a} of ${b}`
console.log(`\n${'bar'.padEnd(6)}${'answerable kept'.padEnd(20)}not covered, let through`)
for (const b of [...new Set([now, best.bar, ...[-0.1, -0.05, 0.05, 0.1].map((d) => Math.round((best.bar + d) * 100) / 100)])].filter((b) => b > 0 && b < 1).sort()) { const x = at(b); console.log(`${b.toFixed(2).padEnd(6)}${pc(x.kept, yes.length).padEnd(20)}${(pc(x.through, no.length) + split(b)).padEnd(kinds.length > 1 ? 32 : 0)}${b === now ? '   ← yours' : ''}${b === best.bar ? '   ← separates best' : ''}`) }
console.log(`\nRight article first: ${pc(yes.filter((r) => r.rank === 1).length, yes.length)}. In the first three: ${pc(yes.filter((r) => r.rank <= 3).length, yes.length)}.\n`)
