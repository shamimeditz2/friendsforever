/* Friends Forever Association (FFA-17) — Background Web Push Service Worker */

const META_CACHE = 'ffa17-notif-meta-v2';
const MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function getDhakaParts() {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const parts = fmt.split('-').map(Number);
  return { year: parts[0], month: parts[1], day: parts[2], dateIso: fmt };
}

self.addEventListener('push', (event) => {
  let payload = {
    title: '🔔 Friends Forever Association (FFA-17)',
    body: 'নতুন আপডেট রয়েছে। বিস্তারিত দেখতে ক্লিক করুন।',
    tag: `ffa-push-${Date.now()}`,
    url: '/',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' && parsed.title ? parsed.title : payload.title,
          body: typeof parsed.body === 'string' && parsed.body ? parsed.body : payload.body,
          tag: typeof parsed.tag === 'string' && parsed.tag ? parsed.tag : payload.tag,
          url: typeof parsed.url === 'string' && parsed.url ? parsed.url : '/',
        };
      }
    } catch {
      try {
        const text = event.data.text();
        if (text) payload.body = text;
      } catch {
        // ignore parse errors
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      vibrate: [200, 100, 200],
      data: { url: payload.url || '/' },
    })
  );
});

async function handlePeriodicMonthlyReminder() {
  if (self.Notification && self.Notification.permission !== 'granted') {
    return;
  }
  const { year, month, day, dateIso } = getDhakaParts();
  if (day < 1 || day > 10) {
    return;
  }

  try {
    const cache = await caches.open(META_CACHE);
    const cached = await cache.match('/_ffa_last_monthly_day');
    if (cached) {
      const lastIso = await cached.text();
      if (lastIso === dateIso) {
        return;
      }
    }
    await cache.put('/_ffa_last_monthly_day', new Response(dateIso));
  } catch {
    // Proceed even if Cache API is unavailable
  }

  const monthName = MONTHS_BN[(month || 1) - 1] || '';
  await self.registration.showNotification('📢 মাসিক অনুদান রিমাইন্ডার (১–১০ তারিখ)', {
    body: `চলতি ${monthName} ${year}-এর অনুদান দেওয়ার সময় চলছে। সামর্থ্য অনুযায়ী অংশগ্রহণ করে মানবতার পাশে দাঁড়ান — FFA-17`,
    tag: `ffa-monthly-${dateIso}`,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    vibrate: [200, 100, 200],
    data: { url: '/?page=payment' },
  });
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'ffa-monthly-reminder') {
    event.waitUntil(handlePeriodicMonthlyReminder());
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = (event.notification.data && event.notification.data.url) || '/';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetPath !== '/') {
            return client.navigate(targetUrl).catch(() => client);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
