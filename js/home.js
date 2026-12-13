(function () {
  "use strict";

  function formatPercent(value) {
    return typeof value === "number" ? value.toFixed(1) + "%" : "N/A";
  }

  function formatBytes(bytes) {
    if (typeof bytes !== "number") {
      return "N/A";
    }
    if (bytes >= 1073741824) {
      return (bytes / 1073741824).toFixed(1) + " GB";
    }
    return (bytes / 1048576).toFixed(1) + " MB";
  }

  function cpuLevel(value) {
    if (typeof value !== "number") return "unknown";
    if (value >= 90) return "critical";
    if (value >= 70) return "warning";
    return "healthy";
  }

  function ramLevel(percent) {
    if (typeof percent !== "number") return "unknown";
    if (percent >= 90) return "critical";
    if (percent >= 75) return "warning";
    return "healthy";
  }

  function batteryLevel(percent) {
    if (typeof percent !== "number") return "unknown";
    if (percent <= 20) return "critical";
    if (percent <= 40) return "warning";
    return "healthy";
  }

  async function refreshHome(forceRefresh) {
    var data = await window.cpUniverse.getSystemData(forceRefresh === true);
    var ramPercent = data.ram.usedPercent;
    var mainDrive = data.storage.drives[0];
    var storagePercent = mainDrive ? mainDrive.usedPercent : null;
    var batteryPercent = data.battery.hasBattery ? data.battery.percent : null;

    document.getElementById("cpuValue").textContent = formatPercent(data.cpu.usage);
    var cpuPulse = document.getElementById("homeCpuPulse");
    var cpuUsage = typeof data.cpu.usage === "number"
      ? Math.max(0, Math.min(100, data.cpu.usage))
      : 0;
    cpuPulse.style.animationDuration =
      (cpuUsage >= 70 ? 0.8 : cpuUsage >= 30 ? 1.35 : 2.1) + "s";
    document.getElementById("ramValue").textContent = formatBytes(data.ram.used);
    document.getElementById("gpuValue").textContent = formatPercent(data.gpu.usage);
    document.getElementById("storageValue").textContent =
      typeof storagePercent === "number" ? storagePercent.toFixed(1) + "% used" : "N/A";
    document.getElementById("networkValue").textContent =
      data.network.connected ? "Connected" : "Disconnected";
    document.getElementById("batteryValue").textContent =
      !data.battery.available
        ? "N/A"
        : data.battery.hasBattery && typeof batteryPercent === "number"
          ? batteryPercent + "%"
          : "AC Power";

    var waterLevel = !data.battery.available
      ? 0
      : data.battery.hasBattery
        ? (typeof batteryPercent === "number" ? batteryPercent : 0)
        : 100;
    var waterPath = document.getElementById("homeWater");
    if (typeof waterLevel === "number") {
      var waterY = 389 - Math.max(0, Math.min(100, waterLevel)) * 0.28;
      waterPath.setAttribute(
        "d",
        "M318 " + waterY +
        " Q330 " + (waterY - 3) + " 342 " + waterY +
        " T372 " + waterY +
        " V385 Q372 389 365 389 H328 Q321 389 321 385 Z"
      );
    }
    waterPath.setAttribute("fill", data.battery.available ? "#82b9df" : "#9a9a9a");

    document.getElementById("quickCpu").textContent = formatPercent(data.cpu.usage);
    document.getElementById("quickRam").textContent = formatBytes(data.ram.used);
    document.getElementById("quickGpu").textContent = formatPercent(data.gpu.usage);
    document.getElementById("quickStorage").textContent =
      typeof storagePercent === "number" ? storagePercent.toFixed(1) + "%" : "N/A";

    var cpuStatus = cpuLevel(data.cpu.usage);
    var ramStatus = ramLevel(ramPercent);
    var gpuStatus = cpuLevel(data.gpu.usage);
    var storageStatus = typeof storagePercent === "number"
      ? (storagePercent >= 95 ? "critical" : storagePercent >= 85 ? "warning" : "healthy")
      : "unknown";
    var networkStatus = data.network.connected ? "healthy" : "critical";
    var batteryStatus = !data.battery.available
      ? "unknown"
      : data.battery.hasBattery
        ? batteryLevel(batteryPercent)
        : "healthy";
    var statusNames = ["cpu", "ram", "gpu", "storage", "network", "battery"];
    var statusValues = [
      cpuStatus,
      ramStatus,
      gpuStatus,
      storageStatus,
      networkStatus,
      batteryStatus
    ];
    var nodeDotIds = [
      "nodeCpuDot",
      "nodeRamDot",
      "nodeGpuDot",
      "nodeStorageDot",
      "nodeNetworkDot",
      "nodeBatteryDot"
    ];
    var statusList = document.getElementById("statusList");
    statusList.innerHTML = "";

    for (var i = 0; i < statusNames.length; i++) {
      var item = document.createElement("div");
      item.className = "status-row";
      var dot = document.createElement("span");
      dot.className = "status-dot is-" + statusValues[i];
      document.getElementById(nodeDotIds[i]).setAttribute(
        "class",
        "node-dot is-" + statusValues[i]
      );
      var name = document.createElement("strong");
      name.textContent = statusNames[i].toUpperCase();
      var value = document.createElement("span");
      value.className = "value";
      value.textContent =
        statusValues[i] === "unknown" ? "N/A" :
        statusValues[i] === "healthy" ? "Healthy" :
        statusValues[i] === "warning" ? "Warning" : "Critical";
      item.appendChild(dot);
      item.appendChild(name);
      item.appendChild(value);
      statusList.appendChild(item);
    }

    var worst = "healthy";
    var allStatus = [cpuStatus, ramStatus, gpuStatus, storageStatus, networkStatus];
    if (allStatus.indexOf("critical") !== -1) {
      worst = "critical";
    } else if (allStatus.indexOf("warning") !== -1) {
      worst = "warning";
    } else if (allStatus.indexOf("healthy") === -1) {
      worst = "unknown";
    }

    var healthWord = document.getElementById("healthWord");
    var healthDot = document.getElementById("healthDot");
    healthWord.textContent =
      worst === "critical" ? "Needs attention" :
      worst === "warning" ? "Warning" : "Healthy";
    if (worst === "unknown") {
      healthWord.textContent = "N/A";
    }
    healthDot.className = "status-dot is-" + worst;
  }

  var nodes = document.querySelectorAll(".node");
  for (var i = 0; i < nodes.length; i++) {
    nodes[i].addEventListener("click", function () {
      var page = this.getAttribute("data-page");
      window.cpUniverse.navigate(page);
    });
  }

  document.getElementById("reportButton").addEventListener("click", function () {
    window.cpUniverse.navigate("report");
  });

  document.getElementById("idCardButton").addEventListener("click", function () {
    window.cpUniverse.navigate("id-card");
  });

  document.addEventListener("cpUniverse:refresh", function () {
    refreshHome(true);
  });

  refreshHome();
  setInterval(refreshHome, 15000);
})();
