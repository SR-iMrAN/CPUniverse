(function () {
  "use strict";

  var tankWater = document.getElementById("tankWater");
  var tankWave = document.getElementById("tankWave");
  var tankText = document.getElementById("tankText");
  var tankModeText = document.getElementById("tankModeText");
  var tankHeight = 209;
  var tankBottom = 285;

  function setWater(percent, color) {
    var safePercent = Math.max(0, Math.min(100, percent));
    var height = tankHeight * safePercent / 100;
    var y = tankBottom - height;

    tankWater.setAttribute("y", y);
    tankWater.setAttribute("height", height);
    tankWater.setAttribute("fill", color);
    tankWave.setAttribute(
      "d",
      "M72 " + y +
      " Q88 " + (y - 5) + " 104 " + y +
      " T136 " + y +
      " T168 " + y +
      " T200 " + y +
      " T232 " + y +
      " T264 " + y +
      " T296 " + y +
      " V" + tankBottom + " H72 Z"
    );
    tankWave.classList.toggle("visible", height > 0);
  }

  function refreshBattery(forceRefresh) {
    window.cpUniverse.getSystemData(forceRefresh === true).then(function (data) {
      var battery = data.battery;
      var level = document.getElementById("batteryLevel");
      var source = document.getElementById("batterySource");
      var status = document.getElementById("batteryStatus");
      var health = document.getElementById("batteryHealth");
      var time = document.getElementById("batteryTime");
      var tag = document.getElementById("batteryTag");
      var powerArrow = document.getElementById("powerArrow");

      if (!battery.available) {
        document.getElementById("batterySub").textContent =
          "Battery and power status are not available from this PC.";
        level.textContent = "N/A";
        source.textContent = "N/A";
        status.textContent = "N/A";
        health.textContent = "N/A";
        time.textContent = "N/A";
        tankText.textContent = "N/A";
        tankModeText.textContent = "No reading";
        setWater(0, "#9a9a9a");
        powerArrow.classList.remove("visible");
        tag.className = "status-tag status-na";
        tag.lastElementChild.textContent = "N/A";
        return;
      }

      document.addEventListener("cpUniverse:refresh", function () {
        refreshBattery(true);
      });

      if (!battery.hasBattery) {
        document.getElementById("batterySub").textContent =
          "Desktop or no battery detected. AC power is always in use.";
        level.textContent = "No battery";
        source.textContent = "AC power";
        status.textContent = "AC power in use";
        health.textContent = "N/A";
        time.textContent = "N/A";
        tankText.textContent = "AC POWER";
        tankModeText.textContent = "Power from wall";
        setWater(100, "#9fc5df");
        powerArrow.classList.add("visible");
        tag.className = "status-tag status-ok";
        tag.lastElementChild.textContent = "AC Power";
        return;
      }

      var percent = battery.percent;
      var hasPercentage = typeof percent === "number" && isFinite(percent);
      var acConnected = Boolean(battery.acConnected || battery.charging);
      var sourceText = acConnected ? "AC power" : "DC battery";
      var statusText = acConnected
        ? (battery.charging ? "Charging from AC" : "Plugged in · battery full")
        : "Running on battery";
      var fillColor = !hasPercentage
        ? "#9a9a9a"
        : percent <= 20
          ? "#d63c32"
          : percent <= 40
            ? "#e0a800"
            : "#4a90d9";

      document.getElementById("batterySub").textContent =
        "Laptop power source switches automatically between AC and battery.";
      level.textContent = hasPercentage ? Math.round(percent) + "%" : "N/A";
      source.textContent = sourceText;
      status.textContent = statusText;
      health.textContent = typeof battery.health === "number"
        ? battery.health.toFixed(0) + "%"
        : "N/A";
      time.textContent = typeof battery.timeRemaining === "number" &&
        battery.timeRemaining >= 0
        ? Math.floor(battery.timeRemaining / 60) + " h " +
          Math.round(battery.timeRemaining % 60) + " min"
        : "N/A";
      tankText.textContent = hasPercentage ? Math.round(percent) + "%" : "N/A";
      tankModeText.textContent = acConnected ? "AC power" : "DC power";
      setWater(hasPercentage ? percent : 0, fillColor);
      powerArrow.classList.toggle("visible", acConnected);
      tag.className = "status-tag " +
        (hasPercentage && percent <= 20 ? "status-low" : "status-ok");
      tag.lastElementChild.textContent = acConnected ? "AC connected" : "On battery";
    });
  }

  refreshBattery();
  setInterval(refreshBattery, 15000);
})();
