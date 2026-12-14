import { spawn } from 'child_process';

const processes = [];

function launch(name, cmd, args) {
  const proc = spawn(cmd, args, { stdio: 'inherit', shell: false });
  proc.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  processes.push(proc);
  return proc;
}

launch('server', 'node', ['--watch', 'server/index.js']);
launch('client', 'pnpm', ['exec', 'vite', '--config', 'client/vite.config.js']);

function shutdown() {
  for (const p of processes) {
    p.kill('SIGTERM');
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
