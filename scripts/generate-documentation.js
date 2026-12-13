const fs = require("fs");
const path = require("path");
const { jsPDF } = require("jspdf");

const outputDirectory = path.join(__dirname, "..", "docs");
const outputFile = path.join(outputDirectory, "cpUniverse-Technical-Guide.pdf");

const pages = [
  {
    title: "cpUniverse Technical Guide",
    subtitle: "Complete application description, workflow, and file reference",
    blocks: [
      ["Overview",
        "cpUniverse is a Windows desktop dashboard that reads live hardware and operating-system information and presents it in a set of connected visual pages. It uses HTML, CSS, vanilla JavaScript, Electron, Node.js, systeminformation, and jsPDF."],
      ["What the application does",
        "It shows CPU, RAM, GPU, storage, network, battery, device identity, a health report, and downloadable PDF reports. It does not guess hardware readings: unavailable values are shown as N/A."],
      ["How to run and build",
        "Development: npm install followed by npm start. Installer: npm run build:win. The generated NSIS installer is written to dist/. Documentation: npm run docs:pdf."],
      ["Documentation scope",
        "This guide describes every page, the shared frontend files, Electron main/preload services, systeminformation calls, refresh behavior, buttons, PDF creation, packaging, and the complete runtime workflow."]
    ]
  },
  {
    title: "Application Architecture",
    blocks: [
      ["Entry points",
        "index.html is the Electron renderer shell. It contains the application header, navigation links, and a local iframe. pages/*.html are the individual dashboard views. electron/main.js creates the BrowserWindow and performs privileged operations."],
      ["Renderer isolation",
        "electron/preload.js uses contextBridge to expose only getSystemData, savePurchaseDate, and savePdf. Node integration is disabled in the renderer, and context isolation is enabled."],
      ["Shared communication",
        "A page calls window.cpUniverse.getSystemData(). js/system-api.js sends a postMessage request to js/nav.js. js/nav.js validates the request and calls the limited preload API. electron/main.js collects or returns cached data, then sends the result back through the same chain."],
      ["Security boundaries",
        "Page scripts cannot directly access Node modules or the filesystem. The main process owns hardware queries, local JSON storage, and PDF writing. The HTML pages use a local-only Content Security Policy."]
    ]
  },
  {
    title: "Home Page",
    blocks: [
      ["Files",
        "pages/home.html, js/home.js, css/home.css, plus the shared js/system-api.js and css/style.css."],
      ["What it shows",
        "A universe diagram with CPU at the center, RAM, GPU, network, storage, and battery nodes. It displays live component status, an overall health result, and quick CPU/RAM/GPU/storage readings."],
      ["Visual behavior",
        "The CPU is drawn as a yellow sun with rays and a central processor chip. The GPU is drawn as a crescent moon. Status dots use green, yellow, red, or gray for healthy, warning, critical, and unavailable readings."],
      ["Functions",
        "refreshHome(forceRefresh) requests live data and updates values, status levels, and the battery fill. cpuLevel(), ramLevel(), and batteryLevel() convert readings to status categories. formatPercent() and formatBytes() format display values."],
      ["Buttons and navigation",
        "The shared Refresh button forces a reading. The View Report and Device ID Card buttons navigate to those pages. Every component node is keyboard-accessible and opens its matching page."],
      ["Auto-refresh",
        "refreshHome() runs immediately, then every 15 seconds. The shared refresh button dispatches cpUniverse:refresh, which forces a fresh backend collection."]
    ]
  },
  {
    title: "CPU Page",
    blocks: [
      ["Files",
        "pages/cpu.html, js/cpu.js, css/cpu.css."],
      ["What it shows",
        "CPU model, physical and logical core counts, speed, overall usage, temperature when available, and a bar for every detected core."],
      ["Functions",
        "refreshCpu(forceRefresh) reads data and updates the CPU card and core bars. formatNumber() formats numeric readings, and temperatureText() handles unavailable sensors. The heartbeat animation is derived from CPU usage."],
      ["Buttons and behavior",
        "The shared Refresh button forces a reading. The page opens with a live request and refreshes every 15 seconds. The heartbeat becomes flat during loading and resumes with load-dependent speed and height after valid data arrives."],
      ["Data source",
        "electron/main.js calls si.currentLoad(), si.cpu(), and si.cpuTemperature(). Values that Windows or the sensor cannot provide remain N/A."]
    ]
  },
  {
    title: "RAM Page",
    blocks: [
      ["Files",
        "pages/ram.html, js/ram.js, css/ram.css."],
      ["What it shows",
        "Total, used, and available RAM, a memory usage bar, and buildings for the ten applications with the largest resident memory. An Others building represents the remaining used memory."],
      ["Process grouping",
        "electron/main.js groups process records by executable name, combines process counts and CPU values, and sums memRss resident memory in bytes. The groups are sorted from largest to smallest."],
      ["Why the Opera value is accurate",
        "Older logic converted systeminformation's percentage to bytes. That could produce a wrong value because the percentage is not a reliable byte estimate. The current code uses memRss directly. If memRss is unavailable, it falls back to the percentage multiplied by total RAM."],
      ["Functions",
        "refreshRam(forceRefresh) updates totals and buildings. addBuilding() creates a selectable building. showAppDetails() shows memory bytes, RAM share, CPU, process count, and PIDs. formatBytes() presents GB or MB."],
      ["Buttons and auto-refresh",
        "Select any building to inspect that application. The shared Refresh button forces a reading. The page automatically refreshes every 15 seconds."]
    ]
  },
  {
    title: "GPU Page",
    blocks: [
      ["Files",
        "pages/gpu.html, js/gpu.js, css/gpu.css."],
      ["What it shows",
        "Graphics adapter model, vendor, driver, GPU usage, used and total VRAM, and GPU temperature when exposed by Windows or the adapter."],
      ["Functions",
        "refreshGpu(forceRefresh) obtains system data and updates the visual GPU meter and detail rows. formatBytes() converts VRAM values; percentage and temperature helpers handle unavailable values."],
      ["Buttons and auto-refresh",
        "The shared Refresh button forces a fresh reading. The page loads immediately and refreshes every 15 seconds."],
      ["Data source",
        "electron/main.js calls si.graphics(). The first detected controller is used. If a GPU API does not expose usage, VRAM, or temperature, those values remain N/A."]
    ]
  },
  {
    title: "Storage Page",
    blocks: [
      ["Files",
        "pages/storage.html, js/storage.js, css/storage.css."],
      ["What it shows",
        "Each detected filesystem as a storage room, including used, free, total, and used percentage. It also shows physical disk information and BIOS details."],
      ["Functions",
        "refreshStorage(forceRefresh) updates drive cards and disk details. formatBytes() formats sizes, and the storage status logic marks nearly full drives as warning or critical."],
      ["Buttons and auto-refresh",
        "The shared Refresh button requests a fresh reading. The page refreshes every 15 seconds."],
      ["Data source",
        "electron/main.js calls si.fsSize(), si.diskLayout(), and si.bios(). Filesystem and physical-drive data are kept in separate structures because they describe different layers."]
    ]
  },
  {
    title: "Network Page",
    blocks: [
      ["Files",
        "pages/network.html, js/network.js, css/network.css."],
      ["What it shows",
        "Connection state, download and upload rates, ping, and session traffic accumulated while the app is open."],
      ["Functions",
        "refreshNetwork(forceRefresh) updates network readings and animated road lanes. formatRate() converts bytes per second to KB/s or MB/s. formatBytes() formats session traffic."],
      ["Session traffic",
        "electron/main.js records cumulative rx_bytes and tx_bytes, compares the current total with the previous reading, and adds positive differences to networkSessionBytes."],
      ["Buttons and auto-refresh",
        "The shared Refresh button forces a reading. The page refreshes every 15 seconds."],
      ["Data source",
        "si.networkStats() provides interface traffic and state; si.inetLatency('1.1.1.1') provides ping with a ten-second timeout."]
    ]
  },
  {
    title: "Battery Page",
    blocks: [
      ["Files",
        "pages/battery.html, js/battery.js, css/battery.css."],
      ["What it shows",
        "Battery percentage, charging state, AC connection, remaining time, health estimate, and whether the device is a laptop or desktop."],
      ["Functions",
        "refreshBattery(forceRefresh) updates the tank graphic and detail rows. batteryStatus() maps percentage to healthy, warning, or critical. formatMinutes() turns remaining minutes into a readable duration."],
      ["Buttons and auto-refresh",
        "The shared Refresh button forces a reading. The page refreshes every 15 seconds."],
      ["Data source",
        "electron/main.js calls si.battery(). Desktop PCs with no battery are shown as AC Power rather than as a failed battery reading."]
    ]
  },
  {
    title: "Device ID Card",
    blocks: [
      ["Files",
        "pages/id-card.html, js/id-card.js, css/id-card.css."],
      ["What it shows",
        "A locally generated device ID, computer and CPU details, RAM and storage capacity, Windows version, purchase date, motherboard, BIOS, graphics, RAM makers, installation date, and first-seen date."],
      ["Functions",
        "refreshCard(forceRefresh) updates the card. formatBytes() formats memory and storage. firstSeenText() converts the saved ISO timestamp to a local date."],
      ["Buttons",
        "Save stores a valid YYYY-MM-DD purchase date in cpUniverse.json through IPC. Download Card creates a PDF through the main process. The shared Refresh button forces a fresh hardware reading."],
      ["Privacy and auto-refresh",
        "Full hardware serial numbers are intentionally hidden. The page refreshes every 15 seconds. Purchase date and first-seen date are stored only in the Electron user-data directory."]
    ]
  },
  {
    title: "Report Page",
    blocks: [
      ["Files",
        "pages/report.html, js/report.js, css/report.css."],
      ["What it shows",
        "Computer identity, report date and number, PC type, component readings, status, overall diagnosis, and practical advice."],
      ["Functions",
        "refreshReport(forceRefresh) prepares current data and report rows. statusForCpu(), statusForRam(), and statusForStorage() classify readings. The diagnosis is critical if any component is critical, warning if any component is warning, and otherwise healthy."],
      ["Buttons",
        "Refresh Report forces a new reading. Download Report creates a PDF of the current report. The shared Refresh button also forces a reading."],
      ["Auto-refresh",
        "The report loads immediately and refreshes every 15 seconds. The report number and date update with the refresh timestamp."],
      ["PDF disclaimer",
        "The report is a real hardware-status report, not a medical diagnosis."]
    ]
  },
  {
    title: "Electron and System Information",
    blocks: [
      ["electron/main.js",
        "Creates the BrowserWindow, collects data, caches results for 15 seconds, deduplicates simultaneous requests, reads the Windows installation date with PowerShell, saves local data, and writes PDFs."],
      ["electron/preload.js",
        "Uses contextBridge and ipcRenderer to expose three approved methods. It does not expose arbitrary Node APIs."],
      ["systeminformation calls",
        "currentLoad, cpu, cpuTemperature, mem, memLayout, processes, graphics, fsSize, diskLayout, networkStats, battery, system, baseboard, bios, osInfo, and inetLatency."],
      ["Timeout and fallback rules",
        "Hardware calls have a 60-second timeout, except ping which has ten seconds. safeCall() resolves with a fallback instead of allowing one sensor to fail the complete dashboard. A missing sensor remains N/A."],
      ["Caching",
        "get-system-data returns cached data for 15 seconds unless forceRefresh is true. A single in-flight request is shared by concurrent page calls."]
    ]
  },
  {
    title: "PDF and Installer",
    blocks: [
      ["Application PDF creation",
        "The ID Card and Report pages send structured lines to the main process. save-pdf opens a native Windows Save dialog, creates a jsPDF document, adds pages as needed, and writes the PDF."],
      ["Technical guide PDF",
        "scripts/generate-documentation.js uses jsPDF to create docs/cpUniverse-Technical-Guide.pdf. Run npm run docs:pdf to regenerate it."],
      ["Windows installer",
        "package.json defines electron-builder's NSIS target for x64 Windows. npm run build:win creates an installable .exe in dist/. The installer can choose the installation directory and creates desktop and Start Menu shortcuts."],
      ["Packaged files",
        "The build includes the shell HTML, pages, CSS, JavaScript, Electron files, assets, and package metadata. Node dependencies are bundled by electron-builder."],
      ["Compatibility",
        "The installer targets 64-bit Windows. A 32-bit operating system requires a separate Electron build and a compatible Electron release."]
    ]
  },
  {
    title: "Complete Runtime Workflow",
    blocks: [
      ["1. Start",
        "Electron loads index.html and creates the preload bridge. js/nav.js loads the initial Home page in the iframe."],
      ["2. Request",
        "A page requests data through window.cpUniverse. js/system-api.js posts a request to the parent, which validates the method and forwards it to preload."],
      ["3. Collect",
        "electron/main.js checks cache or starts getSystemData(). systeminformation and PowerShell collect hardware data. Processes are grouped and resident memory is calculated in bytes."],
      ["4. Return",
        "The main process returns the object through IPC. js/nav.js responds to the iframe. js/system-api.js resolves the page request and removes the loading overlay."],
      ["5. Render",
        "The page-specific JavaScript formats the values and updates the DOM. Missing readings remain N/A."],
      ["6. Refresh",
        "Every page requests new data every 15 seconds. The shared Refresh button forces a cache bypass. The CPU heartbeat and all visual status elements follow the latest reading."],
      ["7. Export",
        "PDF buttons send structured data to the main process, which uses jsPDF and a native Save dialog. Local purchase date and first-seen values are saved in the Electron user-data directory."]
    ]
  }
];

