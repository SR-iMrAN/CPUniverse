(function () {
  "use strict";

  var dateInput = document.getElementById("purchaseDate");
  var saveButton = document.getElementById("saveDate");
  var downloadButton = document.getElementById("downloadCard");
  var currentData = null;

  function formatBytes(bytes) {
    if (typeof bytes !== "number") return "N/A";
    if (bytes >= 1099511627776) return (bytes / 1099511627776).toFixed(1) + " TB";
    return (bytes / 1073741824).toFixed(1) + " GB";
  }

  function firstSeenText(value) {
    if (!value) return "N/A";
    var date = new Date(value);
    return isNaN(date.getTime()) ? "N/A" : date.toLocaleDateString();
  }

  async function refreshCard(forceRefresh) {
    var data = await window.cpUniverse.getSystemData(forceRefresh === true);
    if (data.error) return;
    currentData = data;
    var identity = data.identity;

    document.getElementById("cardId").textContent = identity.deviceId;
    document.getElementById("cardComputer").textContent =
      identity.manufacturer + " " + identity.model;
    document.getElementById("cardCpu").textContent = identity.cpu;
    document.getElementById("cardRam").textContent = formatBytes(identity.ramBytes);
    document.getElementById("cardStorage").textContent = formatBytes(identity.storageBytes);
    document.getElementById("cardWindows").textContent =
      identity.windowsVersion === "N/A"
        ? identity.windowsRelease
        : identity.windowsVersion;
    document.getElementById("cardPurchase").textContent =
      identity.purchaseDate || "Not entered";
    document.getElementById("cardBoard").textContent =
      identity.motherboardManufacturer + " " + identity.motherboard;
    document.getElementById("cardBios").textContent = identity.bios;
    document.getElementById("cardGraphics").textContent = identity.graphics;

    var makers = [];
    for (var i = 0; i < identity.ramModules.length; i++) {
      if (identity.ramModules[i].manufacturer !== "N/A") {
        makers.push(identity.ramModules[i].manufacturer);
      }
    }
    document.getElementById("cardRamMaker").textContent =
      makers.length ? makers.join(", ") : "N/A";
    document.getElementById("cardWinInstall").textContent =
      identity.windowsInstallDate;
    document.getElementById("cardFirstSeen").textContent =
      firstSeenText(identity.firstSeen);

    if (identity.purchaseDate) {
      dateInput.value = identity.purchaseDate;
    }
  }

  saveButton.addEventListener("click", async function () {
    if (!dateInput.value) return;
    var saved = await window.cpUniverse.savePurchaseDate(dateInput.value);
    if (saved) {
      saveButton.textContent = "Saved";
      refreshCard(true);
    }
  });

  document.addEventListener("cpUniverse:refresh", function () {
    refreshCard(true);
  });

  downloadButton.addEventListener("click", function () {
    if (!currentData) return;
    var identity = currentData.identity;
    var makers = [];
    for (var i = 0; i < identity.ramModules.length; i++) {
      if (identity.ramModules[i].manufacturer !== "N/A") {
        makers.push(identity.ramModules[i].manufacturer);
      }
    }

    window.cpUniverse.savePdf({
      title: "cpUniverse Device ID Card",
      fileName: "cpUniverse-ID-Card.pdf",
      lines: [
        "## cpUniverse Device ID Card",
        "Device ID: " + identity.deviceId,
        "",
        "## Front",
        "Computer: " + identity.manufacturer + " " + identity.model,
        "Processor: " + identity.cpu,
        "RAM: " + formatBytes(identity.ramBytes),
        "Storage: " + formatBytes(identity.storageBytes),
        "Windows: " + identity.windowsVersion,
        "Purchase date: " + (identity.purchaseDate || "Not entered"),
        "",
        "## Back",
        "Motherboard: " + identity.motherboardManufacturer + " " + identity.motherboard,
        "BIOS: " + identity.bios,
        "Graphics: " + identity.graphics,
        "RAM maker: " + (makers.length ? makers.join(", ") : "N/A"),
        "Windows installation date: " + identity.windowsInstallDate,
        "First seen by cpUniverse: " + firstSeenText(identity.firstSeen),
        "Serial number: Hidden"
      ]
    });
  });

  refreshCard();
  setInterval(refreshCard, 15000);
})();
