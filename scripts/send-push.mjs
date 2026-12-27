import admin from "firebase-admin";

const rawCred = process.env.FIREBASE_SERVICE_ACCOUNT;
if (rawCred) {
  const serviceAccount = JSON.parse(rawCred);
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
} else {
  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId: process.env.GOOGLE_CLOUD_PROJECT || "petra-bible",
  });
}

const db = admin.firestore();
const messaging = admin.messaging();

const TEST_MODE = process.env.TEST_MODE === "true";
const WINDOW_MINUTES = 15;

const SLOT_COPY = {
  dawn: { title: "새벽 말씀 필사 시간이에요", body: "조용한 아침, 오늘의 한 구절로 하루를 열어 보세요." },
  morning: { title: "아침 말씀 필사 시간이에요", body: "오늘의 성경 구절을 천천히 옮겨 적어 보세요." },
  noon: { title: "점심 말씀 필사 시간이에요", body: "잠깐 숨을 고르며 한 구절을 마음으로 적어 보세요." },
  evening: { title: "저녁 말씀 필사 시간이에요", body: "하루를 정리하며 오늘의 말씀을 남겨 보세요." },
  night: { title: "밤 말씀 필사 시간이에요", body: "잠들기 전, 짧은 한 구절로 마음을 채워 보세요." },
};

function getKstNow() {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const yyyy = kst.getUTCFullYear();
  const mm = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(kst.getUTCDate()).padStart(2, "0");
  const hh = kst.getUTCHours();
  const min = kst.getUTCMinutes();
  return {
    today: `${yyyy}-${mm}-${dd}`,
    nowMinutes: hh * 60 + min,
    label: `${String(hh).padStart(2, "0")}:${String(min).padStart(2, "0")}`,
  };
}

function parseTimeToMinutes(t) {
  if (typeof t !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

function isDue(targetMin, nowMin) {
  let diff = nowMin - targetMin;
  if (diff < 0) diff += 1440; // handle midnight wrap-around
  return diff >= 0 && diff < WINDOW_MINUTES;
}

async function main() {
  const kst = getKstNow();
  console.log(`[send-push] KST=${kst.today} ${kst.label} test=${TEST_MODE}`);

  const snap = await db.collection("petra_push_tokens").get();
  if (snap.empty) {
    console.log("[send-push] No push tokens registered.");
    return;
  }

  let sent = 0;
  let removed = 0;
  let skipped = 0;

  for (const doc of snap.docs) {
    const data = doc.data() || {};
    const token = data.token || doc.id;
    const notify = Array.isArray(data.notify) ? data.notify : [];
    const lastSent = data.lastSent && typeof data.lastSent === "object" ? data.lastSent : {};

    let matchedSlot = null;
    if (TEST_MODE) {
      matchedSlot = { k: "test", t: kst.label };
    } else {
      for (const entry of notify) {
        if (!entry || typeof entry !== "object") continue;
        const k = String(entry.k || "");
        const targetMin = parseTimeToMinutes(entry.t);
        if (!k || targetMin === null) continue;
        if (lastSent[k] === kst.today) continue;
        if (isDue(targetMin, kst.nowMinutes)) {
          matchedSlot = { k, t: entry.t };
          break;
        }
      }
    }

    if (!matchedSlot) {
      skipped++;
      continue;
    }

    const copy =
      matchedSlot.k === "test"
        ? { title: "말씀 필사 테스트 알림", body: "웹 푸시 알림이 정상적으로 연결되었어요!" }
        : SLOT_COPY[matchedSlot.k] || {
            title: "말씀 필사 시간이에요",
            body: "오늘의 성경 구절을 천천히 옮겨 적어 보세요.",
          };

    try {
      await messaging.send({
        token,
        notification: {
          title: copy.title,
          body: copy.body,
        },
        webpush: {
          headers: {
            Urgency: "high",
          },
          fcmOptions: {
            link: "https://gospel201.github.io/petra/",
          },
          notification: {
            icon: "https://gospel201.github.io/petra/notif-icon.png?v=20261227b",
            badge: "https://gospel201.github.io/petra/notif-badge.png?v=20261227b",
          },
        },
        data: {
          url: "https://gospel201.github.io/petra/",
          slot: matchedSlot.k,
        },
      });
      sent++;
      if (!TEST_MODE) {
        await doc.ref.set(
          { lastSent: { ...lastSent, [matchedSlot.k]: kst.today } },
          { merge: true }
        );
      }
    } catch (err) {
      const code = err?.code || "";
      console.error(`[send-push] failed token=${token.slice(0, 12)}... code=${code}`, err?.message || err);
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        await doc.ref.delete();
        removed++;
      }
    }
  }

  console.log(`[send-push] Done. sent=${sent} skipped=${skipped} removed=${removed}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
