// Run after the build (npm run build does): writes dist/whats-new.json, every entry of What's new - a page any
// number of versions behind lists all that has come since its own (it was the newest eight days: further behind
// than that, the older ones were left out).
// A page that is a version behind asks the site for it in More > Update, and shows what the update brings before
// it is taken - the page itself only knows the list it was built with.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { UPDATES } from "../src/ui/updates";

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string; appVersion?: string };
// (This fork shows its own version, appVersion: the one More > Version and the update packages go by.)
const version = pkg.appVersion ?? pkg.version;
if (existsSync("dist")) {
  writeFileSync("dist/whats-new.json", JSON.stringify({ version, updates: UPDATES }));
  console.log(`dist/whats-new.json: version ${version}, ${UPDATES.length} entries`);
}
