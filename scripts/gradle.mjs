// Spustí gradlew ve složce android/ (Windows i Linux): node scripts/gradle.mjs assembleRelease
import { spawnSync } from "node:child_process";

const win = process.platform === "win32";
const args = process.argv.slice(2);
const r = win
  ? spawnSync("cmd", ["/c", ".\\gradlew.bat", ...args], { cwd: "android", stdio: "inherit" })
  : spawnSync("sh", ["./gradlew", ...args], { cwd: "android", stdio: "inherit" });
process.exit(r.status ?? 1);
