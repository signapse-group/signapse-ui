import fs from "node:fs"
import path from "node:path"
import { dir, git, source } from "./run.mjs"

const readJSON = name => fs.existsSync(dir(name)) ? JSON.parse(fs.readFileSync(dir(name), "utf8")) : null
const events = name => fs.existsSync(dir(name))
  ? fs.readFileSync(dir(name), "utf8").split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line))
  : []
const plan = readJSON("allocation.json")
const map = readJSON("judge-map.json")
const access = readJSON("access.json")
const scores = []
for (const trial of [...plan].sort((a, b) => a.variant.localeCompare(b.variant) || a.task.localeCompare(b.task) || a.replicate - b.replicate)) {
  const blindId = map[trial.id]
  const evaluation = readJSON(blindId + ".evaluation.json")
  const judgeLog = events(blindId + ".judge.jsonl")
  const judgeMessage = judgeLog.findLast(event => event.item?.type === "agent_message")?.item.text
  const judge = judgeMessage ? JSON.parse(judgeMessage) : null
  const audit = access?.reports.find(r => r.id === trial.id)
  const judgeTools = judgeLog.filter(e => ["command_execution", "mcp_tool_call", "web_search", "agent_spawn"].includes(e.item?.type)).length
  if (judgeTools) throw new Error("Judge used tools for task " + blindId)
  if (evaluation && evaluation.build.modules.filter(({ name }) => name.endsWith(".js")).length === 2 && !evaluation.build.ok) {
    throw new Error("Correct the stale build manifest count for " + blindId)
  }
  scores.push({
    blindId, variant: trial.variant, task: trial.task, replicate: trial.replicate, evaluation, judge,
    total: evaluation && judge ? evaluation.automatic + judge.scope + judge.regression : null,
    usage: audit?.usage, status: audit?.status, reads: audit?.opened, autoSkills: audit?.metadata?.length,
    infrastructureRetries: audit?.infrastructureRetries,
  })
}
const median = scores => scores.length ? (scores[Math.floor((scores.length - 1) / 2)] + scores[Math.ceil((scores.length - 1) / 2)]) / 2 : null
const statistics = Object.fromEntries(["A", "B", "C"].map(variant => {
  const items = scores.filter(score => score.variant === variant && score.total !== null)
  const med = subset => median(subset.map(score => score.total).sort((a, b) => a - b))
  return [variant, {
    n: items.length, median: med(items),
    byTask: Object.fromEntries(["chat", "chart"].map(task => [task, med(items.filter(item => item.task === task))])),
    medianInput: median(items.map(item => item.usage?.input_tokens).filter(Number.isFinite).sort((a, b) => a - b)),
    medianOutput: median(items.map(item => item.usage?.output_tokens).filter(Number.isFinite).sort((a, b) => a - b)),
    missedPreview: items.filter(item => item.task === "chat" && !item.evaluation.first.ok).length,
    missedChart: items.filter(item => item.task === "chart" && !item.evaluation.first.ok).length,
  }]
}))
const controls = Object.fromEntries(Object.entries(map).filter(([id]) => id.startsWith("control-")).map(([id, blind]) => [id, readJSON(blind + ".evaluation.json")?.scores]))
const output = path.join(source, "artifacts", "agent-context-audit")
const publicReports = access?.reports.map(({ id, suspicious, ...report }) => ({
  blindId: map[id], ...report, flaggedOperations: suspicious?.map(op => op.shellLine.includes("test-path") ? "Checked dependency path existence only" : op.shellLine.includes("git") ? "Inspect local operation in raw transcript" : "Inspect outside path in raw transcript"),
}))
if (!access || scores.length !== 18 || scores.some(s => s.total === null || !["timed-out", "completed", "interrupted-submission"].includes(s.status))) {
  throw new Error("Collect audited runs, probes and blind judgments for all 18 submissions before publishing")
}
for (const task of ["chat", "chart"]) {
  if (!controls["control-fixed-" + task]?.every(Boolean) || controls["control-old-" + task]?.[0] !== false)
    throw new Error("Invalid controls for " + task)
}
const isolation = {
  commonTreeSha256: fs.readFileSync(dir("common-tree.txt"), "utf8").trim(),
  contextFiles: Object.fromEntries(plan.map(t => [t.variant, t.contextFiles])),
  implementationModel: "gpt-5.6-luna",
  judgeModel: "gpt-6-astra",
  rootBlobC: git(dir(plan.find(t => t.variant === "C").id), "rev-parse", "HEAD:AGENTS.md"),
}
fs.writeFileSync(path.join(output, "scorecard.json"), JSON.stringify({ isolation, statistics, controls, scores }, null, 2) + "\n")
fs.writeFileSync(path.join(output, "access.json"), JSON.stringify({ reports: publicReports, files: access.fileAccess }, null, 2) + "\n")
console.log(JSON.stringify({ statistics, controls, scored: scores.filter(s => s.total !== null).length, opened: access?.fileAccess.filter(f => f.opened).map(f => f.file) }, null, 2))
console.log(scores.map(s => [s.variant, s.task, s.replicate, s.evaluation?.automatic, s.judge?.scope, s.judge?.regression, s.total].join("\t")).join("\n"))
