import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const revision = process.argv[2] ?? "39d0bb37"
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
const programs = /\.(ts|tsx|sh|py|css|json|csv|ya?ml|svg|png|webp|woff2?|pyc)$/i
const markdownFile = /\.(md|mdx|mdc|markdown|rules|rst|adoc|txt)$/i
const tree = git(["ls-tree", "-r", "-l", "-z", revision]).split("\0").flatMap(line => {
  const match = /^\d+ blob ([a-f0-9]+)\s+(\d+)\t(.+)$/.exec(line)
  if (!match) return []
  const [, oid, bytes, file] = match
  return markdownFile.test(file) || /^\.(agents|codex|cursor|claude)\//.test(file) || file === "skills-lock.json"
    ? [{ oid, bytes: Number(bytes), file }]
    : []
})
const wanted = [...new Set(tree.filter(({ file }) => markdownFile.test(file)).map(({ oid }) => oid))]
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
    if (code && !history) {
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
  if (source) visit(parser.parse(parsedSource))
  summary[kind] ??= { files: 0, bytes: 0, claims: 0 }
  summary[kind].files++
  summary[kind].bytes += fileBytes
  summary[kind].claims += claims.length
  corpus.push({ path: file, bytes: fileBytes, kind, examples, structural, claims })
}
fs.mkdirSync(output, { recursive: true })
fs.writeFileSync(path.join(output, "inventory.jsonl"), corpus.map(row => JSON.stringify(row)).join("\n") + "\n")
const counts = Object.fromEntries(["restates", "mechanical", "judgment"].map(category => [
  category, corpus.reduce((n, row) => n + row.claims.filter(claim => claim[3] === category).length, 0),
]))
console.log(JSON.stringify({ revision: git(["rev-parse", revision]).trim(), files: corpus.length, bytes: corpus.reduce((n, row) => n + row.bytes, 0), counts, summary }, null, 2))
