import { readFileSync, lstatSync, realpathSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Exact application/test closure, not a recursive repository publication.
export const requiredFiles = [
  '.gitignore', '.dockerignore', '.npmrc', '.nvmrc', 'README.md', 'package.json', 'package-lock.json', 'Dockerfile', 'compose.yaml',
  'index.html', 'login.html', 'css/styles.css', 'js/app.js', 'js/core.mjs', 'js/report-age.mjs', 'js/login.js', 'js/api.mjs', 'js/theme.mjs',
  ...['app', 'auth-config', 'auth', 'db', 'passwords', 'rate-limit', 'report-limits', 'reports', 'security', 'session-store', 'start'].map(n => `server/${n}.mjs`), 'server/schema.sql',
  ...['create-user', 'check-auth', 'check-reports', 'docker-healthcheck', 'docker-native-probe', 'docker-runtime-check', 'test-frontend', 'test-frontend-browser', 'test-original', 'test-reports-original'].map(n => `scripts/${n}.mjs`),
  'tests/run-tests.mjs',
  ...['auth-foundation.test', 'auth-support', 'auth.test', 'base.test', 'frontend-public.test', 'report-age.test', 'reports-cli.test', 'reports-support', 'reports-write-query.test', 'reports.test'].map(n => `tests/backend/${n}.mjs`),
  ...['browser.test', 'compat.test', 'support'].map(n => `tests/frontend/${n}.mjs`),
  'tests/docker/deployment.test.mjs', 'tests/docker/runtime-transport.test.mjs',
  'evidence/actividad-2/backend-base/original/manifest.json',
  ...['index.html', 'css/styles.css', 'js/app.js', 'js/core.mjs', 'tests/run-tests.mjs', 'evidence/informe-pruebas.md', 'evidence/test-console.txt', 'evidence/test-results.json'].map(n => `evidence/actividad-2/backend-base/original/${n}`),
  'evidence/informe-pruebas.md', 'evidence/test-console.txt', 'evidence/test-results.json',
  '.github/workflows/ci-cd.yml', 'docs/actividad-2-cicd.md', 'evidence/actividad-2/cicd/README.md',
  'scripts/ci/safety.mjs', 'scripts/ci/pipeline.mjs', 'scripts/ci/docker-delivery.mjs', 'scripts/ci/publication-proposal.mjs', 'scripts/ci/local-proof.mjs', 'scripts/ci/artifacts.mjs', 'tests/ci/pipeline.test.mjs',
  'scripts/ci/browser-diagnostics.mjs', 'tests/ci/browser-diagnostics.test.mjs', 'docs/actividad-2-cronologia-tdd.md',
  'docs/fase-2-antiguedad.md',
  'docs/actividad-2-planificacion.md', 'docs/actividad-2-backend.md', 'docs/actividad-2-autenticacion.md', 'docs/actividad-2-api-reportes.md', 'docs/actividad-2-integracion-frontend.md', 'docs/actividad-2-docker.md',
];
const forbidden = /(?:^|\/)(?:\.env(?:\..*)?|node_modules|\.git|private|\.cache|screenshots|runs)(?:\/|$)|\.(?:db|sqlite3?|pem|key|p12|har|zip|log|tar|gz)$/i;
export function inspectFiles(root, paths) {
  const base = realpathSync(root);
  if (new Set(paths).size !== paths.length) throw Error('Duplicate publication path');
  return paths.map(path => {
    if (path.startsWith('/') || path.split('/').some(p => p === '..' || p === '.') || forbidden.test(path)) throw Error(`Forbidden publication path: ${path}`);
    const full = resolve(base, path); const stat = lstatSync(full);
    if (!stat.isFile() || stat.isSymbolicLink() || relative(base, realpathSync(full)).startsWith('..')) throw Error(`Unsafe publication file: ${path}`);
    // Reject symlink ancestors too, even if they currently point within the root.
    let parent = dirname(full); while (parent !== base) { if (lstatSync(parent).isSymbolicLink()) throw Error('Symlink ancestor'); parent = dirname(parent); }
    const data = readFileSync(full); const text = data.toString('utf8');
    // Names such as password/SESSION_SECRET in test code are not credentials.
    if (/gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|AKIA[A-Z0-9]{16}|(?:password|session_secret|access_token)\s*[:=]\s*["'][A-Za-z0-9+/_=-]{32,}["']/i.test(text) || data.includes(0)) throw Error(`Sensitive or binary publication content: ${path}`);
    return { path, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), reason: path.includes('/original/') || /^evidence\/(informe|test-)/.test(path) ? 'immutable regression fixture' : path.startsWith('tests/') ? 'test dependency closure' : path.startsWith('docs/') || path.endsWith('README.md') ? 'student documentation' : 'application, runtime or CI dependency' };
  });
}
export function candidatePaths(root) {
  const performance = ['scripts/performance', 'tests/performance'].flatMap(dir => readdirSync(resolve(root, dir)).filter(p => p.endsWith('.mjs')).map(p => `${dir}/${p}`));
  if (!performance.some(p => p.startsWith('scripts/')) || !performance.some(p => p.startsWith('tests/'))) throw Error('Performance unit incomplete');
  return [...requiredFiles, ...performance, 'evidence/actividad-2/rendimiento/README.md'].sort();
}
export function generate(root = process.cwd()) {
  const entries = inspectFiles(root, candidatePaths(root));
  const git = args => { const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' }); if (r.status) throw Error('Read-only git inspection failed'); return r.stdout; };
  const tracked = new Set(git(['ls-files', '-z']).split('\0'));
  const modified = new Set(git(['diff', '--name-only', '-z']).split('\0'));
  for (const entry of entries) entry.status = !tracked.has(entry.path) ? 'untracked' : modified.has(entry.path) ? 'modified' : 'tracked';
  const output = resolve(root, 'evidence/actividad-2/cicd/publication'); mkdirSync(output, { recursive: true });
  writeFileSync(`${output}/manifest.json`, JSON.stringify({ kind: 'proposal-only', humanApprovalRequired: true, securityCertification: false, entries }, null, 2) + '\n');
  const quote = s => "'" + s.replaceAll("'", "'\\''") + "'";
  writeFileSync(`${output}/commands.txt`, '# PROPOSAL ONLY. Large accumulated changes: approve EVERY file first. No command has been executed.\n# Historical evidence stays local; this manifest includes only 12 mandatory fixture files.\n' + `git add -- ${entries.map(e => quote(e.path)).join(' ')}\n` + "git commit -m 'ci: configurar validación y entrega académica de PulsoMX'\n" + 'git push origin actividad-2-seguridad-devops\n');
  writeFileSync(`${output}/review.md`, '# Publicación propuesta, NO ejecutada\n\nRevisar cada archivo, especialmente los 12 fixtures históricos. La detección automática no certifica ausencia de secretos. Historial ODD, bases, cachés, logs, capturas y tar de imagen quedan fuera.\n\n| Archivo | Estado | Bytes | SHA-256 | Motivo |\n|---|---|---:|---|---|\n' + entries.map(e => `| ${e.path} | ${e.status} | ${e.bytes} | ${e.sha256} | ${e.reason} |`).join('\n') + '\n');
  return entries;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify({ proposedFiles: generate().length, approvalRequired: true })); }
  catch { console.error('Publication proposal blocked: required file missing, unsafe or incomplete.'); process.exitCode = 1; }
}
