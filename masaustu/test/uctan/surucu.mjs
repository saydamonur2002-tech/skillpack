/** WebKitWebDriver için küçük istemci: W3C WebDriver HTTP çağrıları, ek bağımlılık yok. */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as bekle } from 'node:timers/promises';

export const OGE = 'element-6066-11e4-a52e-4f735466cecf';
export async function baslat({ ikili, port = 4555, env }) {
  const sur = spawn('/usr/bin/WebKitWebDriver', [`--port=${port}`], { env: { ...process.env, ...env, TAURI_AUTOMATION: 'true', TAURI_WEBVIEW_AUTOMATION: 'true' }, stdio: ['ignore', 'inherit', 'inherit'] });
  const http = async (yontem, yol, govde) => {
    const y = await fetch(`http://127.0.0.1:${port}${yol}`, { method: yontem, ...(govde ? { body: JSON.stringify(govde), headers: { 'content-type': 'application/json' } } : {}) });
    const v = (await y.json()).value;
    if (!y.ok) throw new Error(`${yontem} ${yol}: ${v.error} ${v.message}`);
    return v;
  };
  for (let i = 0; ; i += 1) { try { await http('GET', '/status'); break; } catch (e) { if (i > 50) throw e; await bekle(100); } }
  const { sessionId } = await http('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: ikili, args: [] } } } });
  const o = `/session/${sessionId}`;
  const bul = async (css) => (await http('POST', `${o}/element`, { using: 'css selector', value: css }))[OGE];
  const js = (script, ...args) => http('POST', `${o}/execute/sync`, { script, args });
  const kadar = async (ad, f, sure = 20000) => { const son = Date.now() + sure; for (;;) { let v; try { v = await f(); } catch (e) { v = null; if (Date.now() > son) throw e; } if (v) return v; if (Date.now() > son) throw new Error(`zaman aşımı: ${ad}`); await bekle(100); } };
  const TUS = { Ctrl: '\uE009', Alt: '\uE00A', Shift: '\uE008', Enter: '\uE007', Esc: '\uE00C', Tab: '\uE004', Sol: '\uE012', Sag: '\uE014', Asagi: '\uE015' };
  return {
    http, js, bul, kadar, bekle,
    tikla: async (css) => { await kadar(css, () => js('return !!document.querySelector(arguments[0])', css)); await http('POST', `${o}/element/${await bul(css)}/click`, {}); },
    metinliTikla: async (kap, metin) => { const s = `[data-e2e="${Date.now()}"]`; await kadar(`${kap} "${metin}"`, () => js(`const e=[...document.querySelectorAll(arguments[0])].filter(x=>x.offsetParent!==null&&x.textContent.trim().startsWith(arguments[1])).at(-1); if(!e) return false; document.querySelectorAll('[data-e2e]').forEach(x=>x.removeAttribute('data-e2e')); e.setAttribute('data-e2e',arguments[2]); return true;`, kap, metin, s.slice(11, -2))); await http('POST', `${o}/element/${await bul(s)}/click`, {}); },
    yaz: async (css, metin) => { await kadar(css, () => js('return !!document.querySelector(arguments[0])', css)); await http('POST', `${o}/element/${await bul(css)}/value`, { text: metin }); },
    temizle: async (css) => http('POST', `${o}/element/${await bul(css)}/clear`, {}),
    tus: async (...t) => { const k = t.map((x) => TUS[x] ?? x); await http('POST', `${o}/actions`, { actions: [{ type: 'key', id: 'k', actions: [...k.map((value) => ({ type: 'keyDown', value })), ...k.toReversed().map((value) => ({ type: 'keyUp', value }))] }] }); },
    resim: async (dosya) => writeFileSync(dosya, Buffer.from(await http('GET', `${o}/screenshot`), 'base64')),
    kapat: async () => { try { await http('DELETE', o); } finally { sur.kill(); } },
  };
}
