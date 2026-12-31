# Responsible.ai — Threads

> **A local-first multiverse narrative engine for stories, letters, speeches, and strategic communications — where AI critiques, challenges, and scores, while the human always authors and decides.**

**Threads** is a desktop application in the **Responsible.ai** suite, built with **Tauri 2**, **React 19 + TypeScript**, **Tailwind CSS v4**, **Rust**, and **SQLite** (`threads.sqlite`). It lets writers map competing narrative arcs layer by layer (`Arc` → `Chapter` → `Paragraph Chunk`), branch into parallel candidate storylines, stress-test logic and prose without AI ghostwriting, archive cut ideas in a **Boneyard**, and promote one winning branch as the **Best Candidate**.

![Threads Full Workbench](screenshots/full%20ui%20view.png)

---

## Key Capabilities

### 1. Multiverse Tree Map, Layer Outline & Freeform Structure
- **Multiverse Branching:** Spawn competing candidate continuations (`+ Candidate`) or sibling alternatives (`Fork`) from any preceding arc, chapter, or paragraph chunk. When a node has multiple candidate children, they render side-by-side in parallel lanes.
- **Freeform Beyond Templates:** Module templates (**Short Story / Fiction**, **Persuasive / Personal Letter**, **Executive / Stakeholder Comm**, **Speech / Poem / Monologue**, **Blank / Custom**) only seed a starting scaffold—add new chapters (`+ Chapter`), top-level arcs (`+ Arc`), reclassify node levels, or reorder siblings (`↑` / `↓`) at any time.
- **Multiverse Paths & Best Candidate Promotion:** Click any branch pill in the **Multiverse** bar to trace its complete Root → Leaf path, or click **Promote Best** to mark the winning storyline (`selected`) and record `BEST_BRANCH_PROMOTED` in the audit log.
- **Hideable Side Panels:** Collapse the left (Context & Tree) or right (AI Critic & Craft) panels from the header bar so the center editor expands up to full width.

| Multiverse Tree Map | Layer Outline View |
|---|---|
| ![Multiverse Tree Map](screenshots/tree%20map.png) | ![Layer Outline View](screenshots/Layer%20outline%20view.png) |

---

### 2. Non-Ghostwriting AI Critic, Logic Audit & Comfort-Zone Push
- **Strict Non-Writing Guarantee:** The AI Critic **never** writes prose, dialogue, or replacement paragraphs for you and never modifies your draft.
- **Four Structured Challenge Modes:**
  - **Critique Arc:** Audits pacing, causality, and alignment with your **Narrative Context** (Audience, Tone/Voice, Stakes, Non-Negotiables).
  - **Compare Branches:** Evaluates all Root → Leaf candidate paths side-by-side and recommends the strongest branch (`Promote Best` requires explicit human click).
  - **Score Criteria:** Scores the active arc (`1–10`) against your template + custom rubric criteria.
  - **Logic & Plot Holes:** Hunts for logical leaps, timeline/fact contradictions, character inconsistencies, and unresolved plot holes.
- **Mandatory Comfort-Zone Push:** Every AI response includes a dedicated provocation challenging a safe assumption or raising the stakes.
- **Deterministic Guardrails:**
  - **SHA-256 Stale Detection:** Editing a node or context automatically flags prior critiques as **Stale**.
  - **Human Disposition:** Every challenge requires explicit human disposition (`Accepted`, `Rejected`, `Deferred` + rationale).
  - **Human-Readable Node References:** Raw node UUIDs are resolved to node titles so critiques always read cleanly.

| Arc Critique & Comfort-Zone Push | Plot Holes & Branch Scoring | Follow-Up Diagnostic Questions |
|---|---|---|
| ![Arc Critique](screenshots/arc%20critique.png) | ![Plot Holes and Branch Scoring](screenshots/plot%20holes%20and%20branch%20scoring.png) | ![Follow-up Questions](screenshots/plot%20follow%20up%20qestions.png) |

---

### 3. Rubric Criteria & Non-Overwriting Writing Craft Tools
- **Custom Scoring Rubric:** Start with module-appropriate criteria and add your own weighted criteria (e.g., *Moral Ambiguity*, *Subtext*).
- **Instant Local Sentence Complexity (Offline):** Live metrics for word count, average words per sentence, longest sentence, complexity rating (`Crisp` / `Balanced` / `Dense`), filler-word flags, and repeated-word radar.
- **AI Craft Suggestions (Never Auto-Overwrites):** Highlight any word or sentence in the editor and run **Thesaurus / Words**, **Alt. Sentences** (grounded in the chapter so far), **Grammar Check**, or **Complexity Audit**—each suggestion includes a **Copy** button so you stay in full control.

| Scoring Rubric | Sentence Complexity & Craft Audit |
|---|---|
| ![AI Rubric](screenshots/AI%20Rubic.png) | ![Complexity Audit](screenshots/Complexity%20audit.png) |

---

### 4. The Boneyard, Complete Arc Output & Audit Log
- **The Boneyard:** Pruned branches, chapters, and chunks are preserved with their `cut_reason`, timestamp, and full subtree. Search, **Restore** to the original parent, **Graft** onto any selected node, or permanently purge.
- **Complete Arc Output & Export:** Preview the assembled Root → Leaf storyline and export to **Markdown (`.md`)**, **Plain Text (`.txt`)**, or **Project Snapshot (`.json`)**.
- **Auto-Save, Backups & Hash-Chained Audit Log:** Every edit persists immediately to `threads.sqlite` with `PRAGMA integrity_check` backups and a tamper-evident `audit_log`.

| The Boneyard | Complete Arc Output |
|---|---|
| ![Boneyard](screenshots/boneyard.png) | ![Full Arc View](screenshots/full%20arc%20view.png) |

---

### 5. Local-First AI Providers (LM Studio, Gemini & Strict Offline)
Choose between **LM Studio** (100% offline local models, with 300s timeout and `reasoning_content` fallback for reasoning models), **Google Gemini** (API key stored in the OS credential keyring), or **Strict Offline Mode**.

![AI Provider Selection](screenshots/AI%20provider%20selection.png)

---

## Included Sample Multiverse: *The Salt Ledger*

Click **Load Sample** in the header to load **The Salt Ledger (Sample Multiverse)**—a 1924 maritime-noir story featuring:
- Full **Narrative Context** (audience, tone, stakes, themes, and non-negotiables)
- **9 nodes** branching into **3 competing candidate endings** (`2A → 3A` promoted as Best Candidate, `2A → 3B`, and `2B` with an intentional timeline contradiction and filler words)
- **2 Boneyard entries** with cut reasons
- **5 scoring criteria** and a pre-seeded **Branch Comparison** challenge

---

## Development & Testing

### Prerequisites
- **Node.js** (v20+) & **npm**
- **Rust** (`rustup` / `cargo` stable)
- **Windows:** Visual Studio Build Tools (MSVC) & Microsoft Edge WebView2

### Run in Development
```powershell
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
cd C:\Projects\Responsible.ai\Threads
npm install
npm run tauri dev
```
*(Vite dev server runs on port `1436` / HMR `1437`; local data is stored in `threads.sqlite`.)*

### Run Tests
```powershell
# Frontend unit tests (Vitest) & TypeScript/Vite build
npm test
npm run build

# Rust SQLite, Boneyard, SHA-256 & Audit Log tests
cd src-tauri
cargo test
```
