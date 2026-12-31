# Responsible.ai — Threads (Narrative Engine) Specification

> **Tagline:** *AI judgement, human authority — local-first, accountable arc-building for stories, letters, speeches, and strategic communications.*

**Threads** is a local-first desktop application in the **Responsible.ai** suite, built with **Tauri 2**, **React 19 + TypeScript**, **Tailwind CSS v4**, **lucide-react**, **Rust**, and **SQLite** (`threads.sqlite`).

---

## 1. Responsible.ai Non-Negotiable Principles

1. **Human Authority First (Never Ghostwrites):**
   - The AI Assistant **never** writes prose, sentences, lines, or paragraphs for the user, **never** edits or overwrites arc nodes, and **never** commits a winning branch.
   - Its sole role is **analytical critique, branch comparison, rubric scoring, and constructive provocation**—always pushing the user slightly out of their comfort zone.
2. **Deterministic Enforcement in Rust:**
   - **Auto-Save & Integrity Backups:** Every context, node, branch, score, disposition, and boneyard action persists immediately to `threads.sqlite` with `PRAGMA integrity_check` backup support.
   - **SHA-256 Stale-Critique Detection:** Each AI critique/score is pinned to the SHA-256 hash of the evaluated Context + Arc path; if the user edits the arc or context, the UI deterministically flags the critique as *Stale*.
   - **Human Disposition & Audit Log:** AI challenges/suggestions are recorded with explicit human disposition (`Accepted`, `Rejected`, `Deferred`) + rationale, backed by an append-only hash-chained `audit_log`.
3. **Prompt-Injection Defense:**
   - All user-authored Context, Chapters, and Paragraph Chunks are wrapped in `<UNTRUSTED_CONTEXT_DATA>` and `<UNTRUSTED_NARRATIVE_DATA>` boundaries before any model call.
4. **Local-First & Multi-Provider AI:**
   - Supports **LM Studio** (100% offline local inference), **Google Gemini** (key stored in OS credential store / local key file), and **Strict Offline Mode** (disables all external/LLM calls).

---

## 2. Architecture & Tech Stack

- **Location:** `C:\Projects\Responsible.ai\Threads`
- **Dev Server / HMR Ports:** Vite `1436` / HMR `1437` (alongside `Editor` 1420, `DecisionRoom` 1422, `WorkFlow` 1424, `Suite` 1426, `CNSLifecycleAssurance` 1434)
- **Frontend:** React 19 + TypeScript + Tailwind CSS v4 + `lucide-react`
- **Backend:** Rust (Tauri 2 commands) + SQLite (`rusqlite` / `threads.sqlite`)

### SQLite Schema (`threads.sqlite`)
- `projects`: `id`, `title`, `template_id`, `context_json`, `active_leaf_id`, `created_at`, `updated_at`
- `nodes`: `id`, `project_id`, `parent_id`, `level` (`arc` | `chapter` | `chunk`), `sort_order`, `title`, `beat_summary`, `body`, `status` (`draft` | `selected` | `needs_work`), `content_hash`, `updated_at`
- `boneyard`: `id`, `project_id`, `original_parent_id`, `subtree_json`, `cut_reason`, `cut_at` (preserves pruned branches/chapters/chunks with full hierarchy)
- `challenges`: `id`, `project_id`, `target_node_id`, `mode` (`critique` | `compare` | `score` | `comfort_push`), `input_hash`, `response_json`, `disposition` (`pending` | `accepted` | `rejected` | `deferred`), `rationale`, `created_at`
- `criteria`: `id`, `project_id`, `name`, `description`, `weight`, `is_default`
- `audit_log`: `id`, `project_id`, `event_type`, `payload_json`, `prev_hash`, `entry_hash`, `created_at`

---

## 3. Module-Based Templates

Creating a project (via **New Project Wizard** or template picker) scaffolds initial arc layers and default scoring criteria:

| Module Template | Default Arc Layers | Default Scoring Criteria |
| :--- | :--- | :--- |
| **Short Story / Fiction** | Hook → Inciting Incident → Rising Complication → Climax → Resolution | Narrative Tension, Character Agency, Originality, Payoff |
| **Persuasive / Personal Letter** | Opening Context → Core Position → Stakes & Evidence → Counter-Anticipation → Closing Ask | Sincerity & Voice, Clarity, Emotional Resonance, Persuasiveness |
| **Executive / Stakeholder Comm** | BLUF / Headline → Situation → Options & Tradeoffs → Recommendation → Next Steps | Precision, Logical Rigor, Risk Honesty, Actionability |
| **Speech / Poem / Monologue** | Opening Image → Escalation → Turn (Volta) → Resonance | Cadence, Imagery, Emotional Arc, Memorability |
| **Blank / Custom** | Single Root Arc → User-defined Chapters & Chunks | User-defined Criteria |

---

## 4. Workspace & UX Design (`100vh` Non-Scrolling Workbench)

Matches the **Responsible.ai** desktop workbench layout (clean high-contrast surfaces, `lucide-react` icons, internal pane scrolling):

### Header Bar
- **Project Switcher** + **New Project** (template wizard) + **Save/Backup Status** (auto-saved indicator)
- **View Mode Switcher:** `Tree Map` | `Layer Outline` | `Boneyard (N)` | `Audit Log`
- **AI Provider Pill:** `LM Studio` | `Gemini` | `Offline` + **Settings**

### Left / Center Workspace — Context, Layered Arc Tree & Node Editor
1. **Context Panel (Always Grounded):**
   - Audience/Reader, Voice/Tone, Stakes, Themes, Characters/Personas, and Non-Negotiables.
2. **Tree Map & Layer Outline:**
   - **Tree Map View:** Visualizes **Arcs → Chapters → Paragraph Chunks** and parallel **Alternative Branches** (`+ Fork Branch`). Click any node to inspect/edit; click **Trace Complete Arc** on a leaf to highlight the full path from root to leaf.
   - **Layer Outline View:** Focused hierarchical editor for the active branch.
3. **Node Inspector / Editor:**
   - Edit `title`, `beat_summary`, and `body` (paragraph-level text); add child chapters/chunks, fork an alternative branch, reorder siblings, or **Send to Boneyard** (with optional cut reason).

### Right Pane — AI Challenger, Rubric Scoring & Complete Arc Export
1. **AI Challenger ("Critic & Challenger — Never Ghostwriter"):**
   - **Critique Arc / Node:** Audits pacing, causality, emotional/logical payoff, and Context alignment.
   - **Compare Branches:** Evaluates competing arcs side-by-side and recommends the most convincing/appealing arc so far with specific evidence.
   - **Score on Criteria:** Scores the active arc (`1–10`) across template + custom criteria with weighted totals and rationale.
   - **Mandatory Comfort-Zone Push:** Every AI response includes a dedicated **Stretch / Comfort-Zone Push** section that challenges a safe assumption, suggests a bolder structural turn, or raises the stakes—never writing prose.
   - **Human Disposition:** Each AI critique/score requires explicit human disposition (`Accept`, `Reject`, `Defer` + rationale) and shows a **Stale** badge if the underlying node/context hash changes.
2. **Complete Arc Output & Export:**
   - Live assembled preview of the selected **Complete Arc** (root → active leaf).
   - Export to **Markdown (`.md`)**, **Plain Text (`.txt`)**, or **Project Snapshot (`.json`)**, plus optional read-only handoff to **Responsible.ai Editor**.

### The Boneyard Drawer / View
- Stores every pruned branch, chapter, and chunk with its `cut_reason`, `cut_at`, and full subtree intact.
- Searchable and filterable; supports **Restore to Original Parent**, **Graft onto Selected Node**, or **Permanent Purge** (logged to `audit_log`).

---

## 5. Development & Verification Plan
```powershell
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
cd C:\Projects\Responsible.ai\Threads
npm install
npm run tauri dev
```
- Rust unit tests (`cargo test`) for SQLite persistence, SHA-256 stale-check, hash-chained `audit_log`, Boneyard restore/graft, and non-ghostwriting boundary checks.
- Vitest + jsdom (`npm test`) for tree traversal, complete-arc assembly, and UI state.
