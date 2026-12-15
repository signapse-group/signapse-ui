import ExUnit.Assertions

alias SymphonyElixir.{Config, Instructions, Workflow}
alias SymphonyElixir.Config.Schema
alias SymphonyElixir.Jira.Client
alias SymphonyElixir.Tracker.Issue

# Run from Symphony Elixir with mix run --no-start, a profile path, and a checkout prompt path.
assert Process.whereis(SymphonyElixir.Supervisor) == nil
[profile_path, workflow_path] = System.argv()
root = Path.dirname(Path.expand(workflow_path))
workflow = Path.basename(workflow_path)

System.put_env(%{
  "JIRA_BASE_URL" => "https://jira.invalid",
  "JIRA_EMAIL" => "fixture@example.invalid",
  "JIRA_API_TOKEN" => "offline-fixture",
  "CONTROL_DB" => Path.join(System.tmp_dir!(), "fe-workflow-offline.sqlite3"),
  "SYMPHONY_WORKSPACE_ROOT" => Path.join(System.tmp_dir!(), "ui-workflow-offline")
})

{:ok, %{config: config}} = Workflow.load(profile_path)
{:ok, settings} = Schema.parse(config)
assert :ok == Config.validate_settings(settings)
assert settings.tracker.kind == "jira"
assert settings.tracker.provider["project_key"] == "SIGN"
assert settings.tracker.provider["issue_types"] == ["Subtask"]

assert Enum.sort(settings.tracker.provider["routing_labels"]) ==
         Enum.sort(
           ~w(route-backend route-frontend route-quality-assurance route-mdg route-landing)
         )

assert settings.tracker.required_labels == ["route-frontend"]
assert settings.tracker.dispatch_states == ["Ready", "Progress", "In Review"]
assert settings.tracker.active_states == ["Ready", "Progress", "In Review"]
assert settings.tracker.review_state == "In Review"
assert settings.tracker.session_boundary_states == ["Ready"]
assert settings.tracker.terminal_states == ["Done"]

assert String.contains?(
         settings.hooks.after_create,
         "https://github.com/signapse-group/signapse-ui.git"
       )

raw = %{
  "id" => "90001",
  "key" => "SIGN-90001",
  "fields" => %{
    "summary" => "FE: Offline workflow fixture",
    "project" => %{"key" => "SIGN"},
    "issuetype" => %{"id" => "10002", "name" => "Subtask", "subtask" => true},
    "parent" => %{"id" => "90000", "key" => "SIGN-90000"},
    "labels" => ["route-frontend", "fixture"],
    "status" => %{"name" => "Ready", "statusCategory" => %{"key" => "new"}},
    "issuelinks" => []
  }
}

issue = Client.normalize_issue_for_test(raw, settings.tracker)
assert Issue.routable?(issue, settings.tracker.required_labels)
assert issue.admission_ready

excluded = [
  put_in(raw, ["fields", "issuetype"], %{"id" => "10003", "name" => "Task", "subtask" => false}),
  update_in(raw, ["fields"], &Map.delete(&1, "parent")),
  put_in(raw, ["fields", "labels"], []),
  put_in(raw, ["fields", "labels"], ["route-backend"]),
  put_in(raw, ["fields", "labels"], ["route-frontend", "route-backend"])
]

for candidate <- excluded do
  normalized = Client.normalize_issue_for_test(candidate, settings.tracker)
  refute Issue.routable?(normalized, settings.tracker.required_labels)
end

assert Client.normalize_issue_for_test(
         put_in(raw, ["fields", "project", "key"], "OTHER"),
         settings.tracker
       ) == nil

for state <- ["Ready", "Progress", "In Review"],
    {status, category, expected} <-
      [{"Closed", "done", true}, {"Resolved", "indeterminate", false}, {"Unknown", nil, false}] do
  blocker = %{
    "id" => "90002",
    "key" => "SIGN-90002",
    "fields" => %{"status" => %{"name" => status, "statusCategory" => %{"key" => category}}}
  }

  linked =
    raw
    |> put_in(["fields", "status", "name"], state)
    |> put_in(["fields", "issuelinks"], [
      %{"type" => %{"name" => "Blocks"}, "inwardIssue" => blocker}
    ])

  assert Client.normalize_issue_for_test(linked, settings.tracker).admission_ready == expected
end

refute Client.normalize_issue_for_test(
         put_in(raw, ["fields", "issuelinks"], nil),
         settings.tracker
       ).admission_ready

phases = %{
  "Survey" => {"survey-frontend", "Ready → Progress/Blocked"},
  "Implement" => {"implement", "Progress → In Review/Blocked"},
  "Review" => {"code-review", "In Review → Progress/Blocked/Done"}
}

skill_path = fn name -> ".agents/skills/#{name}/SKILL.md" end

