import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { type AddressInfo, connect, createServer } from 'node:net'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { Certificate } from './certificate.ts'

const frontend = join(import.meta.dirname, '..')
const TEMPORARY = ['client_body', 'proxy', 'fastcgi', 'uwsgi', 'scgi']

/** Delivers the built interface with the same rules as on a server and in Docker. */
export async function startNginx(program: string, folder: string, certificate?: Certificate) {
  await mkdir(folder)
  await symlink(join(frontend, 'dist'), join(folder, 'web'))
  await copyFile(process.env.NGINX_TYPES ?? '/etc/nginx/mime.types', join(folder, 'mime.types'))
  const rules = await readFile(join(frontend, '..', 'deploy', 'nginx-app.conf'), 'utf8')
  await writeFile(join(folder, 'nginx-app.conf'), rules.replaceAll('/opt/deck-tracker', folder))
  if (certificate) await writeFile(join(folder, 'tls.txt'), certificate.cert + certificate.key)
  const port = await findPort()
  const config = `
    daemon off;
    worker_processes 1;
    pid ${folder}/pid;
    events {}
    http {
      ${TEMPORARY.map((name) => `${name}_temp_path ${folder}/${name};`).join('\n')}
      include mime.types;
      access_log ${folder}/access.log;
      server {
        listen 127.0.0.1:${port}${certificate ? ' ssl' : ''};
        ${certificate ? `ssl_certificate ${folder}/tls.txt; ssl_certificate_key ${folder}/tls.txt;` : ''}
        set $api ${new URL(program).host};
        include nginx-app.conf;
      }
    }`
  await writeFile(join(folder, 'nginx.conf'), config)
  const log = join(folder, 'error.log')
  const nginx = spawn(String(process.env.NGINX_PATH), ['-e', log, '-p', folder, '-c', join(folder, 'nginx.conf')], {
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  const ended = once(nginx, 'close')
  while (!(await isListening(port))) {
    if (nginx.exitCode !== null) throw new Error(`nginx does not start: ${await readFile(log, 'utf8')}`)
    await wait(20)
  }
  const stop = async () => {
    nginx.kill()
    await ended
  }
  return { address: `${certificate ? 'https' : 'http'}://127.0.0.1:${port}`, stop }
}

async function findPort(): Promise<number> {
  const server = createServer()
  await once(server.listen(0, '127.0.0.1'), 'listening')
  const { port } = server.address() as AddressInfo
  await new Promise((resolve) => server.close(resolve))
  return port
}

const isListening = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.once('error', () => resolve(false))
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
  })
