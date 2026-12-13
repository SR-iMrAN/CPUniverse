const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFile } = require("child_process");
const si = require("systeminformation");
const { jsPDF } = require("jspdf");

let networkBaseline = null;
let networkSessionBytes = 0;
let mainWindow = null;
let cachedSystemData = null;
let cachedSystemDataTime = 0;
let systemDataRequest = null;

function safeText(value) {
  if (value === undefined || value === null || value === "") {
    return "N/A";
  }
  return String(value);
}

function numberOrNull(value) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return null;
  }
  return value;
}

function safeCall(promise, fallback, timeoutMs) {
  return new Promise(function (resolve) {
    let finished = false;
    const timer = setTimeout(function () {
      if (!finished) {
        finished = true;
        resolve(fallback);
      }
    }, timeoutMs);

    Promise.resolve(promise).then(function (value) {
      if (!finished) {
        finished = true;
        clearTimeout(timer);
        resolve(value);
      }
    }).catch(function () {
      if (!finished) {
        finished = true;
        clearTimeout(timer);
        resolve(fallback);
      }
    });
  });
}

function runPowerShell(command) {
  return new Promise(function (resolve) {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", command],
      { windowsHide: true, timeout: 5000 },
      function (error, stdout) {
        if (error) {
          resolve("N/A");
          return;
        }
        resolve(stdout.trim() || "N/A");
      }
    );
  });
}

function parseJsonOrNull(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    return null;
  }
}

function getWindowsGpuMetrics() {
  if (process.platform !== "win32") {
    return Promise.resolve(null);
  }

  return runPowerShell(
    "$usageSamples=(Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples; " +
    "$usage3dSamples=$usageSamples | Where-Object { $_.Path -match 'engtype_3D' }; " +
    "$memorySamples=(Get-Counter '\\GPU Process Memory(*)\\Dedicated Usage' -ErrorAction SilentlyContinue).CounterSamples; " +
    "$usage=($usage3dSamples | Measure-Object -Property CookedValue -Maximum); " +
    "$memory=($memorySamples | Measure-Object -Property CookedValue -Sum); " +
    "$adapter=(Get-CimInstance Win32_VideoController | Sort-Object AdapterRAM -Descending | Select-Object -First 1).AdapterRAM; " +
    "if (($usage3dSamples.Count -gt 0) -or ($memorySamples.Count -gt 0) -or $adapter) { " +
    "[pscustomobject]@{usage=if ($usage3dSamples.Count -gt 0) { [math]::Round([math]::Min(100,[double]$usage.Maximum),1) } else { $null }; " +
    "memoryUsed=if ($memorySamples.Count -gt 0) { [math]::Round(([double]$memory.Sum/1MB),1) } else { $null }; " +
    "memoryTotal=if ($adapter) { [math]::Round(([double]$adapter/1MB),1) } else { $null }} | ConvertTo-Json -Compress }"
  ).then(parseJsonOrNull);
}

function readLocalData() {
  const fileName = path.join(app.getPath("userData"), "cpUniverse.json");
  try {
    return JSON.parse(fs.readFileSync(fileName, "utf8"));
  } catch (error) {
    return {};
  }
}

function writeLocalData(data) {
  const fileName = path.join(app.getPath("userData"), "cpUniverse.json");
  fs.writeFileSync(fileName, JSON.stringify(data, null, 2), "utf8");
}

function makeDeviceId(systemInfo) {
  const text = [
    systemInfo.manufacturer,
    systemInfo.model,
    systemInfo.uuid
  ].join("|");

  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  }
  const positive = Math.abs(hash).toString(16).toUpperCase();
  return "CPU-" + positive.padStart(8, "0").slice(-8);
}

