// Optional offline launcher. No packages, database or external requests.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { extname } from 'node:path'

const port = Number(process.env.PORT || 2026)
const bases = Object.values(networkInterfaces())
  .flat()
  .filter((i) => !i.internal && i.family === 'IPv4')
  .map((i) => 'http://' + i.address + ':' + port)
const isPrivate = (a) => /^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)
bases.sort((a, b) => Number(isPrivate(b)) - Number(isPrivate(a)))
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}
const sessions = new Map()
const hostOnly = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
function emit(code, id, from, msg) {
  const client = sessions.get(code + '/' + id)
  if (!client) return false
  client.write('data: ' + JSON.stringify([from, msg]) + '\n\n')
  return true
}
const peer = /^(host|[a-f0-9]{24})$/
const server = createServer(async (req, res) => {
  function end(status = 404) {
    res.writeHead(status)
    res.end()
  }
  const [_, op, code, id, to] = req.url.split('/')
  if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) return end(403)
  if (
    !['localhost', '127.0.0.1', ...bases.map((b) => new URL(b).hostname)].includes(
      req.headers.host?.split(':')[0],
    )
  )
    return end(403)
  res.setHeader('Cache-Control', 'no-store')
  if (op === 'events' || op === 'send') {
    if (!/^\d{6}$/.test(code) || !peer.test(id) || (id === 'host' && !hostOnly(req))) return end(403)
    const key = code + '/' + id
    if (op === 'events' && req.method === 'GET') {
      if (sessions.has(key)) return end(409)
      res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' })
      res.write(': open\n\n')
      sessions.set(key, res)
      const timer = setInterval(() => res.write(': keepalive\n\n'), 12000)
      res.on('close', () => {
        clearInterval(timer)
        sessions.delete(key)
        if (id === 'host') {
          for (const [k, s] of sessions) if (k.startsWith(code + '/')) s.end()
        } else emit(code, 'host', id, null)
      })
      return
    }
    if (
      req.method !== 'POST' ||
      !sessions.has(key) ||
      !peer.test(to) ||
      (to === 'host') === (id === 'host') ||
      req.headers['content-type'] !== 'application/json'
    )
      return end(403)
    const chunks = []
    let size = 0
    try {
      for await (const c of req) {
        size += c.length
        if (size > (id === 'host' ? 160e6 : 32000)) return end(413)
        chunks.push(c)
      }
      return end(emit(code, to, id, Buffer.concat(chunks).toString()) ? 204 : 404)
    } catch {
      return end(400)
    }
  }
  const path = req.url.split('?')[0] === '/' ? '/index.html' : req.url.split('?')[0]
  if (!/^\/(assets\/)?[a-zA-Z0-9._-]+$/.test(path) || !mime[extname(path)]) return end()
  try {
    let b = await readFile(fileURLToPath(new URL('./docs' + path, import.meta.url)))
    if (path === '/index.html')
      b = b
        .toString()
        .replace('<head>', '<head><script>window.LAN=' + JSON.stringify(bases) + '</script>')
    res.writeHead(200, { 'Content-Type': mime[extname(path)] })
    res.end(b)
  } catch {
    end()
  }
})
server.listen(port, '0.0.0.0', () => {
  console.log('Ведущий  http://localhost:' + port)
  console.log('Для телефонов  ' + bases.join('  '))
  console.log('Оставьте это окно открытым. Для остановки нажмите Ctrl+C.')
})
