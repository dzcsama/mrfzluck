const { app, BrowserWindow } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

// Portable builds unpack in a temporary directory. Keep progress in a stable profile.
const profile = path.join(app.getPath("appData"), "blackflow-blade-demo");
fs.mkdirSync(profile, { recursive: true });
app.setPath("userData", profile);
let win;
function openGame() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#081716",
    autoHideMenuBar: true,
    ...(process.platform === "win32"
      ? { icon: path.join(__dirname, "assets", "game.ico") }
      : {}),
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("before-input-event", (event, input) => {
    if (input.key === "F11") {
      event.preventDefault();
      if (input.type === "keyDown" && !input.isAutoRepeat)
        win.setFullScreen(!win.isFullScreen());
    }
  });
  win.loadFile(path.join(__dirname, "index.html"));
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(openGame);
  app.on("window-all-closed", () => app.quit());
}
