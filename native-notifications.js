// 앱스토어(네이티브) 버전에서만 동작하는 알림 연결부.
// 미니앱 화면(웹)에서는 아무 일도 하지 않습니다.
(function () {
  var cap = window.Capacitor;
  if (!cap || !cap.Plugins || !cap.Plugins.LocalNotifications) return;
  var LN = cap.Plugins.LocalNotifications;

  function readSlots() {
    try {
      var a = JSON.parse(localStorage.getItem("pref:notify") || "[]");
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }

  function toNotes(list) {
    return list.map(function (x, i) {
      var p = String(x.t || "07:00").split(":");
      return {
        id: i + 1,
        title: "말씀 필사",
        body: "오늘의 한 절, 지금 옮겨 적어 볼까요?",
        schedule: {
          on: { hour: parseInt(p[0], 10) || 7, minute: parseInt(p[1], 10) || 0 },
          repeats: true,
          allowWhileIdle: true
        }
      };
    });
  }

  window.malssumSyncNotifications = function () {
    var list = readSlots();
    LN.checkPermissions()
      .then(function (p) {
        if (p.display !== "granted") return LN.requestPermissions();
      })
      .then(function () {
        return LN.cancel({ notifications: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }] }).catch(function () {});
      })
      .then(function () {
        var notes = toNotes(list);
        if (notes.length) return LN.schedule({ notifications: notes });
      })
      .catch(function () {});
  };

  document.addEventListener("DOMContentLoaded", function () {
    setTimeout(window.malssumSyncNotifications, 800);
  });
})();
