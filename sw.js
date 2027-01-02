/* Blackpepper Arena — offline service worker
 * Cache name is bumped whenever the package changes.
 * - Network-first (fallback to cache) for same-origin GET HTML, JS, CSS and JSON,
 *   so every open (iPhone Safari / home screen app included) picks up the newest build
 *   without clearing site data. Fresh responses refresh the cache as they arrive.
 * - Cache-first (offline-safe) for static media: mp3 audio and icons/images.
 * - sw.js itself is left to the browser's own update check.
 */
var CACHE_NAME = 'arena-pwa-v23.7.10-20270102';
var ASSETS = [
  './',
  './index.html',
  './engine.js',
  './app.js',
  './boss.html',
  './battle-royale.html',
  './manifest.json',
  './sim.json',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './boom.mp3',
  './boom_bomber.mp3',
  './click_bomber.mp3',
  './crack.mp3',
  './crit.mp3',
  './gambler_chip.mp3',
  './gambler_chip_hit.mp3',
  './gambler_dice1.mp3',
  './gambler_dice_mid.mp3',
  './gambler_jackpot.mp3',
  './gambler_roll.mp3',
  './go.mp3',
  './hit_berserker.mp3',
  './hit_boxer_jab.mp3',
  './hit_boxer_upper.mp3',
  './hit_claw.mp3',
  './hit_clone.mp3',
  './hit_dagger.mp3',
  './hit_hammer.mp3',
  './hit_hook.mp3',
  './hit_shooter.mp3',
  './hit_spear.mp3',
  './hit_speedy.mp3',
  './hit_sword.mp3',
  './hit_thorn.mp3',
  './hit_vampire.mp3',
  './ironball_whoosh.mp3',
  './egg_breath.mp3',
  './matador_bull.mp3',
  './matador_cape.mp3',
  './rook_crossslam.mp3',
  './rook_hit.mp3',
  './rook_wall.mp3',
  './saturn_pull.mp3',
  './saturn_ring.mp3',
  './shot.mp3',
  './stick_bomber.mp3',
  './tick.mp3',
  './ult_berserker.mp3',
  './ult_boxer.mp3',
  './ult_charge.mp3',
  './ult_claw.mp3',
  './ult_clone.mp3',
  './ult_dagger.mp3',
  './ult_hammer.mp3',
  './ult_hook_chain.mp3',
  './ult_hook_slam.mp3',
  './ult_hook_throw.mp3',
  './ult_shooter.mp3',
  './ult_spear.mp3',
  './ult_speedy.mp3',
  './ult_sword.mp3',
  './ult_thorn.mp3',
  './ult_vampire.mp3',
  './ult_vampire_charge.mp3',
  './wall_bounce.mp3',
  './whoosh_berserker.mp3',
  './whoosh_hammer.mp3',
  './whoosh_hook.mp3',
  './win.mp3',
  './boss_intro.mp3',
  './tb_intro.mp3',
  './boss_bite.mp3',
  './boss_web_shot.mp3',
  './boss_web_bind.mp3',
  './boss_brood.mp3',
  './boss_pool.mp3',
  './boss_tele_up.mp3',
  './pyr_intro.mp3',
  './pyr_sweep.mp3',
  './pyr_gaze.mp3',
  './pyr_barrage.mp3',
  './pyr_pillar.mp3',
  './pyr_ring.mp3',
  './pyr_seal.mp3',
  './pyr_death.mp3',
  './min_1_wall_clock_tick.mp3',
  './hour_1_sword_slash.mp3',
  './ult_slow_2_power_down_tremolo.mp3',
  './ult_tick_1_wall_clock_loop.mp3',
  './hollow_intro.mp3',
  './hollow_tide.mp3',
  './hollow_mortar.mp3',
  './hollow_phase.mp3',
  './hollow_gear.mp3',
  './hollow_pull.mp3',
  './hollow_nova.mp3',
  './hollow_inversion.mp3',
  './hollow_death.mp3'
];

// Network-first targets: HTML documents, scripts, styles, JSON
var FRESH_RE = /\.(?:html?|js|css|json)$/i;
// Static media/icons (mp3, png, jpg, svg, ico, webp, ...) and anything else fall through to cache-first.

function isFreshTarget(req, url) {
  if (req.mode === 'navigate') return true;
  if (url.pathname === '/' || url.pathname.slice(-1) === '/') return true;
  if (FRESH_RE.test(url.pathname)) return true;
  return false;
}

function cacheable(res) {
  return !!(res && res.ok && res.type !== 'opaque');
}

// Re-issue the same-origin GET bypassing the HTTP cache (cache: 'no-cache').
// Navigation requests (mode 'navigate') are fetched by URL so the result is a plain GET.
function freshFetch(req) {
  return fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
}

function offlineResponse(status, text) {
  return new Response(text || '', {
    status: status,
    statusText: 'Offline',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}

function cacheFallback(cache, req) {
  return cache.match(req, { ignoreSearch: true }).then(function (hit) {
    if (hit) return hit;
    if (req.mode === 'navigate') return cache.match('./index.html');
    return undefined;
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) return caches.delete(key);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  // Let the browser's own service worker update check fetch sw.js directly.
  if (/\/sw\.js$/.test(url.pathname)) return;

  if (isFreshTarget(req, url)) {
    // Network-first, fall back to cache when offline / request fails.
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return freshFetch(req).then(function (res) {
          if (cacheable(res)) {
            cache.put(req, res.clone()).catch(function () {});
            return res;
          }
          return cacheFallback(cache, req).then(function (hit) {
            return hit || res;
          });
        }).catch(function () {
          return cacheFallback(cache, req).then(function (hit) {
            return hit || offlineResponse(503, 'Offline');
          });
        });
      })
    );
    return;
  }

  // Cache-first for static media/icons (and anything else), with network fallback.
  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (cacheable(res)) {
            cache.put(req, res.clone()).catch(function () {});
          }
          return res;
        }).catch(function () {
          if (req.mode === 'navigate') {
            return cache.match('./index.html').then(function (page) {
              return page || offlineResponse(503, 'Offline');
            });
          }
          return offlineResponse(504, '');
        });
      });
    })
  );
});
