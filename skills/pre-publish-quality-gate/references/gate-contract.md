# Quality Gate Contract (`gate.json` & `.quality-gate.json`)

## 1. Skill Manifest (`skills/<skill-name>/gate.json`)

Place a `gate.json` at the root of any quality skill directory.
`pre-publish-quality-gate` scans both sibling skill folders and
`~/.gemini/config/skills/*` automatically.

```json
{
  "id": "performance-audit-fix",
  "name": "Core Web Vitals & Performance Gate",
  "required": true,
  "match": ["src/**", "public/**", "package.json"],
  "command": "node {skillDir}/scripts/perf-audit.mjs --base {base} --routes {routes}",
  "requiresRunnerDeps": [],
  "timeoutSec": 120
}
```

### Fields

| Field | Type | Description |
|---|---|---|
| `id` | `string` | Unique identifier matching the skill directory name. |
| `name` | `string` | Human-readable label shown in the gate summary table. |
| `required` | `boolean` | When `true`, non-zero exit blocks publishing. |
| `match` | `string[]` | Glob patterns matched against changed repo-relative paths. |
| `command` | `string` | Shell command to execute; exit `0` passes, non-zero fails. |
| `requiresRunnerDeps` | `string[]` | Optional npm packages installed in isolated `/tmp/a11y-runner` (passed via `NODE_PATH`) when `--install-runner` is used. |
| `timeoutSec` | `number` | Optional per-gate timeout in seconds (default `120`). |

### Command Placeholders

| Token | Value |
|---|---|
| `{skillDir}` | Absolute path to the skill directory containing `gate.json`. |
| `{cwd}` | Target repository directory. |
| `{base}` | Local preview URL (e.g. `http://127.0.0.1:4321`). |
| `{site}` | Canonical site origin (e.g. `https://amrsekilly.com`). |
| `{routes}` | Comma-separated routes (auto-discovered from sitemap when omitted). |
| `{themes}` | Comma-separated theme names (default `dark,light`). |

## 2. Optional Repo Override (`.quality-gate.json`)

Drop a `.quality-gate.json` at the root of any web repo to customize defaults
without editing any skill:

```json
{
  "site": "https://amrsekilly.com",
  "themes": ["dark", "light"],
  "routes": ["/", "/writing/", "/off-screen/"],
  "disable": [],
  "extraChecks": [
    {
      "id": "link-checker",
      "name": "External Link Check",
      "required": false,
      "match": ["**/*.md"],
      "command": "node scripts/check-links.mjs"
    }
  ]
}
```
