const { contextBridge } = require("electron");
const { ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("cpUniverse", {
  appName: "cpUniverse",
  getSystemData: function (forceRefresh) {
    return ipcRenderer.invoke("get-system-data", forceRefresh === true);
  },
  savePurchaseDate: function (date) {
    return ipcRenderer.invoke("save-purchase-date", date);
  },
  savePdf: function (options) {
    return ipcRenderer.invoke("save-pdf", options);
  }
});
