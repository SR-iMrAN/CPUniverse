(function () {
  "use strict";

  var svgNamespace = "http://www.w3.org/2000/svg";

  function formatBytes(bytes) {
    if (typeof bytes !== "number") return "N/A";
    if (bytes >= 1099511627776) return (bytes / 1099511627776).toFixed(1) + " TB";
    return (bytes / 1073741824).toFixed(1) + " GB";
  }

  function makeSvgElement(name, attributes) {
    var element = document.createElementNS(svgNamespace, name);
    for (var key in attributes) {
      element.setAttribute(key, attributes[key]);
    }
    return element;
  }

  function findDisk(drive, disks) {
    var letter = drive.mount.match(/^[A-Z]:/i);
    if (letter) {
      for (var i = 0; i < disks.length; i++) {
        var diskText = (disks[i].name + " " + disks[i].model + " " +
          disks[i].device).toLowerCase();
        if (diskText.indexOf(letter[0].toLowerCase()) !== -1) {
          return disks[i];
        }
      }
    }
    return disks.length === 1 ? disks[0] : null;
  }

  function makeDriveRoom(drive, disk) {
    var card = document.createElement("section");
    card.className = "drive-card";

    var head = document.createElement("div");
    head.className = "drive-head";
    var titleBlock = document.createElement("div");
    var title = document.createElement("h2");
    title.textContent = "Drive " + drive.mount;
    var subtitle = document.createElement("p");
    subtitle.textContent = disk
      ? disk.model + " · " + disk.type
      : "Physical model: N/A";
    titleBlock.appendChild(title);
    titleBlock.appendChild(subtitle);

    var status = document.createElement("span");
    status.className = "status-tag";
    var statusDot = document.createElement("i");
    var statusText = document.createElement("b");
    var usedPercent = drive.usedPercent;
    var knownUsage = typeof usedPercent === "number" && isFinite(usedPercent);
    var level = !knownUsage
      ? "Unknown"
      : usedPercent >= 95
        ? "Critical"
        : usedPercent >= 85
          ? "Warning"
          : "Healthy";
    status.classList.add(
      level === "Critical" ? "status-low" :
      level === "Warning" ? "status-warn" :
      level === "Unknown" ? "status-na" : "status-ok"
    );
    status.appendChild(statusDot);
    statusText.textContent = level;
    status.appendChild(statusText);
    head.appendChild(titleBlock);
    head.appendChild(status);
    card.appendChild(head);

    var room = makeSvgElement("svg", {
      viewBox: "0 0 360 245",
      class: "drive-room",
      role: "img",
      "aria-label": "Warehouse room for drive " + drive.mount
    });
    room.appendChild(makeSvgElement("polygon", {
      points: "18,88 180,20 342,88",
      class: "room-roof"
    }));
    room.appendChild(makeSvgElement("rect", {
      x: "28", y: "86", width: "304", height: "134", class: "room-wall"
    }));
    room.appendChild(makeSvgElement("rect", {
      x: "85", y: "48", width: "190", height: "28", class: "room-sign"
    }));
    var sign = makeSvgElement("text", {
      x: "180", y: "67", class: "room-sign-text"
    });
    sign.textContent = drive.mount + " · " +
      (disk && disk.type !== "N/A" ? disk.type : "Drive");
    room.appendChild(sign);

    var usedBoxes = knownUsage
      ? Math.round(Math.max(0, Math.min(100, usedPercent)) * 18 / 100)
      : 0;
    for (var boxIndex = 0; boxIndex < 18; boxIndex++) {
      var column = boxIndex % 6;
      var row = Math.floor(boxIndex / 6);
      var box = makeSvgElement("rect", {
        x: 43 + column * 45,
        y: 112 + row * 32,
        width: "37",
        height: "25",
        rx: "1",
        class: boxIndex < usedBoxes
          ? "storage-box full box-type-" + (boxIndex % 3)
          : "storage-box empty"
      });
      room.appendChild(box);
      if (boxIndex < usedBoxes) {
        room.appendChild(makeSvgElement("line", {
          x1: 61 + column * 45,
          y1: 113 + row * 32,
          x2: 61 + column * 45,
          y2: 136 + row * 32,
          stroke: "#000",
          "stroke-width": "1"
        }));
      }
    }
    room.appendChild(makeSvgElement("line", {
      x1: "28", y1: "220", x2: "332", y2: "220", class: "room-floor"
    }));
    card.appendChild(room);

    var rows = document.createElement("div");
    rows.className = "rows";
    addRow(rows, "Physical drive", disk ? disk.model : "N/A");
    addRow(rows, "Drive type", disk ? disk.type : "N/A");
    addRow(rows, "File system", drive.type);
    addRow(rows, "Used", formatBytes(drive.used) +
      (knownUsage ? " (" + usedPercent.toFixed(1) + "%)" : ""));
    addRow(rows, "Free", formatBytes(drive.free));
    addRow(rows, "Total", formatBytes(drive.total));
    card.appendChild(rows);

    var bar = document.createElement("div");
    bar.className = "space-bar";
    bar.setAttribute("aria-label", knownUsage
      ? usedPercent.toFixed(1) + " percent used"
      : "Drive usage unavailable");
    var barFill = document.createElement("span");
    var barPercent = knownUsage
      ? Math.round(Math.max(0, Math.min(100, usedPercent)) / 5) * 5
      : 0;
    barFill.className = "space-fill space-" + barPercent;
    bar.appendChild(barFill);
    card.appendChild(bar);
    return card;
  }

  function addRow(container, label, value) {
    var row = document.createElement("div");
    var name = document.createElement("span");
    var reading = document.createElement("b");
    name.textContent = label;
    reading.textContent = value;
    row.appendChild(name);
    row.appendChild(reading);
    container.appendChild(row);
  }

  function refreshStorage(forceRefresh) {
    window.cpUniverse.getSystemData(forceRefresh === true).then(function (data) {
      var box = document.getElementById("driveList");
      box.innerHTML = "";

      if (data.storage.drives.length === 0) {
        var empty = document.createElement("p");
        empty.className = "empty-drives";
        empty.textContent = "No mounted drives were reported by Windows.";
        box.appendChild(empty);
      }

      document.addEventListener("cpUniverse:refresh", function () {
        refreshStorage(true);
      });

      for (var i = 0; i < data.storage.drives.length; i++) {
        var drive = data.storage.drives[i];
        var disk = findDisk(drive, data.storage.disks);
        box.appendChild(makeDriveRoom(drive, disk));
      }

      var anyWarnings = data.storage.drives.some(function (drive) {
        return typeof drive.usedPercent === "number" && drive.usedPercent >= 85;
      });
      var tag = document.getElementById("storageTag");
      tag.className = "status-tag " + (anyWarnings ? "status-warn" : "status-ok");
      tag.lastElementChild.textContent = anyWarnings ? "Space warning" : "Drive status";
      document.getElementById("biosMaker").textContent = data.identity.bios;
      document.getElementById("biosDate").textContent = data.identity.biosDate;
    });
  }

  refreshStorage();
  setInterval(refreshStorage, 15000);
})();