for {name, _grant} <- Map.values(phases) do
  source = File.read!(Path.join(root, skill_path.(name)))
  assert ["---", "name: " <> ^name, "description: " <> description, "---" | _] =
           String.split(source, ~r/\r?\n/)

  assert String.trim(description) != ""

  policy_path = Path.join([root, ".agents", "skills", name, "agents", "openai.yaml"])
  assert {:ok, %{"policy" => %{"allow_implicit_invocation" => false}}} =
           YamlElixir.read_from_file(policy_path)
end

assert_phase = fn rendered, phase ->
  for name <- Map.keys(phases) ++ ["Stop"] do
    assert String.contains?(rendered, "## Phase: #{name}") == (phase == name)
  end

  for {name, {skill, grant}} <- phases do
    assert String.contains?(rendered, "Invoke [#{skill}](#{skill_path.(skill)}).") == (phase == name)
    assert String.contains?(rendered, grant) == (phase == name)
  end

  assert length(Regex.scan(~r/^Grant:/m, rendered)) == if(phase == "Stop", do: 0, else: 1)
  refute String.contains?(rendered, "docs/runbooks/")
  if phase == "Stop", do: assert(String.contains?(rendered, "Stop autonomous work"))
end

fixtures =
  for state <- ["Ready", "Progress", "In Review", "Open", "Blocked", "Done"],
      attempt <- [nil, 2],
      description <- [nil, "", "Offline accepted contract"],
      native_ref <- [nil, %{issue_type: nil, parent: nil}, issue.native_ref] do
    candidate = %{issue | state: state, description: description, native_ref: native_ref}

    assert {:ok, %{prompt: rendered}} =
             Instructions.checkout_prompt(root, workflow, candidate, settings, attempt)

    assert String.contains?(rendered, issue.identifier)
    assert String.contains?(rendered, issue.id)
    if native_ref && native_ref.parent, do: assert(String.contains?(rendered, "SIGN-90000"))
    if description && description != "", do: assert(String.contains?(rendered, description))
    if attempt, do: assert(String.contains?(rendered, "Follow-up attempt #2"))

    phase = %{"Ready" => "Survey", "Progress" => "Implement", "In Review" => "Review"}[state] || "Stop"
    assert_phase.(rendered, phase)
    refute Regex.match?(~r/\$(implement|code-review|agent-execution-policy)\b/, rendered)
    refute String.contains?(rendered, "execution-policy.md")
    refute String.contains?(rendered, "docs/delivery.md")
    phase
  end

assert String.contains?(settings.hooks.after_create, "clone --depth 1 --branch dev ")
assert String.contains?(settings.hooks.before_run, "refs/heads/dev:refs/remotes/origin/dev")
assert {:ok, %{template: template}} = Instructions.checkout_template(root, workflow)
assert template =~ "from this checkout"
refute template =~ "git show origin/dev"
phase_paths = for {name, _grant} <- Map.values(phases), do: skill_path.(name)

for path <- ["AGENTS.md", "docs/api-consumer.md", "docs/design/DESIGN.md"] ++ phase_paths do
  source = File.read!(Path.join(root, path))
  refute String.contains?(source, "signapse-planing/blob/main/workflow/project-execution-workflow.md#ui-design-gate")
  refute String.contains?(source, "signapse-planing/blob/main/ui-design/references/DESIGN.md#responsive-contract")
end
design = File.read!(Path.join(root, "docs/design/DESIGN.md"))
for rule <- ["## UI Design Gate", "## Responsive Contract", "390×844", "1024×768", "1520×1024", "767/768px", "1439/1440px", "200%"] do
  assert String.contains?(design, rule)
end

assert length(fixtures) == 108

for {state, phase} <- [
      {" ready ", "Survey"},
      {" PROGRESS ", "Implement"},
      {" in REVIEW ", "Review"},
      {"Waiting", "Stop"},
      {"", "Stop"}
    ] do
  assert {:ok, %{prompt: rendered}} =
           Instructions.checkout_prompt(
             root,
             workflow,
             %{issue | state: state, labels: [" ROUTE-FRONTEND ", "business-label"]},
             settings
           )

  assert_phase.(rendered, phase)
end

conflicting_routes =
  for route <- settings.tracker.provider["routing_labels"] -- ["route-frontend"] do
    ["route-frontend", " #{String.upcase(route)} "]
  end

invalid_routes = [[], ["route-quality-assurance"], ["route-frontend", "route-frontend"]]

for state <- ["Ready", "Progress", "In Review"], labels <- invalid_routes ++ conflicting_routes do
  assert {:ok, %{prompt: rendered}} =
           Instructions.checkout_prompt(
             root,
             workflow,
             %{issue | state: state, labels: labels},
             settings
           )

  assert_phase.(rendered, "Stop")
  assert String.contains?(rendered, "missing a valid exclusive FE route")
end

assert Process.whereis(SymphonyElixir.Supervisor) == nil
IO.puts("Consumer workflow: config/routing/dependency admission and 134 skill/grant selection fixtures passed offline.")
