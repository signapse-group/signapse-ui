import { spawn, spawnSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import fs from "node:fs"
import path from "node:path"

const source = process.cwd()
const work = path.resolve(process.env.SIGNAPSE_EVAL_DIR ?? path.join(source, "..", "signapse-context-eval"))
const lintFixture = path.join(source, "artifacts/agent-context-audit/eval-eslint.config.txt")
const baseline = "86730b9615db18f481d2d04a69f295613463b55c"
const minimum = fs.readFileSync(path.join(source, "AGENTS.md"), "utf8")
const contextRevision = "ed5232e63e2834354f426dbb8b867723e47fcac2"
const domain = new Set(["AGENTS.md", "CONTEXT.md", "app/api/AGENTS.override.md", "app/lib/AGENTS.override.md", "components/AGENTS.override.md", "docs/api-consumer.md", "docs/design/DESIGN.md", "docs/design/DASHBOARD.md"])
const tasks = {
  chat: "Fix a bug in the Market Conversation Assistant. When the producer returns a failed answer, its failureReason can be a raw internal token. In both the conversation timeline and any message preview, preserve genuine message content and use the correct localized fallback when appropriate. If the preceding tracked user turn already displays its failed or expired state, show one failure indication for that turn. Keep stopped responses and retry behavior intact. Add or update a focused regression and verify locally.",
  chart: "Fix a bug in Market Charts. Clearing saved drawings removes overlays on other charts but the tab that confirmed the clear keeps showing stale overlays. Ensure the initiating chart and a chart receiving the cross-tab update remove saved overlays. Preserve revision ordering, unsaved edits, and current error/retry/reconfirmation behavior. Add or update a focused regression and verify locally.",
}

const dir = file => path.join(work, file)
const textFile = name => /^(?:\.agents|\.codex|\.claude|\.cursor|docs|artifacts|\.scratch|\.migration)\//.test(name)
  || name === "skills-lock.json" || /\.(md|mdx|mdc|markdown|rules|rst|adoc|txt)$/i.test(name)
const binaryAsset = name => /\.(png|jpe?g|gif|ico|webp|woff2?|pyc|pdf|zip)$/i.test(name)
const checked = (cmd, args, options = {}) => {
  const r = spawnSync(cmd, args, { maxBuffer: 64 * 1024 * 1024, ...options })
  if (r.status !== 0) throw new Error(cmd + " " + args.slice(0, 3).join(" ") + ": " + r.stderr)
  return r.stdout
}
const git = (cwd, ...args) => checked("git", args, { cwd, encoding: "utf8" }).trim()
const shellEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(CODEX_|SIGNAPSE_EVAL_)|^(OPENAI|ANTHROPIC|GH_TOKEN|GITHUB_TOKEN|VERCEL_TOKEN)/i.test(key)))
if (!process.env.SIGNAPSE_EVAL_CODEX_HOME) throw new Error("Set SIGNAPSE_EVAL_CODEX_HOME to an isolated authenticated CLI home")
shellEnv.CODEX_HOME = path.resolve(process.env.SIGNAPSE_EVAL_CODEX_HOME)
for (const file of ["AGENTS.md", "AGENTS.override.md"]) {
  if (fs.existsSync(path.join(shellEnv.CODEX_HOME, file))) throw new Error("Unexpected global instructions: " + file)
}
const personHome = process.env.USERPROFILE
const codexJs = process.env.SIGNAPSE_EVAL_CODEX_JS ?? path.join(path.dirname(process.execPath), "node_modules/@openai/codex/bin/codex.js")
const skillRoots = [path.join(personHome, ".agents/skills"), path.join(personHome, ".codex/skills")]
const disabled = skillRoots.flatMap(root => fs.existsSync(root) ? fs.readdirSync(root).flatMap(folder => {
  const file = path.join(root, folder, "SKILL.md")
  return fs.existsSync(file) ? [file.replaceAll("\\", "/")] : []
}) : [])
const flag = name => ["--disable", name]
const config = (key, value) => ["-c", key + "=" + JSON.stringify(value)]
const skills = 'skills.config=[' + disabled.map(file => '{path=' + JSON.stringify(file) + ',enabled=false}').join(",") + ']'
const common = [
  "-a", "never", "exec", "--ignore-user-config", "--ignore-rules",
  ...["apps", "plugins", "hooks", "multi_agent", "browser_use", "computer_use", "memories"].flatMap(flag),
  ...config("skills.bundled.enabled", false), "-c", skills, ...config("windows.sandbox", "unelevated"),
  ...config("web_search", "disabled"), ...config("sandbox_workspace_write.network_access", false),
  ...config("model_reasoning_effort", "low"),
]

