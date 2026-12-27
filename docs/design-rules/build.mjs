// rules.yaml (source of truth, human edited) -> rules.json (what the browser loads). Validates before writing.
import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "yaml";
import { validateLibrary } from "../../public/js/play2/rules.js";
const dir = new URL("./", import.meta.url);
const lib = parse(readFileSync(new URL("rules.yaml", dir), "utf8"));
const errs = validateLibrary(lib);
if (errs.length) { console.error("rules.yaml is invalid:\n" + errs.map((e) => "  " + e).join("\n")); process.exit(1); }
writeFileSync(new URL("rules.json", dir), JSON.stringify(lib, null, 2) + "\n");
console.log(`rules.json: ${lib.rules.length} rules, ${lib.rulesets.length} rulesets`);
