(function () {
  "use strict";

  function formatSpeed(bytesPerSecond) {
    if (typeof bytesPerSecond !== "number") return "N/A";
    return ((bytesPerSecond * 8) / 1000000).toFixed(2) + " Mbps";
  }

  function formatBytes(bytes) {
    if (typeof bytes !== "number") return "N/A";
    if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2) + " GB";
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(2) + " MB";
    return (bytes / 1024).toFixed(1) + " KB";
  }

  async function refreshNetwork(forceRefresh) {
    var data = await window.cpUniverse.getSystemData(forceRefresh === true);
    document.getElementById("networkDown").textContent =
      formatSpeed(data.network.downloadSpeed);
    document.getElementById("networkUp").textContent =
      formatSpeed(data.network.uploadSpeed);
    document.getElementById("networkPing").textContent =
      typeof data.network.ping === "number"
        ? data.network.ping.toFixed(1) + " ms"
        : "N/A";
    document.getElementById("networkStatus").textContent =
      data.network.connected ? "Connected" : "Disconnected";
    document.getElementById("sessionData").textContent =
      formatBytes(data.network.sessionBytes);
    var tag = document.getElementById("networkTag");
    tag.className = "status-tag " +
      (data.network.connected ? "status-ok" : "status-na");
    tag.lastElementChild.textContent =
      data.network.connected ? "Connected" : "Disconnected";

    var cars = document.querySelectorAll(".network-car");
    for (var i = 0; i < cars.length; i++) {
      var isDownload = cars[i].classList.contains("down-car");
      var speed = isDownload
        ? data.network.downloadSpeed
        : data.network.uploadSpeed;
      var isMoving = data.network.connected &&
        typeof speed === "number" && speed > 0;
      cars[i].classList.toggle("is-moving", isMoving);
    }

    window.networkTraffic = {
      connected: data.network.connected,
      download: data.network.downloadSpeed || 0,
      upload: data.network.uploadSpeed || 0
    };
  }

  var cars = document.querySelectorAll(".network-car");
  var lastFrame = 0;
  var carPositions = [];

  for (var i = 0; i < cars.length; i++) {
    carPositions.push(i * 230);
  }

  function moveCars(time) {
    var delta = lastFrame ? Math.min((time - lastFrame) / 1000, 0.05) : 0;
    lastFrame = time;

    for (var i = 0; i < cars.length; i++) {
      var isDownload = cars[i].classList.contains("down-car");
      var bytesPerSecond = isDownload
        ? window.networkTraffic.download
        : window.networkTraffic.upload;
      var direction = isDownload ? 1 : -1;
      var pixelsPerSecond = Math.min(300, 35 + bytesPerSecond / 50000);
      carPositions[i] += direction * pixelsPerSecond * delta;

      if (isDownload && carPositions[i] > 760) carPositions[i] = -60;
      if (!isDownload && carPositions[i] < -60) carPositions[i] = 760;
      cars[i].setAttribute(
        "transform",
        "translate(" + carPositions[i].toFixed(1) + " " +
          (isDownload ? 68 : 253) + ")"
      );
    }

    window.requestAnimationFrame(moveCars);
  }

  window.networkTraffic = { connected: false, download: 0, upload: 0 };
  window.requestAnimationFrame(moveCars);
  document.addEventListener("cpUniverse:refresh", function () {
    refreshNetwork(true);
  });
  refreshNetwork();
  setInterval(refreshNetwork, 15000);
})();
