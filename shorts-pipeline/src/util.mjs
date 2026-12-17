import { spawn } from 'node:child_process';

export function run(cmd, args, { input, quiet = true } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [], err = [];
    p.stdout.on('data', d => out.push(d));
    p.stderr.on('data', d => { err.push(d); if (!quiet) process.stderr.write(d); });
    p.on('error', reject);
    p.on('close', code => code === 0
      ? resolve(Buffer.concat(out))
      : reject(new Error(`${cmd} ${args.join(' ')}\n${Buffer.concat(err).toString().slice(-2000)}`)));
    if (input) p.stdin.end(input); else p.stdin.end();
  });
}

export async function durationOf(file) {
  const out = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return parseFloat(out.toString().trim());
}
