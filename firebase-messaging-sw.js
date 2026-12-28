importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyD6rpKqZLRkQG3GIjxxVlXPxC9OyAND-x0",
  authDomain: "petra-bible.firebaseapp.com",
  projectId: "petra-bible",
  storageBucket: "petra-bible.firebasestorage.app",
  messagingSenderId: "859093679888",
  appId: "1:859093679888:web:95d70501069559e7506f95"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage(function(payload) {
  const n = (payload && payload.notification) || {};
  const d = (payload && payload.data) || {};
  const title = d.title || n.title || "말씀 필사 시간이에요";
  const body = d.body || n.body || "오늘의 성경 구절을 천천히 옮겨 적어 보세요.";
  const options = {
    body: body,
    icon: d.icon || "./notif-icon.png?v=20261229",
    badge: d.badge || "./notif-badge.png?v=20261229",
    tag: d.tag || ("petra-" + (d.slot || "daily")),
    renotify: false,
    data: { url: d.url || "/petra/" }
  };
  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", function(event) {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/petra/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(list) {
      for (let i = 0; i < list.length; i++) {
        if (list[i].url.indexOf("/petra/") !== -1 && "focus" in list[i]) {
          return list[i].focus();
        }
      }
      return clients.openWindow(targetUrl);
    })
  );
});
