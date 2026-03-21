const fs = require("fs");
const path = require("path");

const distDir = path.join(__dirname, "..", "electron-dist");
const mainJsPath = path.join(distDir, "main.js");
const mainCjsPath = path.join(distDir, "main.cjs");
const distPackageJsonPath = path.join(distDir, "package.json");

if (!fs.existsSync(mainJsPath)) {
  console.error("electron-dist/main.js not found. Run tsc first.");
  process.exit(1);
}

// create main.cjs for Electron entry
fs.copyFileSync(mainJsPath, mainCjsPath);
console.log("Created electron-dist/main.cjs");

// force all files inside electron-dist to be treated as CommonJS
fs.writeFileSync(
  distPackageJsonPath,
  JSON.stringify({ type: "commonjs" }, null, 2),
  "utf8"
);
console.log("Created electron-dist/package.json with type=commonjs");