const fs = require("fs");
const path = require("path");

const distDir = path.join(__dirname, "..", "electron-dist");
const jsPath = path.join(distDir, "main.js");
const cjsPath = path.join(distDir, "main.cjs");

if (!fs.existsSync(jsPath)) {
  console.error("electron-dist/main.js not found. Run tsc first.");
  process.exit(1);
}

fs.copyFileSync(jsPath, cjsPath);
console.log("Created electron-dist/main.cjs");
