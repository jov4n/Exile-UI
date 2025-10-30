const { app, BrowserWindow, ipcMain, globalShortcut } = require('electron');
const path = require('path');
const robot = require('robotjs');
const { parsePoB } = require('./pob');
const { getTreeData } = require('./tree-data');

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.maximize();
  mainWindow.loadFile('src/index.html');
  mainWindow.webContents.openDevTools();

  let isInteractive = true; // Start in interactive mode for setup
  mainWindow.setIgnoreMouseEvents(false);

  // --- Global Hotkey ---
  globalShortcut.register('F6', () => {
    isInteractive = !isInteractive;
    mainWindow.setIgnoreMouseEvents(!isInteractive);
    // Notify renderer of the state change
    mainWindow.webContents.send('set-interactive', isInteractive);
    console.log(`Overlay is now ${isInteractive ? 'interactive' : 'tracking'}`);
  });

  // --- Mouse Tracking ---
  let isDragging = false;
  let lastMousePos = { x: 0, y: 0 };
  setInterval(() => {
    if (!isInteractive) {
      const mouse = robot.getMousePos();
      const leftButtonState = robot.getMouseState().left;

      if (leftButtonState && !isDragging) {
        isDragging = true;
        lastMousePos = mouse;
      } else if (!leftButtonState && isDragging) {
        isDragging = false;
      }

      if (isDragging) {
        const delta = {
          x: mouse.x - lastMousePos.x,
          y: mouse.y - lastMousePos.y,
        };
        mainWindow.webContents.send('mouse-drag', delta);
      }
      lastMousePos = mouse;
    }
  }, 16); // ~60 FPS

  // --- Automatic Tree Detection ---
  let isTreeVisible = false;
  const TARGET_COLOR = { r: 165, g: 138, b: 107 }; // Brownish-gold
  const COLOR_TOLERANCE = 25; // Increased tolerance
  const GRID_SIZE = 5; // Check a 5x5 grid of pixels
  const SAMPLE_SPACING = 10; // 10 pixels between sample points

  setInterval(() => {
    const { width, height } = mainWindow.getBounds();
    const startX = Math.floor(width / 2) - Math.floor(GRID_SIZE / 2) * SAMPLE_SPACING;
    const startY = Math.floor(height * 0.15);

    let totalR = 0, totalG = 0, totalB = 0;

    for (let i = 0; i < GRID_SIZE; i++) {
      for (let j = 0; j < GRID_SIZE; j++) {
        const x = startX + i * SAMPLE_SPACING;
        const y = startY + j * SAMPLE_SPACING;
        const hex = robot.getPixelColor(x, y);
        totalR += parseInt(hex.substring(0, 2), 16);
        totalG += parseInt(hex.substring(2, 4), 16);
        totalB += parseInt(hex.substring(4, 6), 16);
      }
    }

    const avgR = totalR / (GRID_SIZE * GRID_SIZE);
    const avgG = totalG / (GRID_SIZE * GRID_SIZE);
    const avgB = totalB / (GRID_SIZE * GRID_SIZE);

    const distance = Math.sqrt(
      Math.pow(TARGET_COLOR.r - avgR, 2) +
      Math.pow(TARGET_COLOR.g - avgG, 2) +
      Math.pow(TARGET_COLOR.b - avgB, 2)
    );

    const treeIsLikelyOpen = distance < COLOR_TOLERANCE;

    if (treeIsLikelyOpen && !isTreeVisible) {
      isTreeVisible = true;
      mainWindow.show();
      console.log('Tree detected, showing overlay.');
    } else if (!treeIsLikelyOpen && isTreeVisible) {
      isTreeVisible = false;
      mainWindow.hide();
      console.log('Tree closed, hiding overlay.');
    }
  }, 1000); // Check once per second
}

app.whenReady().then(() => {
  // --- IPC Handlers ---
  ipcMain.handle('pob:parse', async (event, pobString) => {
    console.log('Main process received PoB string for parsing.');
    try {
      return parsePoB(pobString);
    } catch (error) {
      console.error('Error parsing PoB in main process:', error);
      return null;
    }
  });

  ipcMain.handle('tree:get-data', async (event, version, poeVersion = '') => {
    console.log(`Main process received request for tree data v${version}.`);
    try {
      return await getTreeData(version, poeVersion);
    } catch (error) {
      console.error('Error getting tree data in main process:', error);
      return null;
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
