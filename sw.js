// Monedas: permite abrir la app sin conexión.
// Va junto a index.html y se sube una sola vez: no hay que cambiarlo en cada versión.
// Siempre pide primero la página publicada. La copia guardada solo se usa sin internet, si la red
// tarda demasiado o si la descarga llega rota, así que una versión nueva nunca se queda sin entrar.
const CAJA = 'monedas-app', ESPERA_MS = 4000;
const INICIO = new URL('./', self.location.href).href;

const guardada = async () => (await caches.open(CAJA)).match(INICIO);

async function descarga(cache = 'no-cache') {
  const r = await fetch(INICIO, { cache, redirect: 'manual' });
  if (r.type === 'opaqueredirect') return r; // la página se ha mudado: que decida el navegador
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const html = await r.text();
  if (!html.trimEnd().endsWith('</html>')) {
    if (cache !== 'reload') return descarga('reload'); // puede ser una copia rota de la caché del navegador
    throw new Error('Página incompleta');
  }
  const pagina = () => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  try { await (await caches.open(CAJA)).put(INICIO, pagina()); } catch { /* sin espacio: la app se abre igual */ }
  return pagina();
}

async function responde(peticion, red) {
  const copia = await guardada().catch(() => undefined);
  if (!copia) return red.catch(() => fetch(peticion)); // sin copia manda el navegador, con su propio error
  const tarde = new Promise(ok => setTimeout(ok, ESPERA_MS));
  return (await Promise.race([red.catch(() => null), tarde])) || copia;
}

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(descarga()); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), pagina = u.origin + u.pathname;
  // Solo la propia página. Gemini y todo lo demás van directos, sin pasar por aquí.
  if (e.request.mode !== 'navigate' || (pagina !== INICIO && pagina !== INICIO + 'index.html')) return;
  const red = descarga();
  e.waitUntil(red.catch(() => {})); // si llega tarde, se guarda para la próxima vez
  e.respondWith(responde(e.request, red));
});