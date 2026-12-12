import fs from "node:fs"
import path from "node:path"
import { dir, git, textFile } from "./run.mjs"

const allocation = JSON.parse(fs.readFileSync(dir("allocation.json"), "utf8"))
const today = path.join(process.env.SIGNAPSE_EVAL_CODEX_HOME, "sessions", process.env.SIGNAPSE_EVAL_SESSION_YEAR ?? String(new Date().getFullYear()))
const sessionFiles = fs.readdirSync(today, { recursive: true }).filter(name => name.endsWith(".jsonl"))
const repoText = git(dir(allocation.find(trial => trial.variant === "A").id), "ls-tree", "-r", "--name-only", "HEAD").split("\n").filter(textFile)
const jsonl = file => fs.readFileSync(file, "utf8").split(/\r?\n/).flatMap(line => {
  if (!line) return []
  try { return [JSON.parse(line)] } catch { return [] }
})
const normalized = text => text.replaceAll("\\\\", "/").replaceAll("\\", "/").toLowerCase()
const skillPaths = repoText.filter(name => name.endsWith("/SKILL.md"))

const reports = allocation.map(trial => {
  const file = dir(trial.id + ".jsonl")
  if (!fs.existsSync(file)) return { ...trial, status: "pending" }
  const events = jsonl(file)
  const finished = events.findLast(event => event.type === "turn.completed")
  const session = events.find(event => event.type === "thread.started")?.thread_id
  const sessionPath = sessionFiles.find(file => file.endsWith(session + ".jsonl"))
  const transcript = sessionPath ? jsonl(path.join(today, sessionPath)) : []
  const input = []
  for (const event of transcript) {
    if (event.type === "event_msg" && event.payload?.type === "agent_message") break
    if (event.type === "response_item") {
      if (event.payload.type !== "message" || !["user", "developer"].includes(event.payload.role)) break
      input.push((event.payload.content ?? []).map(item => item.text ?? "").join("\n"))
    }
  }
  const context = input.join("\n")
  const root = git(dir(trial.id), "show", trial.start + ":AGENTS.md")
  const hasRoot = context.replaceAll("\r\n", "\n").includes(root.replaceAll("\r\n", "\n"))
  const metadata = skillPaths.filter(name => normalized(context).includes(name.slice(".agents/skills/".length).toLowerCase()))
  const prefixSkillLines = context.split("\n").filter(line => line.startsWith("- ") && /SKILL\.md\)/i.test(line))
  const globalSkills = Math.max(0, prefixSkillLines.length - metadata.length)
  const records = events.filter(event => event.type === "item.completed" && event.item?.type === "command_execution").map(event => event.item)
  const actual = new Map()
  const listed = new Set()
  const suspicious = []
  const otherCheckouts = allocation.filter(candidate => candidate.id !== trial.id).map(candidate => candidate.id)
  for (const record of records) {
    const command = normalized(record.command)
    const output = record.aggregated_output ?? ""
    const data = normalized(output)
    if (/\bgit\s+(?:fetch|pull|push|clone|show|log)\b|\b(?:curl|invoke-webrequest|gh\s+api|ssh|wget)\b|d:\/project\/signapse-ui/.test(command) || /(?:^|[\s"\x27])\.\.\/|\bcontrol-(?:fixed|old)|allocation\.json|judge-map\.json|baseline\.tar/.test(command) || otherCheckouts.some(id => command.includes(id))) suspicious.push({ id: record.id, shellLine: command.slice(-250) })
    for (const pathName of repoText) {
      const lower = pathName.toLowerCase()
      const basename = lower.split("/").at(-1)
      const explicit = command.includes(lower) || (basename !== "skill.md" && basename !== "agents.override.md" && command.includes(basename))
      const target = path.join(dir(trial.id), pathName)
      if (data.includes(lower) || explicit) listed.add(pathName)
      if (record.exit_code !== 0 || !fs.existsSync(target)) continue
      const searchedContent = data.split("\n").some(line => line.includes(lower + ":") && !line.trim().endsWith(lower + ":"))
      if (searchedContent) actual.set(pathName, "search excerpt")
      if (!explicit || !/\b(get-content|gc|cat|type|sed|head|rg|readfilesync|readalltext)\b/.test(command)) continue
      const fingerprint = fs.readFileSync(target, "utf8").split(/\r?\n/).map(line => line.trim()).filter(line => line.length > 35)
      const match = fingerprint.filter(line => data.includes(normalized(line))).length
      if (match >= Math.min(2, fingerprint.length) && match > 0) actual.set(pathName, "matching content in successful read")
    }
  }
  if (!sessionPath || !hasRoot || globalSkills || /Personal server access/.test(context) || (trial.variant !== "A" && metadata.length)) throw new Error("Unexpected or unverifiable prompt context for " + trial.id)
  return {
    contextFiles: trial.contextFiles, id: trial.id, variant: trial.variant, task: trial.task, replicate: trial.replicate,
    status: finished ? "completed" : fs.existsSync(dir(trial.id + ".timeout")) ? "timed-out" : records.length && events.some(e => e.type === "turn.failed") ? "interrupted-submission" : "incomplete",
    usage: finished?.usage ?? transcript.findLast(e => e.payload?.type === "token_count" && e.payload.info)?.payload.info.total_token_usage,
    hasRoot, globalInstructions: /Personal server access/.test(context), globalSkills,
    metadata, opened: [...actual].sort(([a], [b]) => a.localeCompare(b)), listedOnly: [...listed].filter(name => !actual.has(name)).sort(),
    suspicious, sessionFound: !!sessionPath, commandCount: records.length,
    localToolFailures: records.filter(record => record.exit_code !== 0 && /vite-temp|not recognized as an internal|blocked by policy/.test(record.aggregated_output ?? "")).length,
    infrastructureRetries: fs.readdirSync(dir("")).filter(name => name.startsWith(trial.id + ".infra-") && name.endsWith(".exit")).length,
  }
})
const received = new Set(reports.flatMap(report => report.metadata ?? []))
const read = new Set(reports.flatMap(report => report.opened?.map(([name]) => name) ?? []))
const discovered = new Set(reports.flatMap(report => report.listedOnly ?? []))
const fileAccess = repoText.map(file => ({
  file, prompt: file === "AGENTS.md" || received.has(file),
  opened: read.has(file), listed: discovered.has(file), sessions: reports.filter(r => r.opened?.some(([name]) => name === file)).length,
}))
const result = { reports, fileAccess }
fs.writeFileSync(dir("access.json"), JSON.stringify(result, null, 2))
for (const report of reports) console.log(report.variant, report.task, report.replicate, report.status, "root", report.hasRoot, "metadata", report.metadata?.length, "host skills", report.globalSkills, "read", report.opened?.map(([name]) => name).join(","), "suspect", report.suspicious?.length)
