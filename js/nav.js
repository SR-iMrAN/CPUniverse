(function () {
  "use strict";

  var frame = document.getElementById("pageFrame");
  var links = document.querySelectorAll(".navbar a");
  var allowedPages = ["home", "cpu", "ram", "gpu", "storage", "network", "battery", "id-card", "report"];

  function sendResponse(source, id, value, error) {
    source.postMessage({
      type: "cpUniverse:response",
      id: id,
      value: value,
      error: error || null
    }, "*");
  }

  function showError(message) {
    var errorBox = document.getElementById("appError");
    if (!errorBox) {
      errorBox = document.createElement("div");
      errorBox.id = "appError";
      errorBox.setAttribute("role", "alert");
      errorBox.className = "app-error";
      document.querySelector(".app").insertBefore(
        errorBox,
        document.querySelector(".page-area")
      );
    }
    errorBox.textContent = message;
  }

  window.addEventListener("message", function (event) {
    if (event.source !== frame.contentWindow ||
        !event.data ||
        event.data.type !== "cpUniverse:request") {
      return;
    }

    var id = event.data.id;
    var method = event.data.method;
    var args = Array.isArray(event.data.args) ? event.data.args : [];

    if (method === "navigate") {
      var page = args[0];
      if (allowedPages.indexOf(page) !== -1) {
        window.location.hash = page;
        sendResponse(event.source, id, true);
      } else {
        sendResponse(event.source, id, null, "Unknown page.");
      }
      return;
    }

    if (method !== "getSystemData" &&
        method !== "savePurchaseDate" &&
        method !== "savePdf") {
      sendResponse(event.source, id, null, "Unsupported request.");
      return;
    }

    if (!window.cpUniverse ||
        typeof window.cpUniverse[method] !== "function") {
      showError("Electron system services are not available. Start this app with npm start.");
      sendResponse(event.source, id, null, "System service is not available.");
      return;
    }

    Promise.resolve(window.cpUniverse[method].apply(window.cpUniverse, args))
      .then(function (value) {
        sendResponse(event.source, id, value);
      })
      .catch(function (error) {
        showError(error.message || "System request failed.");
        sendResponse(event.source, id, null, error.message || "System request failed.");
      });
  });

  window.addEventListener("message", function (event) {
    if (event.source === frame.contentWindow &&
        event.data &&
        event.data.type === "cpUniverse:request" &&
        event.data.method === "getSystemData") {
      var errorBox = document.getElementById("appError");
      if (errorBox) {
        errorBox.remove();
      }
    }
  });

  function openPage() {
    var page = window.location.hash.replace("#", "") || "home";
    var found = false;

    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute("data-page") === page) {
        links[i].classList.add("active");
        links[i].setAttribute("aria-current", "page");
        found = true;
      } else {
        links[i].classList.remove("active");
        links[i].removeAttribute("aria-current");
      }
    }

    if (!found) {
      page = "home";
    }

    var pageUrl = "pages/" + page + ".html";
    if (!frame.src || frame.src.indexOf(pageUrl) === -1) {
      frame.src = pageUrl;
    }
  }

  window.addEventListener("hashchange", openPage);
  openPage();
})();
