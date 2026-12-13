(function () {
  "use strict";

  function formatPercent(value) {
    return typeof value === "number" ? value.toFixed(1) + "%" : "N/A";
  }

  function formatMemory(value) {
    return typeof value === "number" ? (value / 1024).toFixed(1) + " GB" : "N/A";
  }

  function formatTemp(value) {
    return typeof value === "number" ? value.toFixed(1) + " C" : "N/A";
  }

  async function refreshGpu(forceRefresh) {
    var data = await window.cpUniverse.getSystemData(forceRefresh === true);
    document.getElementById("gpuModel").textContent = data.gpu.model;
    document.getElementById("gpuUsage").textContent = formatPercent(data.gpu.usage);
    var usageBar = document.getElementById("gpuUsageBar");
    usageBar.style.width = typeof data.gpu.usage === "number"
      ? Math.max(0, Math.min(100, data.gpu.usage)) + "%"
      : "0%";
    var vram = "N/A";
    if (typeof data.gpu.memoryUsed === "number" &&
        typeof data.gpu.memoryTotal === "number") {
      vram = formatMemory(data.gpu.memoryUsed) + " / " + formatMemory(data.gpu.memoryTotal);
    } else if (typeof data.gpu.memoryTotal === "number") {
      vram = formatMemory(data.gpu.memoryTotal);
    }
    document.getElementById("gpuVram").textContent = vram;
    document.getElementById("gpuTemp").textContent = formatTemp(data.gpu.temperature);
    document.getElementById("gpuDriver").textContent = data.gpu.driver;

    var tag = document.getElementById("gpuTag");
    var usage = data.gpu.usage;
    tag.className = "status-tag " +
      (typeof usage !== "number"
        ? "status-na"
        : usage >= 90 ? "status-low" : usage >= 70 ? "status-warn" : "status-ok");
    tag.lastElementChild.textContent =
      typeof usage !== "number"
        ? "N/A"
        : usage >= 90 ? "Busy" : usage >= 70 ? "Active" : "Healthy";
  }

  document.addEventListener("cpUniverse:refresh", function () {
    refreshGpu(true);
  });

  refreshGpu();
  setInterval(refreshGpu, 15000);
})();
