import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error('Node.js 22 이상이 필요합니다. https://nodejs.org');
  process.exit(1);
}
const require = createRequire(import.meta.url);
const port = process.env.PORT || '3000';
const address = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', '--port', port], { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: 'inherit', windowsHide: true });
child.on('error', () => { console.error('Next.js를 시작하지 못했습니다. npm.cmd install을 확인하세요.'); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code || 0; });
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
if (process.platform === 'win32') {
  let tries = 0;
  const timer = setInterval(async () => {
    if (++tries > 60 || child.exitCode !== null) { clearInterval(timer); return; }
    try {
      const response = await fetch(address, { signal: AbortSignal.timeout(1000) });
      if (response.ok) { clearInterval(timer); spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); }
    } catch { /* 서버 준비를 기다립니다. */ }
  }, 1000);
}
