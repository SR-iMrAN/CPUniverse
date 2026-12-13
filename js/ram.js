(function () {
  "use strict";

  function formatBytes(bytes) {
    if (typeof bytes !== "number") return "N/A";
    if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1) + " GB";
    return (bytes / 1048576).toFixed(0) + " MB";
  }

  function addDetailRow(container, label, value) {
    var row = document.createElement("div");
    var name = document.createElement("span");
    var reading = document.createElement("b");
    name.textContent = label;
    reading.textContent = value;
    row.appendChild(name);
    row.appendChild(reading);
    container.appendChild(row);
  }

  function showAppDetails(app) {
    var details = document.getElementById("ramDetails");
    details.innerHTML = "";
    var title = document.createElement("h2");
    title.textContent = app.name;
    details.appendChild(title);
    var rows = document.createElement("div");
    rows.className = "rows";
    addDetailRow(rows, "Memory", formatBytes(app.memoryBytes));
    addDetailRow(
      rows,
      "Share of RAM",
      typeof app.memoryPercent === "number"
        ? app.memoryPercent.toFixed(1) + "%"
        : "N/A"
    );
    addDetailRow(rows, "CPU", app.cpu.toFixed(1) + "%");
    addDetailRow(rows, "Grouped processes", String(app.processCount));
    addDetailRow(rows, "Process IDs",
      app.pids.length ? app.pids.join(", ") : "N/A");
    details.appendChild(rows);
  }

  function addBuilding(city, name, size, relativeSize, colorClass, clickHandler) {
    var wrapper = document.createElement("div");
    wrapper.className = "building-wrap";

    var label = document.createElement("span");
    label.className = "building-label";
    label.textContent = name;
    wrapper.appendChild(label);

    var sizeLabel = document.createElement("small");
    sizeLabel.className = "building-size";
    sizeLabel.textContent = formatBytes(size);
    wrapper.appendChild(sizeLabel);

    var building = document.createElement("button");
    building.type = "button";
    var buildingHeight = Math.round(
      (15 + Math.max(0, Math.min(1, relativeSize || 0)) * 65) / 5
    ) * 5;
    building.className = "building " + colorClass + " building-height-" + buildingHeight;
    building.setAttribute("aria-label", name + ", " + formatBytes(size));
    for (var i = 0; i < 9; i++) {
      var windowBlock = document.createElement("span");
      windowBlock.className = "building-window";
      building.appendChild(windowBlock);
    }
    building.addEventListener("click", clickHandler);
    wrapper.appendChild(building);
    city.appendChild(wrapper);
  }

  function refreshRam(forceRefresh) {
    window.cpUniverse.getSystemData(forceRefresh === true).then(function (data) {
      document.getElementById("ramTotal").textContent = formatBytes(data.ram.total);
      document.getElementById("ramUsed").textContent =
        formatBytes(data.ram.used) +
        (typeof data.ram.usedPercent === "number"
          ? " (" + data.ram.usedPercent.toFixed(0) + "%)"
          : "");
      document.getElementById("ramAvailable").textContent =
        formatBytes(data.ram.available);
      var memoryPercent = typeof data.ram.usedPercent === "number"
        ? Math.round(Math.max(0, Math.min(100, data.ram.usedPercent)) / 5) * 5
        : 0;
      document.getElementById("ramBar").className = "memory-fill memory-" + memoryPercent;

      var tag = document.getElementById("ramTag");
      var used = data.ram.usedPercent;
      tag.className = "status-tag " +
        (typeof used !== "number"
          ? "status-na"
          : used >= 90 ? "status-low" : used >= 75 ? "status-warn" : "status-ok");
      tag.lastElementChild.textContent =
        typeof used !== "number"
          ? "N/A"
          : used >= 90 ? "Critical" : used >= 75 ? "Warning" : "Healthy";

      var city = document.getElementById("ramCity");
      city.innerHTML = "";
      var largestAppBytes = data.ram.topApps.reduce(function (largest, app) {
        return Math.max(largest, app.memoryBytes || 0);
      }, 0);
      for (var i = 0; i < data.ram.topApps.length; i++) {
        (function (app, index) {
          addBuilding(
            city,
            app.name,
            app.memoryBytes,
            largestAppBytes > 0 ? app.memoryBytes / largestAppBytes : 0,
            "building-" + index,
            function () { showAppDetails(app); }
          );
        })(data.ram.topApps[i], i);
      }

      var otherBytes = typeof data.ram.total === "number"
        ? data.ram.total * data.ram.othersPercent / 100
        : null;
      var others = {
        name: "Others",
        memoryBytes: otherBytes,
        memoryPercent: data.ram.othersPercent,
        cpu: 0,
        processCount: 0,
        pids: []
      };
      addBuilding(
        city,
        "Others",
        otherBytes,
        largestAppBytes > 0 && otherBytes !== null
          ? otherBytes / largestAppBytes
          : 0,
        "building-others",
        function () { showAppDetails(others); }
      );
    });
  }

  document.addEventListener("cpUniverse:refresh", function () {
    refreshRam(true);
  });

  refreshRam();
  setInterval(refreshRam, 15000);
})();
