(function () {
  "use strict";

  var currentData = null;

  function formatBytes(bytes) {
    if (typeof bytes !== "number") return "N/A";
    if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1) + " GB";
    return (bytes / 1048576).toFixed(1) + " MB";
  }

  function percent(value) {
    return typeof value === "number" ? value.toFixed(1) + "%" : "N/A";
  }

  function statusForCpu(value) {
    if (typeof value !== "number") return "N/A";
    if (value >= 90) return "Critical";
    if (value >= 70) return "Warning";
    return "Healthy";
  }

  function statusForRam(value) {
    if (typeof value !== "number") return "N/A";
    if (value >= 90) return "Critical";
    if (value >= 75) return "Warning";
    return "Healthy";
  }

  function statusForStorage(value) {
    if (typeof value !== "number") return "N/A";
    if (value >= 95) return "Critical";
    if (value >= 85) return "Warning";
    return "Healthy";
  }

  async function refreshReport(forceRefresh) {
    var data = await window.cpUniverse.getSystemData(forceRefresh === true);
    if (data.error) return;
    currentData = data;

    var now = new Date();
    var identity = data.identity;
    var drive = data.storage.drives[0];
    var reportNumber = "CPU-" + now.getFullYear() +
      (now.getMonth() + 1).toString().padStart(2, "0") +
      now.getDate().toString().padStart(2, "0") +
      "-" + now.getHours().toString().padStart(2, "0") +
      now.getMinutes().toString().padStart(2, "0");

    document.getElementById("reportComputer").textContent =
      identity.computerName;
    document.getElementById("reportDate").textContent =
      now.toLocaleDateString();
    document.getElementById("reportType").textContent =
      !data.battery.available
        ? "N/A"
        : data.battery.hasBattery ? "Laptop" : "Desktop";
    document.getElementById("reportNumber").textContent = reportNumber;

    var rows = document.getElementById("reportRows");
    rows.innerHTML = "";
    var batteryReading = "N/A";
    var batteryStatus = "N/A";
    if (data.battery.available) {
      if (data.battery.hasBattery) {
        batteryReading = percent(data.battery.percent);
        batteryStatus =
          typeof data.battery.percent !== "number"
            ? "N/A"
            : data.battery.percent <= 20
              ? "Critical"
              : data.battery.percent <= 40
                ? "Warning"
                : "Healthy";
      } else {
        batteryReading = "AC Power, No Battery";
        batteryStatus = "Healthy";
      }
    }

    var examinations = [
      ["CPU", percent(data.cpu.usage), statusForCpu(data.cpu.usage)],
      ["RAM", formatBytes(data.ram.used) + " / " + formatBytes(data.ram.total),
        statusForRam(data.ram.usedPercent)],
      ["GPU", percent(data.gpu.usage), statusForCpu(data.gpu.usage)],
      ["Storage",
        drive && typeof drive.usedPercent === "number"
          ? drive.usedPercent.toFixed(1) + "% used"
          : "N/A",
        statusForStorage(drive ? drive.usedPercent : null)],
      ["Network",
        data.network.connected ? "Connected" : "Disconnected",
        data.network.connected ? "Healthy" : "Critical"],
      ["Battery", batteryReading, batteryStatus]
    ];

    for (var i = 0; i < examinations.length; i++) {
      var tr = document.createElement("tr");
      for (var j = 0; j < examinations[i].length; j++) {
        var td = document.createElement("td");
        td.textContent = examinations[i][j];
        tr.appendChild(td);
      }
      rows.appendChild(tr);
    }

    var statusList = examinations.map(function (item) { return item[2]; });
    var diagnosis = "Healthy";
    var diagnosisText = "All available readings look normal.";
    if (statusList.indexOf("Critical") !== -1) {
      diagnosis = "Needs attention";
      diagnosisText = "One or more readings need attention.";
    } else if (statusList.indexOf("Warning") !== -1) {
      diagnosis = "Warning";
      diagnosisText = "One or more readings are above normal levels.";
    }
    document.getElementById("diagnosis").textContent =
      diagnosis + ". " + diagnosisText;

    var advice = document.getElementById("advice");
    advice.innerHTML = "";
    var adviceItems = [
      "Close unused applications if CPU or RAM use stays high.",
      "Free storage space if the main drive is nearly full.",
      "Keep Windows and device drivers up to date."
    ];
    for (var k = 0; k < adviceItems.length; k++) {
      var li = document.createElement("li");
      li.textContent = adviceItems[k];
      advice.appendChild(li);
    }
  }

  document.getElementById("refreshReport").addEventListener("click", function () {
    refreshReport(true);
  });
  document.addEventListener("cpUniverse:refresh", function () {
    refreshReport(true);
  });

  document.getElementById("downloadReport").addEventListener("click", function () {
    if (!currentData) return;
    var rows = document.querySelectorAll("#reportRows tr");
    var lines = [
      "## cpUniverse PC Clinic",
      "Rx",
      "Computer: " + document.getElementById("reportComputer").textContent,
      "Date: " + document.getElementById("reportDate").textContent,
      "PC type: " + document.getElementById("reportType").textContent,
      "Report no: " + document.getElementById("reportNumber").textContent,
      "",
      "## Examination"
    ];
    for (var i = 0; i < rows.length; i++) {
      var cells = rows[i].querySelectorAll("td");
      lines.push(cells[0].textContent + ": " +
        cells[1].textContent + " - " + cells[2].textContent);
    }
    lines.push("");
    lines.push("## Diagnosis");
    lines.push(document.getElementById("diagnosis").textContent);
    lines.push("");
    lines.push("## Advice");
    var advice = document.querySelectorAll("#advice li");
    for (var j = 0; j < advice.length; j++) {
      lines.push("- " + advice[j].textContent);
    }
    lines.push("");
    lines.push("Disclaimer: This is a real hardware status report, not a medical diagnosis.");

    window.cpUniverse.savePdf({
      title: "cpUniverse PC Report",
      fileName: "cpUniverse-PC-Report.pdf",
      lines: lines
    });
  });

  refreshReport();
  setInterval(refreshReport, 15000);
})();