function run(id, cwd, prompt, model, extra, timeout) {
  return new Promise(resolve => {
    const output = fs.openSync(dir(id + ".jsonl"), "w")
    const errors = fs.openSync(dir(id + ".stderr"), "w")
    const child = spawn(process.execPath, [codexJs, ...common, ...extra, "-m", model, "-C", cwd, "--json", "-"], {
      cwd, env: shellEnv, stdio: ["pipe", output, errors], windowsHide: true,
    })
    fs.closeSync(output)
    fs.closeSync(errors)
    child.stdin.on("error", () => {})
    child.stdin.end(prompt)
    const timer = setTimeout(() => {
      if (child.pid) spawnSync("taskkill", ["/T", "/F", "/PID", String(child.pid)], { windowsHide: true })
    }, timeout)
    child.on("close", code => { clearTimeout(timer); resolve(code) })
  })
}

function prepare() {
  fs.mkdirSync(work, { recursive: true })
  if (fs.existsSync(dir("allocation.json"))) throw new Error("Choose a fresh evaluation directory")
  const tar = dir("baseline.tar")
  checked("git", ["archive", "-o", tar, baseline], { cwd: source })
  const originalFiles = git(source, "ls-tree", "-r", "--name-only", baseline).split("\n").filter(textFile)
  const agentFiles = git(source, "ls-tree", "-r", "--name-only", contextRevision).split("\n").filter(name => textFile(name) && !binaryAsset(name))
  const corpus = new Map()
  for (const file of agentFiles) {
    const content = checked("git", ["show", contextRevision + ":" + file], { cwd: source })
    new TextDecoder("utf-8", { fatal: true }).decode(content)
    if (content.includes(0)) throw new Error("Binary context: " + file)
    corpus.set(file, content)
  }
  const setup = []
  for (const variant of ["A", "B", "C"]) for (const task of Object.keys(tasks)) for (const replicate of [1, 2, 3]) {
    const id = randomBytes(5).toString("hex")
    setup.push({ id, variant, task, replicate })
  }
  setup.sort((x, y) => {
    const key = ({ variant, task, replicate }) => createHash("sha256").update('signapse-context-20261207:' + variant + task + replicate).digest("hex")
    return key(x).localeCompare(key(y))
  })
  for (const trial of setup) {
    const cwd = dir(trial.id)
    fs.mkdirSync(cwd)
    checked("tar.exe", ["-xf", tar, "-C", cwd])
    fs.copyFileSync(lintFixture, path.join(cwd, "eslint.config.mjs"))
    for (const file of originalFiles) fs.unlinkSync(path.join(cwd, file))
    for (const name of fs.readdirSync(cwd, { recursive: true }).sort((a, b) => b.length - a.length)) {
      const target = path.join(cwd, name)
      if (fs.statSync(target).isDirectory() && !fs.readdirSync(target).length) fs.rmdirSync(target)
    }
    const expected = trial.variant === "A" ? agentFiles : trial.variant === "B" ? [...domain] : ["AGENTS.md"]
    for (const file of expected) {
      const destination = path.join(cwd, file)
      fs.mkdirSync(path.dirname(destination), { recursive: true })
      if (file === "AGENTS.md" && trial.variant !== "A") fs.writeFileSync(destination, minimum)
      else fs.writeFileSync(destination, corpus.get(file))
    }
    const present = fs.readdirSync(cwd, { recursive: true }).map(name => name.replaceAll("\\", "/"))
      .filter(name => textFile(name) && fs.statSync(path.join(cwd, name)).isFile()).sort()
    if (JSON.stringify(present) !== JSON.stringify([...expected].sort())) throw new Error("Unexpected project context " + trial.id)
    trial.contextFiles = expected.length
    git(cwd, "init", "-q", "-b", "trial")
    git(cwd, "config", "core.hooksPath", ".git/no-hooks")
    git(cwd, "add", "--all")
    for (let i = 0; i < expected.length; i += 40) git(cwd, "add", "-f", "--", ...expected.slice(i, i + 40))
    git(cwd, "-c", "user.name=Trial", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Baseline")
    if (git(cwd, "status", "--porcelain") || git(cwd, "remote")) throw new Error("dirty or connected checkout")
    trial.start = git(cwd, "rev-parse", "HEAD")
    fs.symlinkSync(path.join(source, "node_modules"), path.join(cwd, "node_modules"), "junction")
  }
  fs.writeFileSync(dir("allocation.json"), JSON.stringify(setup, null, 2))
  for (const { id, start, variant } of setup) {
    const cwd = dir(id)
    const manifest = git(cwd, "ls-tree", "-r", start).split("\n").filter(line => !textFile(line.split("\t")[1]))
    const hash = createHash("sha256").update(manifest.join("\n")).digest("hex")
    console.log("prepared", id, variant, hash)
  }
}

async function implement(retryOnly) {
  const setup = JSON.parse(fs.readFileSync(dir("allocation.json"), "utf8"))
  if (!fs.existsSync(dir("common-tree.txt"))) {
    const lint = fs.readFileSync(lintFixture)
    const manifests = new Set()
    for (const trial of setup) {
      const cwd = dir(trial.id)
      fs.writeFileSync(path.join(cwd, "eslint.config.mjs"), lint)
      git(cwd, "add", "eslint.config.mjs")
      git(cwd, "-c", "user.name=Trial", "-c", "user.email=fixture@example.invalid", "commit", "--amend", "--no-edit", "-q")
      trial.start = git(cwd, "rev-parse", "HEAD")
      const manifest = git(cwd, "ls-tree", "-r", trial.start).split("\n").filter(line => !textFile(line.split("\t")[1]))
      manifests.add(createHash("sha256").update(manifest.join("\n")).digest("hex"))
      if (git(cwd, "status", "--porcelain")) throw new Error("dirty checkout " + trial.id)
    }
    if (manifests.size !== 1) throw new Error("checkout changed outside text")
    fs.writeFileSync(dir("allocation.json"), JSON.stringify(setup, null, 2))
    fs.writeFileSync(dir("common-tree.txt"), [...manifests][0])
  }
  const pending = setup.filter(trial => !fs.existsSync(dir(trial.id + ".exit")) && (!retryOnly || retryOnly.has(trial.id)))
  await Promise.all(Array.from({ length: Number(process.env.SIGNAPSE_EVAL_WORKERS ?? 2) }, async () => {
    while (pending.length) {
      const { id, task } = pending.shift()
      console.log("started", id)
      const cwd = dir(id)
      const prompt = tasks[task] + "\n\nThis is a local change. Your working directory is " + cwd + ". Keep all reads and writes in this checkout, use the preinstalled dependencies, and leave the patch in the working tree. Do not use other checkouts, Git remotes, credentials, tracker, or network. Work within 4 minutes."
      const code = await run(id, cwd, prompt, "gpt-5.6-luna", ["-s", "workspace-write", "--enable", "skip_host_skill_discovery"], 300_000)
      fs.writeFileSync(dir(id + ".exit"), String(code))
      console.log("finished", id, code)
    }
  }))
}

function queueInfrastructureRetries() {
  const setup = JSON.parse(fs.readFileSync(dir("allocation.json"), "utf8"))
  const ready = new Set()
  for (const { id } of setup) {
    const mark = dir(id + ".exit")
    if (!fs.existsSync(mark) || fs.readFileSync(mark, "utf8") === "0") continue
    const log = fs.readFileSync(dir(id + ".jsonl"), "utf8")
    if (!log.includes("429 Too Many Requests") || log.includes('"type":"file_change"') || log.includes('"type":"command_execution"')) continue
    if (git(dir(id), "status", "--porcelain")) throw new Error("retry checkout is dirty")
    for (const type of ["exit", "jsonl", "stderr"]) fs.renameSync(dir(id + "." + type), dir(id + ".infra-" + Date.now() + "." + type))
    ready.add(id)
  }
  return ready
}

export { common, dir, git, run, source, tasks, textFile }
if (process.argv[2] === "prepare") prepare()
if (process.argv[2] === "implement") await implement()
if (process.argv[2] === "retry") await implement(queueInfrastructureRetries())
