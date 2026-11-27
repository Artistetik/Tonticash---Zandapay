// ─── Firebase Cloud Messaging — Service Worker ────────────────────────────────
// Ce fichier gère les notifications push en arrière-plan (app fermée / onglet inactif).
//
// ⚠️  TODO : Remplacez les valeurs "placeholder" par vos vraies clés Firebase
//     (Firebase Console → Project Settings → General → Your apps → Config).
//     Ces valeurs DOIVENT correspondre aux variables VITE_FIREBASE_* de votre .env.
// ─────────────────────────────────────────────────────────────────────────────

importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey:            "AIzaSyCpm41Q0wbHYyLlQsm69jBetwWvYH71wHg",
  authDomain:        "tonticash-84e3b.firebaseapp.com",
  projectId:         "tonticash-84e3b",
  storageBucket:     "tonticash-84e3b.firebasestorage.app",
  messagingSenderId: "727447953370",
  appId:             "1:727447953370:web:1389d40f6e2b7d277c2ae3",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title ?? "Zandapay";
  const body  = payload.notification?.body  ?? "";

  self.registration.showNotification(title, {
    body,
    icon:  "/Logo.png",
    badge: "/Logo.png",
    data:  payload.data ?? {},
  });
});
