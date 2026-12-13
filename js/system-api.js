(function () {
  "use strict";

  var nextRequestId = 1;
  var pendingRequests = {};
  var loadingCount = 0;
  var loaderTimer = null;
  var loader = document.createElement("div");
  loader.className = "page-loader";
  loader.setAttribute("role", "status");
  loader.setAttribute("aria-live", "polite");
  loader.innerHTML =
    "<div class=\"page-loader-box\">" +
    "<span class=\"page-loader-spinner\" aria-hidden=\"true\"></span>" +
    "<b>Reading live PC information...</b>" +
    "</div>";
  document.body.appendChild(loader);

  function startLoading() {
    loadingCount += 1;
    if (loadingCount === 1) {
      loaderTimer = window.setTimeout(function () {
        if (loadingCount > 0) {
          loader.classList.add("visible");
        }
      }, 180);
    }
  }

  function stopLoading() {
    loadingCount = Math.max(0, loadingCount - 1);
    if (loadingCount === 0) {
      window.clearTimeout(loaderTimer);
      loader.classList.remove("visible");
    }
  }

  function request(method, args) {
    return new Promise(function (resolve, reject) {
      var isDataRequest = method === "getSystemData";
      if (isDataRequest) {
        startLoading();
      }

      var id = nextRequestId++;
      var timer = window.setTimeout(function () {
        delete pendingRequests[id];
        if (isDataRequest) {
          stopLoading();
        }
        reject(new Error("The system data request timed out."));
      }, 120000);

      pendingRequests[id] = {
        resolve: resolve,
        reject: reject,
        timer: timer,
        isDataRequest: isDataRequest
      };

      window.parent.postMessage({
        type: "cpUniverse:request",
        id: id,
        method: method,
        args: args
      }, "*");
    });
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent || !event.data ||
        event.data.type !== "cpUniverse:response") {
      return;
    }

    var pending = pendingRequests[event.data.id];
    if (!pending) {
      return;
    }

    window.clearTimeout(pending.timer);
    delete pendingRequests[event.data.id];
    if (pending.isDataRequest) {
      stopLoading();
    }

    if (event.data.error) {
      pending.reject(new Error(event.data.error));
    } else if (event.data.value && event.data.value.error) {
      pending.reject(new Error(event.data.value.error));
    } else {
      var errorBox = document.getElementById("pageError");
      if (errorBox) {
        errorBox.remove();
      }
      pending.resolve(event.data.value);
    }
  });

  window.addEventListener("unhandledrejection", function (event) {
    var message = event.reason && event.reason.message
      ? event.reason.message
      : "Could not read the PC information.";
    var box = document.getElementById("pageError");
    if (!box) {
      box = document.createElement("p");
      box.id = "pageError";
      box.setAttribute("role", "alert");
      box.className = "page-error";
      document.body.insertBefore(box, document.body.firstChild);
    }
    box.textContent = "Could not load live data: " + message;
  });

  window.cpUniverse = {
    getSystemData: function (forceRefresh) {
      return request("getSystemData", [forceRefresh === true]);
    },
    savePurchaseDate: function (date) {
      return request("savePurchaseDate", [date]);
    },
    savePdf: function (options) {
      return request("savePdf", [options]);
    },
    navigate: function (page) {
      return request("navigate", [page]);
    }
  };

  var header = document.querySelector(".page-head");
  if (header) {
    var refreshButton = document.createElement("button");
    refreshButton.className = "button button-plain refresh-button";
    refreshButton.type = "button";
    refreshButton.textContent = "Refresh";
    refreshButton.title = "Force a fresh PC data reading";
    refreshButton.addEventListener("click", function () {
      document.dispatchEvent(new CustomEvent("cpUniverse:refresh"));
    });
    header.appendChild(refreshButton);
  }

  document.addEventListener("click", function (event) {
    var link = event.target.closest("a[href^='#']");
    if (!link) {
      return;
    }

    var page = link.getAttribute("href").slice(1);
    if (page) {
      event.preventDefault();
      window.cpUniverse.navigate(page);
    }
  });
})();