function addFooter(pdf, pageNumber) {
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(90, 90, 90);
  pdf.text("cpUniverse Technical Guide", 14, 286);
  pdf.text(String(pageNumber), 196, 286, { align: "right" });
  pdf.setTextColor(0, 0, 0);
}

function addBlock(pdf, title, text, y) {
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text(title, 14, y);
  y += 7;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  const lines = pdf.splitTextToSize(text, 182);
  for (let i = 0; i < lines.length; i++) {
    if (y > 272) {
      pdf.addPage();
      addFooter(pdf, pdf.getNumberOfPages());
      y = 18;
    }
    pdf.text(lines[i], 14, y);
    y += 5.2;
  }
  return y + 6;
}

fs.mkdirSync(outputDirectory, { recursive: true });
const pdf = new jsPDF();

pages.forEach(function (section, index) {
  if (index > 0) {
    pdf.addPage();
  }
  const pageNumber = index + 1;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.text(section.title, 14, 22);
  if (section.subtitle) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.text(section.subtitle, 14, 31);
  }
  let y = section.subtitle ? 42 : 34;
  section.blocks.forEach(function (block) {
    y = addBlock(pdf, block[0], block[1], y);
  });
  addFooter(pdf, pageNumber);
});

pdf.setProperties({
  title: "cpUniverse Technical Guide",
  subject: "Application architecture, page descriptions, workflow, and packaging",
  author: "cpUniverse",
  creator: "cpUniverse"
});
pdf.save(outputFile);
console.log("Created " + outputFile);
