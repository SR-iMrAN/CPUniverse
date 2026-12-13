(function () {
  "use strict";

  var canvas = document.getElementById("ecg");
  var context = canvas.getContext("2d");
  var width = 0;
  var height = 0;
  var pixelRatio = 1;
  var phase = 0;
  var lastFrameTime = performance.now();
  var points = [];
  var currentUsage = null;
  var hasCpuData = false;

  function formatPercent(value) {
    return typeof value === "number" ? value.toFixed(1) + "%" : "N/A";
  }

  function formatSpeed(value) {
    return typeof value === "number" ? value.toFixed(2) + " GHz" : "N/A";
  }

  function formatTemp(value) {
    return typeof value === "number" ? value.toFixed(1) + " C" : "N/A";
  }

  function resizeCanvas() {
    var box = canvas.getBoundingClientRect();
    pixelRatio = window.devicePixelRatio || 1;
    width = box.width;
    height = box.height;
    canvas.width = Math.max(1, Math.floor(width * pixelRatio));
    canvas.height = Math.max(1, Math.floor(height * pixelRatio));
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  function gaussian(value, center, spread, heightValue) {
    var distance = value - center;
    return heightValue * Math.exp(-(distance * distance) / (2 * spread * spread));
  }

  function heartbeat(value) {
    return gaussian(value, 0.16, 0.025, 0.12) -
      gaussian(value, 0.29, 0.008, 0.15) +
      gaussian(value, 0.32, 0.009, 1) -
      gaussian(value, 0.35, 0.009, 0.28) +
      gaussian(value, 0.58, 0.04, 0.22);
  }

  function drawGrid() {
    context.strokeStyle = "#e3e3e3";
    context.lineWidth = 1;
    context.beginPath();
    for (var x = 0; x < width; x += 24) {
      context.moveTo(x + 0.5, 0);
      context.lineTo(x + 0.5, height);
    }
    for (var y = 0; y < height; y += 24) {
      context.moveTo(0, y + 0.5);
      context.lineTo(width, y + 0.5);
    }
    context.stroke();
  }

  function animate(time) {
    var delta = Math.min(0.05, (time - lastFrameTime) / 1000);
    lastFrameTime = time;

    var usage = hasCpuData
      ? Math.max(0, Math.min(100, currentUsage))
      : 0;
    var pressure = usage / 100;
    var secondsPerBeat = usage < 10
      ? 2.35
      : usage < 30
        ? 1.8
        : usage < 70
          ? 1.25
          : usage < 90
            ? 0.78
            : 0.48;
    phase = (phase + delta / secondsPerBeat) % 1;
    var baselineMovement = hasCpuData
      ? Math.sin(time / 650) * 0.012 + Math.sin(time / 1700) * 0.008
      : 0;
    points.push({
      time: time,
      value: hasCpuData ? heartbeat(phase) + baselineMovement : 0
    });

    var visibleMilliseconds = width / 190 * 1000;
    while (points.length && time - points[0].time > visibleMilliseconds) {
      points.shift();
    }

    context.clearRect(0, 0, width, height);
    drawGrid();

    var center = height * 0.62;
    var shapeScale = usage < 30
      ? 0.62
      : usage < 70
        ? 0.88
        : usage < 90
          ? 1.18
          : 1.38;
    var amplitude = height * (0.1 + pressure * 0.42) * shapeScale;
    context.strokeStyle = "#000";
    context.lineWidth = 2.4;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.beginPath();

    for (var i = 0; i < points.length; i++) {
      var x = width - ((time - points[i].time) / 1000) * 190;
      var y = center - points[i].value * amplitude;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();

    if (points.length) {
      var lastPoint = points[points.length - 1];
      context.fillStyle = "#000";
      context.beginPath();
      context.arc(width, center - lastPoint.value * amplitude, 4, 0, Math.PI * 2);
      context.fill();
    }

    window.requestAnimationFrame(animate);
  }

  async function refreshCpu(forceRefresh) {
    hasCpuData = false;
    currentUsage = null;
    points = [];
    phase = 0;
    var data = await window.cpUniverse.getSystemData(forceRefresh === true);
    document.getElementById("cpuModel").textContent = data.cpu.model;
    var cores = data.cpu.physicalCores;
    var threads = data.cpu.cores;
    document.getElementById("cpuCores").textContent =
      typeof cores === "number" && typeof threads === "number"
        ? cores + " / " + threads
        : "N/A";
    document.getElementById("cpuUsage").textContent = formatPercent(data.cpu.usage);
    document.getElementById("cpuSpeed").textContent = formatSpeed(data.cpu.speed);
    document.getElementById("cpuTemp").textContent = formatTemp(data.cpu.temperature);

    if (typeof data.cpu.usage === "number") {
      currentUsage = data.cpu.usage;
      hasCpuData = true;
    }
    var cpuTag = document.getElementById("cpuTag");
    var usage = data.cpu.usage;
    cpuTag.className = "status-tag " +
      (typeof usage !== "number"
        ? "status-na"
        : usage >= 90 ? "status-low" : usage >= 70 ? "status-warn" : "status-ok");
    cpuTag.lastElementChild.textContent =
      typeof usage !== "number"
        ? "N/A"
        : usage >= 90 ? "Critical" : usage >= 70 ? "Busy" : "Healthy";

    var coreBox = document.getElementById("coreBars");
    coreBox.innerHTML = "";
    for (var i = 0; i < data.cpu.coreUsage.length; i++) {
      var value = data.cpu.coreUsage[i];
      var item = document.createElement("div");
      item.className = "core";
      var bar = document.createElement("span");
      bar.className = "core-fill";
      var load = typeof value === "number"
        ? Math.round(Math.max(0, Math.min(100, value)) / 10) * 10
        : 0;
      bar.className = "core-fill load-" + load;
      var label = document.createElement("small");
      label.textContent = "C" + (i + 1);
      item.appendChild(bar);
      item.appendChild(label);
      coreBox.appendChild(item);
    }
  }

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  document.addEventListener("cpUniverse:refresh", function () {
    refreshCpu(true);
  });
  window.requestAnimationFrame(animate);
  refreshCpu();
  setInterval(refreshCpu, 15000);
})();
