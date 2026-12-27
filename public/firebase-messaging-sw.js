/* eslint-disable no-undef */
// Firebase Cloud Messaging background service worker for Kahrabji PWA / Web.
// Only public Firebase web app configuration belongs here (never Service Account secrets).

try {
  importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
} catch (_err) {
  // Offline during SW evaluation — browser will retry when back online.
}

if (typeof firebase !== 'undefined' && firebase.initializeApp && firebase.messaging) {
  try {
    if (!firebase.apps || !firebase.apps.length) {
      firebase.initializeApp({
        apiKey: 'AIzaSyCnXfgXO_LwKJsi30ZHLkPaEJ9U8nMKiPo',
        authDomain: 'kahrabji-1e6d6.firebaseapp.com',
        projectId: 'kahrabji-1e6d6',
        storageBucket: 'kahrabji-1e6d6.firebasestorage.app',
        messagingSenderId: '485192452645',
        appId: '1:485192452645:web:b257ecff52f34ce0584dcc',
        measurementId: 'G-JZKH0R00SK',
      });
    }

    const messaging = firebase.messaging();

    messaging.onBackgroundMessage((payload) => {
      const notif = (payload && payload.notification) || {};
      const data = (payload && payload.data) || {};
      const title = notif.title || data.title || 'كهربجي';
      const body = notif.body || data.body || 'لديك إشعار جديد في تطبيق كهربجي';
      const url = typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';

      self.registration.showNotification(title, {
        body,
        icon: notif.icon || '/icon-192.png',
        badge: '/notification-badge-96.png',
        dir: 'rtl',
        lang: 'ar',
        tag: data.tag || 'kahrabji-push',
        renotify: true,
        data: { url },
      });
    });
  } catch (_err) {
    // Ignore initialization failures in restricted environments
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/';
  const safePath = typeof rawUrl === 'string' && rawUrl.startsWith('/') ? rawUrl : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(safePath);
      }
      return undefined;
    })
  );
});
