import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { binaryAsset, contextPath, contextRevision } from "./agent-context-eval/corpus.mjs"

const revision = process.argv[2] ?? contextRevision
const output = process.argv[3] ?? "artifacts/agent-context-audit"
const require = createRequire(import.meta.url)
const markdown = createRequire(require.resolve("react-markdown"))
const gfmRequire = createRequire(require.resolve("remark-gfm"))
const { unified } = await import(pathToFileURL(markdown.resolve("unified")))
const { default: parse } = await import(pathToFileURL(markdown.resolve("remark-parse")))
const { default: gfm } = await import(pathToFileURL(gfmRequire.resolve("remark-gfm")))
const parser = unified().use(parse).use(gfm)
const segments = new Intl.Segmenter("en", { granularity: "sentence" })
const git = (args) => {
  const command = spawnSync("git", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 })
  if (command.status !== 0) throw new Error(command.stderr)
  return command.stdout
}
// Compare only files changed by the PR. New evidence on the target branch stays in the inventory.
const ancestor = git(["merge-base", revision, "HEAD"]).trim()
const diff = git(["diff", "--no-renames", "--name-status", "-z", ancestor, "--"]).split("\0")
const changes = new Map()
for (let i = 0; i + 1 < diff.length; i += 2) changes.set(diff[i + 1], diff[i])
const replacements = {
  "AGENTS.md": "Root routes every contribution to CONTRIBUTING.md. WORKFLOW.md and docs/delivery.md own phase and release decisions.",
  "CONTRIBUTING.md": "Shared implementation and verification policy, including UI and producer contract pointers.",
  "README.md": "package.json, CONTEXT.md and the public auth route tests describe commands and current behavior.",
  "app/api/AGENTS.override.md": "docs/api-consumer.md, eslint.config.mjs and tests/api. Transport and directive checks cover the cases identified below.",
  "app/lib/AGENTS.override.md": "app/lib contracts and helpers, docs/api-consumer.md, permission and architecture tests.",
  "components/AGENTS.override.md": "docs/design/DESIGN.md, components/localized-link.tsx and scripts/check-architecture.test.mjs.",
  "docs/i18n.md": "Retired upstream tutorial. app/lib/i18n/config.ts and routing.ts own the local locale implementation.",
  "docs/permission-sync.md": "docs/api-consumer.md#topics-and-dashboard-permissions records both formerly pending cases. The old synced-module list is historical.",
  "docs/signapse-entity-quick-detail.md": "docs/design/DESIGN.md, tests/components/local-entity-quick-detail-presentation.test.ts and local-entity-quick-detail-drawer.component.test.tsx.",
  "docs/personal-notes-title.md": "Remaining product decisions plus tests/api/personal-notes-action.test.ts and tests/components/personal-notes-header.component.test.tsx.",
}
const programs = /\.(ts|tsx|sh|py|css|json|csv|ya?ml|svg|png|webp|woff2?|pyc)$/i
const markdownFile = /\.(md|mdx|mdc|markdown|rules|rst|adoc|txt)$/i
const tree = git(["ls-tree", "-r", "-l", "-z", revision]).split("\0").flatMap(line => {
  const match = /^\d+ blob ([a-f0-9]+)\s+(\d+)\t(.+)$/.exec(line)
  if (!match) return []
  const [, oid, bytes, file] = match
  return contextPath(file)
    ? [{ oid, bytes: Number(bytes), file }]
    : []
})
const wanted = [...new Set(tree.filter(({ file }) => !binaryAsset(file)).map(({ oid }) => oid))]
const blobs = spawnSync("git", ["cat-file", "--batch"], { input: wanted.join("\n") + "\n", maxBuffer: 32 * 1024 * 1024 })
if (blobs.status !== 0) throw new Error(blobs.stderr.toString())
const contents = new Map()
let offset = 0
for (const oid of wanted) {
  const endHeader = blobs.stdout.indexOf(10, offset)
  const header = blobs.stdout.subarray(offset, endHeader).toString()
  const [returned, type, size] = header.split(" ")
  if (returned !== oid || type !== "blob" || !/^\d+$/.test(size)) throw new Error(`Invalid blob header: ${header}`)
  offset = endHeader + 1 + Number(size)
  contents.set(oid, blobs.stdout.subarray(endHeader + 1, offset).toString("utf8"))
  offset++
}
const codeRules = [
  [/next\.js 16 app router|clerk, shadcn\/ui|zod v4 or later|zod v4 for runtime/, "package.json"],
  [/supported locales and the default locale|mặc định tiếng việt|locale configuration/, "app/lib/i18n/config.ts"],
  [/dictionaries must keep the same typed shape|same typed shape as/, "app/lib/i18n/dictionaries/en.ts"],
  [/ci runs .*pnpm test:quality|verify.*runs .check.* on prs|manual dispatch on dev\/main/, ".github/workflows/verify.yml"],
  [/polls every 30 seconds|requires http 200|gets only .*api\/build-revision|prints pass with merge/, "scripts/verify-deploy.mjs"],
  [/dev\/main push concurrency|skips builds of .main.*preview|feature-branch pushes/, ".github/workflows/verify.yml and vercel.json"],
  [/locale roots redirect|anonymous visitors are redirected|the application emits .noindex/, "proxy.ts and app/[lang]/layout.tsx"],
  [/logo component (automatically|to display)|display variant \(default:|logo (height|width) in pixels/, "components/logo.tsx"],
  [/use.*pnpm (dev|build|start)|generates? next.js types|format ts\/tsx files/, "package.json scripts"],
  [/signal catalog|sanitized automatic next\.js spans|only exact .true. registers server telemetry|canonical.*backend.request/, "app/lib/observability/semantic.ts and instrumentation.ts"],
  [/content save.*title.*rename|title.*string \| null|persists.*summary rail|content schema version/, "app/lib/personal-notes/definitions.ts and tests/api/personal-notes-action.test.ts"],
]
const checks = [
  [/toLocaleString\(\).*directly during render|do not hardcode .*\/vi.*\/en/i, "eslint.config.mjs: UI locale literals and render formatters; scripts/check-architecture.test.mjs"],
  [/internal links must use .*localizedlink/, "eslint.config.mjs and scripts/check-architecture.test.mjs: app links import the locale wrapper; static locale prefixes are checked"],
  [/server-action modules must begin with|start .*action module with.*use server/, "eslint: no-restricted-syntax in app/api action.ts"],
  [/protected backend requests must use .*fetchauthenticated|recreate api base url handling/, "eslint: prohibit direct fetch in feature action.ts; remaining transport variants need coverage"],
  [/only files under .*components\/ui.*original ui primitives|compose application ui through wrappers/, "eslint: no-restricted-imports for primitive UI packages"],
  [/client-safe permission modules must not import/, "eslint: no-restricted-imports in permissions.ts"],
  [/keep server-only and client-only i18n modules separated/, "server-only marker in app/lib/i18n/server.ts"],
  [/do not create parallel ui routes|use .*app\/.lang.* and the locales/, "scripts/check-architecture.test.mjs: localized page placement"],
  [/permission failures must fail closed|absent.*permissions.*fail.closed/, "tests/core/permissions-i18n-utils.test.ts and tests/api/permissions-server.test.ts"],
  [/do not introduce .*any|flag .*any.*review finding/, "eslint-config-next/typescript: no-explicit-any"],
  [/localized .sign-in\/|public scope|public and protected routes/, "tests/core/public-auth-path.test.ts and tests/app/auth-routes.test.tsx"],
  [/must have .*alt text|image.*must.*alt|images need alt text|all images .*alt/, "JSX accessibility lint plus context-specific alt quality judgment"],
  [/keyboard (trap|navigation).*test|test.*tab order|contrast ratio|focus return|focus restoration/, "Candidate for accessibility fixture/component/browser probes"],
  [/typed (dto|schema)|using .*zod .*schema.*boundary|validate untrusted|fail.closed|schemas? must|requiredness|nullability/, "Candidate for contract types and targeted boundary tests"],
  [/no hardcoded.*locale|do not hardcode .\/vi|must .*localized|nội dung.*dictionary|copy hướng người dùng/, "Candidate for locale-specific component/action probes; avoid uncontrolled blanket string lint"],
  [/selectitem.*selectgroup|dropdownmenuitem.*dropdownmenugroup|dialog.*destructive (action|confirmation)|require.*confirm.*destructiv/, "Candidate for wrapper semantics or focused destructive-action probes"],
  [/global .*quickdetail|active global quick.detail route slot/, "scripts/check-architecture.test.mjs: no global quick-detail slot"],
  [/attempt.*retry|retry.*idempotenc|exactly once|cancel.*abort|cache.*header|debounce.*ms/, "Candidate for behavioral probes; identify owning module from the span"],
  [/require.*successful.*check|verify.*deployed revision|latest dev.push quality/, "scripts/verify-deploy.mjs and hosting policy; local script cannot set hosting policy"],
  [/utf-8|frontmatter|anchor.*link|relative imports|file convention|no.*bare import/, "Candidate for repository lint, structural or link validation"],
]
const layoutPaths = new Set(["WORKFLOW.md", "docs/design/DESIGN.md", "docs/design/DASHBOARD.md", "docs/api-consumer.md", "docs/delivery.md", "CONTRIBUTING.md", "CONTEXT.md"])
const metadata = /^(\s*[\w-]+:|\s+-\s+|---)/
const plain = (node) => node.type === "html" ? "" : (node.value ?? (node.children ?? []).map(plain).join(""))
const summary = {}
const corpus = []

for (const { oid, bytes: fileBytes, file } of tree) {
  const source = contents.get(oid) ?? ""
  const kind = /(?:^|\/)LICENSE(?:\.[^.]+)?$/i.test(file) ? "license"
    : /^\.agents\/skills\//.test(file) ? (file.endsWith("/SKILL.md") ? "skill" : markdownFile.test(file) ? "skill-reference" : "skill-support")
    : /\.(rules|mdc)$/.test(file) || /^\.codex\//.test(file) ? "agent-rule"
    : /^docs\/design\/evidence\/|^artifacts\/|^\.migration\/|^\.scratch\//.test(file) ? "historical-evidence"
    : /AGENTS(\.override)?\.md|^CONTRIBUTING\.md/.test(file) ? "instruction"
    : file === "WORKFLOW.md" ? "runtime-template"
    : /^docs\/adr\//.test(file) ? "adr"
    : programs.test(file) ? "structured"
    : "documentation"
  const claims = []
  let parsedSource = source
  let frontmatter = 0
  const history = /^historical-evidence|adr$/.test(kind) || /adaptation-plan|research|learnings/.test(file)
  function classify(start, end, ordinal, sentence) {
    const clean = sentence.replace(/\s+/g, " ").trim()
    if (!clean || /^[|:–-]+$/.test(clean) || /^(?:\{%.*?%\}\s*)+$/.test(clean) || /^\[[^\]]+\]$/.test(clean)) return
    const body = clean.toLowerCase()
    const code = codeRules.find(([rule]) => rule.test(body))
    const check = checks.find(([rule]) => rule.test(body))
    let category, reason, review
    if (file === "docs/permission-sync.md" && [19, 21, 22].includes(start)) {
      category = "judgment"
      reason = "docs/api-consumer.md#topics-and-dashboard-permissions — verified against deployed producer revision abbcf5bf"
      review = "verified"
    } else if (code && !history) {
      category = "restates"
      reason = code[1]
      review = "pattern"
    } else if (check && !history) {
      category = "mechanical"
      reason = check[1]
      review = "pattern"
    } else {
      category = "judgment"
      reason = history ? "Record of a decision, experiment or delivery; compare to versioned source before making normative" :
        layoutPaths.has(file) ? "Owner, product/design intent, runtime handoff, or context-dependent decision; inspect span" :
        file.startsWith(".agents/") ? "Technique, trade-off or reference; default for unconfirmed mechanical candidates" :
        "Context-dependent policy or unconfirmed mechanical candidate"
      review = "default"
    }
    claims.push([start, end, ordinal, category, reason, review])
  }
  if (source.startsWith("---\n")) {
    const lines = source.split("\n")
    const end = lines.indexOf("---", 1)
    if (end > 0) {
      frontmatter = end + 1
      for (let i = 1; i < end; i++) {
        if (!lines[i].trim() || !metadata.test(lines[i])) continue
        const key = lines[i].split(":", 1)[0].trim()
        claims.push([i + 1, i + 1, 1, key === "description" ? "judgment" : "mechanical", key === "description" ? "Discovery trigger text" : "Frontmatter metadata consumed by tooling", "structured"])
      }
      parsedSource = lines.slice(frontmatter).join("\n")
    }
  }
  let examples = 0
  let structural = 0
  function visit(node) {
    if (node.type === "code") { examples++; return }
    if (["heading", "definition", "thematicBreak", "html"].includes(node.type)) { structural++; return }
    if (["paragraph", "tableCell"].includes(node.type)) {
      let n = 0
      for (const { segment } of segments.segment(plain(node))) {
        classify(node.position.start.line + frontmatter, node.position.end.line + frontmatter, ++n, segment)
      }
      return
    }
    for (const child of node.children ?? []) visit(child)
  }
  if (source && markdownFile.test(file)) visit(parser.parse(parsedSource))
  // Structured skill resources contain natural-language rubrics and guidance too.
  if (/\.(csv|ya?ml|json)$/i.test(file) && file.startsWith(".agents/skills/")) {
    const lines = source.split(/\r?\n/)
    lines.forEach((line, i) => {
      if (/\.csv$/i.test(file) && i > 0) classify(i + 1, i + 1, 1, line)
      if (/\/evals\/.*\.json$/i.test(file) && /^\s*(?:"(?:prompt|expected_output)"\s*:|"(?!.*":))/.test(line)) classify(i + 1, i + 1, 1, line)
      if (/\.ya?ml$/i.test(file) && /^\s*(?:short_description|default_prompt):/.test(line)) classify(i + 1, i + 1, 1, line)
    })
  }
  summary[kind] ??= { files: 0, bytes: 0, claims: 0 }
  summary[kind].files++
  summary[kind].bytes += fileBytes
  summary[kind].claims += claims.length
  const change = changes.get(file)
  const disposition = change === "D" ? "removed" : change ? "edited" : "retained"
  const destination = replacements[file] ?? (change === "D" && (file.startsWith(".agents/skills/") || file === "skills-lock.json")
    ? "Removed from the project skill bundle. Per-file usage is in access.json; the experiment compares bundles."
    : undefined)
  corpus.push({ path: file, oid, bytes: fileBytes, kind, disposition, destination, examples, structural, claims })
}
fs.mkdirSync(output, { recursive: true })
fs.writeFileSync(path.join(output, "inventory.jsonl"), corpus.map(row => JSON.stringify(row)).join("\n") + "\n")
const counts = Object.fromEntries(["restates", "mechanical", "judgment"].map(category => [
  category, corpus.reduce((n, row) => n + row.claims.filter(claim => claim[3] === category).length, 0),
]))
console.log(JSON.stringify({ revision: git(["rev-parse", revision]).trim(), files: corpus.length, bytes: corpus.reduce((n, row) => n + row.bytes, 0), counts, summary }, null, 2))
