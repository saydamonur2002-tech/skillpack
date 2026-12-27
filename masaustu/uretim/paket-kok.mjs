#!/usr/bin/env node
/**
 * Tek paketin içeriğini `paket/kok` altında toplar: merkez, katalog, Runner, Python ve Node.
 * Her dış parça paket/surumler.json içindeki sürüm ve özetle sabittir.
 *   SKILLPACK_FACTORY=<yerel skillpack-factory>   ağ yerine yerel depodan alır (commit yine sabit)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MASA = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEPO = resolve(MASA, '..');
const KOK = join(MASA, 'paket/kok');
const ONBELLEK = join(MASA, 'paket/.onbellek');
const surum = JSON.parse(readFileSync(join(MASA, 'paket/surumler.json'), 'utf8'));
const calistir = (komut, arg, secenek = {}) => execFileSync(komut, arg, { stdio: ['ignore', 'inherit', 'inherit'], ...secenek });
const gecici = mkdtempSync(join(tmpdir(), 'skillpack-paket-'));

async function indir({ url, sha256 }) {
  const dosya = join(ONBELLEK, sha256);
  if (!existsSync(dosya)) {
    mkdirSync(ONBELLEK, { recursive: true });
    calistir('curl', ['-fsSL', '--retry', '3', '-o', `${dosya}.yarim`, url]);
    renameSync(`${dosya}.yarim`, dosya);
  }
  const ozet = createHash('sha256').update(readFileSync(dosya)).digest('hex');
  if (ozet !== sha256) { rmSync(dosya); throw new Error(`özet uyuşmuyor: ${url}\n  beklenen ${sha256}\n  gelen    ${ozet}`); }
  return dosya;
}

try {
  rmSync(KOK, { recursive: true, force: true });
  mkdirSync(join(KOK, 'node/bin'), { recursive: true });

  // Merkez ve katalog: bu deponun kendisi.
  calistir('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund'], { cwd: join(DEPO, 'aplikasyon') });
  for (const y of ['bin', 'src', 'kopru', 'makineler', 'sozlesme', 'tanimlar', 'kayitlar.json', 'package.json', 'node_modules']) {
    cpSync(join(DEPO, 'aplikasyon', y), join(KOK, 'aplikasyon', y), { recursive: true, filter: (k) => !/__pycache__|node_modules\/\.(bin|package-lock)/.test(k) });
  }
  for (const y of ['arayuz', 'beceriler', 'planlar']) cpSync(join(DEPO, 'katalog', y), join(KOK, 'katalog', y), { recursive: true });
  cpSync(join(DEPO, 'LICENSE'), join(KOK, 'LICENSE'));

  // Runner: yalnız yürütücü modüller, sabit commit'ten.
  const fabrika = join(gecici, 'fabrika');
  calistir('git', ['clone', '-q', '--no-checkout', '--filter=blob:none', process.env.SKILLPACK_FACTORY ?? surum.runner.depo, fabrika]);
  calistir('git', ['-C', fabrika, 'checkout', '-q', surum.runner.commit, '--', 'chain/skillchain', 'chain/requirements-runtime.txt', 'chain/requirements-pdf.txt']);
  cpSync(join(fabrika, 'chain/skillchain'), join(KOK, 'runner/skillchain'), { recursive: true });

  // Python: gereksiz büyük parçalar atılır, bağımlılıklar özet denetimiyle kurulur.
  calistir('tar', ['xzf', await indir(surum.python), '-C', KOK]);
  const py = join(KOK, 'python/bin/python3.12');
  const lib = join(KOK, 'python/lib/python3.12');
  calistir(py, ['-I', '-m', 'pip', 'install', '-q', '--no-deps', '--require-hashes', '--only-binary', ':all:', '--no-compile', '--disable-pip-version-check', '--root-user-action=ignore', '-r', join(fabrika, 'chain/requirements-runtime.txt'), '-r', join(fabrika, 'chain/requirements-pdf.txt')]);
  const kurulu = JSON.parse(execFileSync(py, ['-I', '-m', 'pip', 'list', '--format', 'json', '--exclude', 'pip', '--disable-pip-version-check'])).map((p) => [p.name.toLowerCase().replaceAll('_', '-'), p.version]).sort();
  writeFileSync(join(MASA, 'paket/python-paketleri.json'), `${JSON.stringify(Object.fromEntries(kurulu), null, 1)}\n`);
  const at = (...y) => rmSync(join(...y), { recursive: true, force: true });
  for (const d of ['test', 'idlelib', 'tkinter', 'turtledemo', 'turtle.py', 'ensurepip', 'lib2to3', 'pydoc_data']) at(lib, d);
  for (const d of readdirSync(lib).filter((x) => x.startsWith('config-'))) at(lib, d);
  for (const d of readdirSync(join(lib, 'site-packages')).filter((x) => /^pip(-|$)/.test(x))) at(lib, 'site-packages', d);
  for (const d of readdirSync(join(lib, 'lib-dynload')).filter((x) => /^(_tkinter|_dbm|_test|_ctypes_test|_xxtest)/.test(x))) at(lib, 'lib-dynload', d);
  for (const d of readdirSync(join(KOK, 'python/lib')).filter((x) => /^(tcl|tk|itcl|thread|libtcl|libtk|pkgconfig)/.test(x))) at(KOK, 'python/lib', d);
  for (const d of readdirSync(join(KOK, 'python/bin')).filter((x) => x !== 'python3.12')) at(KOK, 'python/bin', d);
  for (const d of ['include', 'share']) at(KOK, 'python', d);
  for (const d of ['libpython3.12.so', 'libpython3.so']) at(KOK, 'python/lib', d);
  // Kurulu dizin salt okunur olduğundan bayt kodu burada, dosya zamanından bağımsız üretilir.
  calistir(py, ['-I', '-m', 'compileall', '-q', '--invalidation-mode', 'unchecked-hash', '-s', join(KOK), '-p', '/usr/lib/skillpack-masaustu', lib, join(KOK, 'runner')]);

  // Node: yalnız yorumlayıcı.
  calistir('tar', ['xJf', await indir(surum.node), '-C', gecici]);
  const node = join(gecici, `node-v${surum.node.surum}-linux-x64`);
  cpSync(join(node, 'bin/node'), join(KOK, 'node/bin/node'));
  cpSync(join(node, 'LICENSE'), join(KOK, 'node/LICENSE'));

  mkdirSync(join(KOK, 'bin'));
  cpSync(join(MASA, 'paket/bin/skillpack-runner-istemci'), join(KOK, 'bin/skillpack-runner-istemci'));
  writeFileSync(join(KOK, 'surumler.json'), `${JSON.stringify(surum, null, 1)}\n`);
  calistir('chmod', ['-R', 'u=rwX,go=rX', KOK]);
  calistir('du', ['-sh', KOK]);
} finally { rmSync(gecici, { recursive: true, force: true }); }