async function getSystemData() {
  const results = await Promise.all([
    safeCall(si.currentLoad(), null, 60000),
    safeCall(si.cpu(), null, 60000),
    safeCall(si.cpuTemperature(), null, 60000),
    safeCall(si.mem(), null, 60000),
    safeCall(si.memLayout(), [], 60000),
    safeCall(si.processes(), null, 60000),
    safeCall(si.graphics(), null, 60000),
    safeCall(si.fsSize(), [], 60000),
    safeCall(si.diskLayout(), [], 60000),
    safeCall(si.networkStats(), [], 60000),
    safeCall(si.battery(), null, 60000),
    safeCall(si.system(), null, 60000),
    safeCall(si.baseboard(), null, 60000),
    safeCall(si.bios(), null, 60000),
    safeCall(si.osInfo(), null, 60000),
    safeCall(si.inetLatency("1.1.1.1"), null, 10000),
    safeCall(getWindowsGpuMetrics(), null, 15000)
  ]);

  const currentLoad = results[0];
  const cpu = results[1];
  const cpuTemp = results[2];
  const mem = results[3];
  const memLayout = results[4];
  const processes = results[5];
  const graphics = results[6];
  const fsSize = results[7];
  const diskLayout = results[8];
  const networkStats = results[9];
  const battery = results[10];
  const systemInfo = results[11];
  const baseboard = results[12];
  const bios = results[13];
  const osInfo = results[14];
  const ping = results[15];
  const windowsGpu = results[16];

  let winInstallDate = "N/A";
  let batteryStatus = null;
  let acLineStatus = null;
  if (process.platform === "win32") {
    const windowsDetails = await Promise.all([
      runPowerShell(
        '$v=(Get-CimInstance Win32_OperatingSystem).InstallDate; if ($v) { $v.ToString("yyyy-MM-dd") }'
      ),
      runPowerShell(
        '$b=Get-CimInstance Win32_Battery | Select-Object -First 1; if ($b) { [string]$b.BatteryStatus }'
      ),
      runPowerShell(
        '$b=Get-CimInstance -Namespace root/WMI -ClassName BatteryStatus -ErrorAction SilentlyContinue | Select-Object -First 1; if ($b) { [string][int]$b.PowerOnline }'
      )
    ]);
    winInstallDate = windowsDetails[0];
    batteryStatus = Number(windowsDetails[1]);
    acLineStatus = Number(windowsDetails[2]);
    if (!Number.isInteger(batteryStatus)) {
      batteryStatus = null;
    }
    if (!Number.isInteger(acLineStatus)) {
      acLineStatus = null;
    }
  }

  const localData = readLocalData();
  if (!localData.firstSeen) {
    localData.firstSeen = new Date().toISOString();
  }
  writeLocalData(localData);

  const coreValues = currentLoad && currentLoad.cpus
    ? currentLoad.cpus.map(function (item) {
        return numberOrNull(item.load);
      })
    : [];

  const processList = processes && processes.list ? processes.list : [];
  const appGroups = {};
  for (let i = 0; i < processList.length; i++) {
    const processItem = processList[i];
    let name = safeText(processItem.name);
    if (name === "N/A") {
      continue;
    }
    name = name.replace(/\.exe$/i, "");
    const key = name.toLowerCase();
    if (!appGroups[key]) {
      appGroups[key] = {
        name: name,
        memory: 0,
        cpu: 0,
        processCount: 0,
        pids: []
      };
    }
    const memoryKilobytes = numberOrNull(processItem.memRss);
    appGroups[key].memory += memoryKilobytes !== null
      ? memoryKilobytes * 1024
      : mem && mem.total
        ? mem.total * (numberOrNull(processItem.mem) || 0) / 100
        : 0;
    appGroups[key].cpu += numberOrNull(processItem.cpu) || 0;
    appGroups[key].processCount += 1;
    if (processItem.pid) {
      appGroups[key].pids.push(processItem.pid);
    }
  }

  const appList = Object.keys(appGroups).map(function (key) {
    return appGroups[key];
  }).sort(function (a, b) {
    return b.memory - a.memory;
  });

  const topApps = appList.slice(0, 10).map(function (item) {
    const memoryBytes = item.memory > 0 ? item.memory : null;
    return {
      name: item.name,
      memoryPercent: mem && mem.total && memoryBytes !== null
        ? memoryBytes / mem.total * 100
        : null,
      memoryBytes: memoryBytes,
      cpu: item.cpu,
      processCount: item.processCount,
      pids: item.pids.slice(0, 20)
    };
  });

  let topAppMemoryBytes = 0;
  for (let i = 0; i < topApps.length; i++) {
    topAppMemoryBytes += topApps[i].memoryBytes || 0;
  }

  const drives = fsSize.map(function (drive) {
    return {
      mount: safeText(drive.mount),
      fs: safeText(drive.fs),
      type: safeText(drive.type),
      used: numberOrNull(drive.used),
      free: numberOrNull(drive.available),
      total: numberOrNull(drive.size),
      usedPercent: numberOrNull(drive.use)
    };
  });

  let currentNetworkBytes = 0;
  let downloadSpeed = null;
  let uploadSpeed = null;
  if (networkStats && networkStats.length > 0) {
    let rxBytes = 0;
    let txBytes = 0;
    for (let i = 0; i < networkStats.length; i++) {
      rxBytes += numberOrNull(networkStats[i].rx_bytes) || 0;
      txBytes += numberOrNull(networkStats[i].tx_bytes) || 0;
      downloadSpeed =
        Math.max(downloadSpeed || 0, numberOrNull(networkStats[i].rx_sec) || 0);
      uploadSpeed =
        Math.max(uploadSpeed || 0, numberOrNull(networkStats[i].tx_sec) || 0);
    }
    currentNetworkBytes = rxBytes + txBytes;
  }

  if (networkBaseline !== null) {
    const difference = currentNetworkBytes - networkBaseline;
    if (difference > 0) {
      networkSessionBytes += difference;
    }
  }
  networkBaseline = currentNetworkBytes;

  const controller = graphics && graphics.controllers && graphics.controllers[0]
    ? graphics.controllers[0]
    : null;
  const gpuUsage = controller
    ? numberOrNull(controller.utilizationGpu)
    : null;
  const gpuMemoryUsed = controller
    ? numberOrNull(controller.memoryUsed)
    : null;
  const gpuMemoryTotal = controller
    ? numberOrNull(controller.memoryTotal)
    : null;

  const ramModules = memLayout.map(function (module) {
    return {
      manufacturer: safeText(module.manufacturer),
      size: numberOrNull(module.size),
      type: safeText(module.type),
      speed: numberOrNull(module.clockSpeed)
    };
  });

  const cpuTemperature =
    cpuTemp && cpuTemp.main !== undefined ? numberOrNull(cpuTemp.main) : null;

  const deviceId = makeDeviceId(systemInfo || {});
  const networkConnected = Boolean(networkStats && networkStats.some(function (item) {
    return String(item.operstate || "").toLowerCase() === "up" ||
      (numberOrNull(item.rx_sec) || 0) > 0 ||
      (numberOrNull(item.tx_sec) || 0) > 0;
  }));
  const batteryCurrentCapacity = battery
    ? numberOrNull(battery.currentcapacity || battery.currentCapacity)
    : null;
  const batteryMaxCapacity = battery
    ? numberOrNull(battery.maxcapacity || battery.maxCapacity)
    : null;
  const batteryHasBattery = battery
    ? Boolean(battery.hasbattery || battery.hasBattery)
    : false;
  const batteryCharging = batteryStatus !== null
    ? (batteryStatus >= 6 && batteryStatus <= 9) || batteryStatus === 11
    : battery ? Boolean(battery.ischarging || battery.isCharging) : false;
  const batteryAcConnected = batteryStatus !== null
    ? acLineStatus !== null
      ? acLineStatus === 1
      : batteryStatus === 2 ||
        batteryStatus >= 6 && batteryStatus <= 9 ||
        batteryStatus === 11
    : battery ? Boolean(battery.acconnected || battery.acConnected) : false;

  return {
    cpu: {
      model: cpu ? safeText(cpu.brand) : "N/A",
      physicalCores: cpu ? numberOrNull(cpu.physicalCores) : null,
      cores: cpu ? numberOrNull(cpu.cores) : null,
      processors: cpu ? numberOrNull(cpu.processors) : null,
      usage: currentLoad ? numberOrNull(currentLoad.currentLoad) : null,
      speed: cpu ? numberOrNull(cpu.speed) : null,
      temperature: cpuTemperature,
      coreUsage: coreValues
    },
    ram: {
      total: mem ? numberOrNull(mem.total) : null,
      used: mem
        ? numberOrNull(mem.used !== undefined ? mem.used : mem.active)
        : null,
      available: mem ? numberOrNull(mem.available) : null,
      usedPercent: mem && mem.total
        ? ((mem.used !== undefined ? mem.used : mem.active) / mem.total) * 100
        : null,
      topApps: topApps,
      othersPercent: Math.max(
        0,
        ((mem && mem.total)
          ? ((mem.used !== undefined ? mem.used : mem.active) / mem.total) * 100
          : 0) -
          (mem && mem.total ? topAppMemoryBytes / mem.total * 100 : 0)
      )
    },
    gpu: {
      model: controller ? safeText(controller.model) : "N/A",
      usage: gpuUsage !== null && gpuUsage > 0
        ? gpuUsage
        : windowsGpu ? numberOrNull(windowsGpu.usage) : null,
      memoryUsed: gpuMemoryUsed !== null
        ? gpuMemoryUsed
        : windowsGpu ? numberOrNull(windowsGpu.memoryUsed) : null,
      memoryTotal: gpuMemoryTotal !== null && gpuMemoryTotal > 0
        ? gpuMemoryTotal
        : windowsGpu ? numberOrNull(windowsGpu.memoryTotal) : null,
      temperature: controller
        ? numberOrNull(controller.temperatureGpu)
        : null,
      driver: controller ? safeText(controller.driverVersion) : "N/A",
      vendor: controller ? safeText(controller.vendor) : "N/A"
    },
    storage: {
      drives: drives,
      disks: diskLayout.map(function (disk) {
        return {
          name: safeText(disk.name),
          model: safeText(disk.name),
          device: safeText(disk.device),
          type: safeText(disk.type),
          size: numberOrNull(disk.size)
        };
      })
    },
    network: {
      downloadSpeed: downloadSpeed,
      uploadSpeed: uploadSpeed,
      ping: ping && typeof ping === "number" ? ping : null,
      connected: networkConnected,
      sessionBytes: networkSessionBytes
    },
    battery: {
      available: process.platform === "win32" ||
        batteryHasBattery ||
        batteryStatus !== null,
      hasBattery: batteryHasBattery || batteryStatus !== null,
      percent: battery && battery.percent !== undefined
        ? numberOrNull(battery.percent)
        : null,
      charging: batteryCharging,
      acConnected: batteryAcConnected,
      timeRemaining: battery
        ? numberOrNull(
            battery.timeremaining !== undefined
              ? battery.timeremaining
              : battery.timeRemaining
          )
        : null,
      health: batteryCurrentCapacity && batteryMaxCapacity
        ? (batteryCurrentCapacity / batteryMaxCapacity) * 100
        : null
    },
    identity: {
      deviceId: deviceId,
      manufacturer: systemInfo ? safeText(systemInfo.manufacturer) : "N/A",
      model: systemInfo ? safeText(systemInfo.model) : "N/A",
      computerName: os.hostname() || "N/A",
      cpu: cpu ? safeText(cpu.brand) : "N/A",
      ramBytes: mem ? numberOrNull(mem.total) : null,
      ramModules: ramModules,
      storageBytes: fsSize.reduce(function (total, drive) {
        return total + (numberOrNull(drive.size) || 0);
      }, 0),
      windowsVersion: osInfo ? safeText(osInfo.distro) : "N/A",
      windowsRelease: osInfo ? safeText(osInfo.release) : "N/A",
      windowsInstallDate: winInstallDate,
      motherboard: baseboard ? safeText(baseboard.model) : "N/A",
      motherboardManufacturer: baseboard
        ? safeText(baseboard.manufacturer)
        : "N/A",
      bios: bios
        ? safeText(bios.vendor) + " " + safeText(bios.version)
        : "N/A",
      biosDate: bios ? safeText(bios.releaseDate) : "N/A",
      graphics: controller ? safeText(controller.model) : "N/A",
      purchaseDate: localData.purchaseDate || "",
      firstSeen: localData.firstSeen
    }
  };
}

function createWindow() {
  if (mainWindow) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 820,
    minHeight: 600,
    show: false,
    title: "cpUniverse",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.once("ready-to-show", function () {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.loadFile(path.join(__dirname, "..", "index.html"));

  mainWindow.on("closed", function () {
    mainWindow = null;
  });
}

ipcMain.handle("get-system-data", async function (event, forceRefresh) {
  if (systemDataRequest) {
    return systemDataRequest;
  }
  if (!forceRefresh && cachedSystemData &&
      Date.now() - cachedSystemDataTime < 15000) {
    return cachedSystemData;
  }

  systemDataRequest = getSystemData();
  try {
    cachedSystemData = await systemDataRequest;
    cachedSystemDataTime = Date.now();
    return cachedSystemData;
  } catch (error) {
    console.error("Could not collect system information:", error);
    return { error: "Unable to read hardware information." };
  } finally {
    systemDataRequest = null;
  }
});

ipcMain.handle("save-purchase-date", async function (event, date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }
  const data = readLocalData();
  data.purchaseDate = date;
  writeLocalData(data);
  return true;
});

ipcMain.handle("save-pdf", async function (event, options) {
  if (!options || !options.type || !options.data) {
    return { success: false, error: "Invalid PDF information." };
  }

  const result = await dialog.showSaveDialog({
    title: options.title || "Save PDF",
    defaultPath: options.fileName || "cpUniverse.pdf",
    filters: [{ name: "PDF Document", extensions: ["pdf"] }]
  });

  if (result.canceled || !result.filePath) {
    return { success: false, canceled: true };
  }

  try {
    const isCard = options.type === "id-card";
    const pdf = new jsPDF({
      orientation: isCard ? "landscape" : "portrait",
      unit: "mm",
      format: "a4"
    });
    pdf.setProperties({
      title: options.title || "cpUniverse",
      subject: "PC information",
      creator: "cpUniverse"
    });

    if (isCard) {
      drawIdCardPdf(pdf, options.data);
    } else if (options.type === "report") {
      drawReportPdf(pdf, options.data);
    } else {
      return { success: false, error: "Unknown PDF document type." };
    }

    const pdfBuffer = Buffer.from(pdf.output("arraybuffer"));
    fs.writeFileSync(result.filePath, pdfBuffer);
    return { success: true, filePath: result.filePath };
  } catch (error) {
    return { success: false, error: "Could not create the PDF." };
  }
});

function drawCardPanel(pdf, x, y, width, height, title, rows) {
  pdf.setDrawColor(0);
  pdf.setLineWidth(0.45);
  pdf.setFillColor(255, 255, 255);
  pdf.rect(x, y, width, height, "FD");
  pdf.setFillColor(0, 0, 0);
  pdf.rect(x, y, width, 13, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text(title, x + 5, y + 8.7);

  pdf.setTextColor(0, 0, 0);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  let rowY = y + 18;
  rows.forEach(function (row) {
    pdf.setTextColor(85, 85, 85);
    pdf.text(row[0], x + 5, rowY);
    pdf.setTextColor(0, 0, 0);
    pdf.setFont("helvetica", "bold");
    const valueWidth = width - 67;
    const valueLines = pdf.splitTextToSize(String(row[1]), valueWidth);
    pdf.text(valueLines, x + width - 8, rowY, { align: "right" });
    pdf.setFont("helvetica", "normal");
    pdf.setDrawColor(160, 160, 160);
    pdf.setLineDashPattern([0.5, 0.5], 0);
    pdf.line(x + 5, rowY + 3.2, x + 55, rowY + 3.2);
    pdf.setLineDashPattern([], 0);
    rowY += Math.max(12, valueLines.length * 4.5 + 7);
  });
}

function drawIdCardPdf(pdf, data) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const panelWidth = 128;
  const panelHeight = 174;
  const gap = 12;
  const x = (pageWidth - panelWidth * 2 - gap) / 2;
  const y = 25;

  drawCardPanel(pdf, x, y, panelWidth, panelHeight, "Front", data.front);
  drawCardPanel(
    pdf,
    x + panelWidth + gap,
    y,
    panelWidth,
    panelHeight,
    "Back",
    data.back
  );
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(85, 85, 85);
  pdf.text("cpUniverse Device ID Card", pageWidth / 2, 210, {
    align: "center"
  });
}

function drawReportPdf(pdf, data) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const left = 15;
  const right = pageWidth - 15;
  const contentWidth = right - left;

  pdf.setDrawColor(0);
  pdf.setLineWidth(0.45);
  pdf.rect(left, 15, contentWidth, 267);
  pdf.setFillColor(0, 0, 0);
  pdf.rect(left, 15, contentWidth, 1.2, "F");

  pdf.setTextColor(0, 0, 0);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.text("cpUniverse PC Clinic", left + 8, 32);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text("System health report", left + 8, 39);
  pdf.setFont("times", "bolditalic");
  pdf.setFontSize(34);
  pdf.text("Rx", right - 8, 39, { align: "right" });
  pdf.setDrawColor(0);
  pdf.line(left + 8, 44, right - 8, 44);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.rect(left + 8, 51, contentWidth - 16, 24);
  pdf.text("Computer:", left + 12, 59);
  pdf.setFont("helvetica", "bold");
  pdf.text(data.computer, left + 33, 59);
  pdf.setFont("helvetica", "normal");
  pdf.text("Date:", left + 112, 59);
  pdf.setFont("helvetica", "bold");
  pdf.text(data.date, left + 123, 59);
  pdf.setFont("helvetica", "normal");
  pdf.text("PC type:", left + 12, 68);
  pdf.setFont("helvetica", "bold");
  pdf.text(data.pcType, left + 31, 68);
  pdf.setFont("helvetica", "normal");
  pdf.text("Report no:", left + 112, 68);
  pdf.setFont("helvetica", "bold");
  pdf.text(data.reportNumber, left + 134, 68);

  const tableX = left + 8;
  const tableY = 82;
  const tableWidth = contentWidth - 16;
  const columns = [35, 75, 54];
  const rowHeight = 12;
  pdf.setFillColor(235, 235, 235);
  pdf.rect(tableX, tableY, tableWidth, rowHeight, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text("Part", tableX + 3, tableY + 8);
  pdf.text("Reading", tableX + columns[0] + 3, tableY + 8);
  pdf.text("Status", tableX + columns[0] + columns[1] + 3, tableY + 8);

  let rowY = tableY + rowHeight;
  pdf.setFont("helvetica", "normal");
  data.rows.forEach(function (row) {
    pdf.rect(tableX, rowY, tableWidth, rowHeight);
    pdf.text(row[0], tableX + 3, rowY + 8);
    pdf.text(row[1], tableX + columns[0] + 3, rowY + 8);
    pdf.setFont("helvetica", "bold");
    pdf.text(row[2], tableX + columns[0] + columns[1] + 3, rowY + 8);
    pdf.setFont("helvetica", "normal");
    rowY += rowHeight;
  });

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("Diagnosis", left + 8, rowY + 12);
  pdf.setDrawColor(0);
  pdf.line(left + 8, rowY + 15, right - 8, rowY + 15);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(data.diagnosis, left + 8, rowY + 23);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("Advice", left + 8, rowY + 38);
  pdf.line(left + 8, rowY + 41, right - 8, rowY + 41);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  data.advice.forEach(function (item, index) {
    pdf.text((index + 1) + ". " + item, left + 10, rowY + 49 + index * 7);
  });

  pdf.setDrawColor(0);
  pdf.line(right - 76, 248, right - 8, 248);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text("cpUniverse System Doctor", right - 42, 254, {
    align: "center"
  });
  pdf.setTextColor(85, 85, 85);
  pdf.text(
    "This report is a real hardware status report and is not a medical diagnosis.",
    left + 8,
    268
  );
}

app.whenReady().then(createWindow);

app.on("window-all-closed", function () {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", function () {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
