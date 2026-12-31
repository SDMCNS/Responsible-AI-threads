use crate::models::{ModuleTemplate, TemplateCriterionSeed, TemplateLayerSeed};

pub fn builtin_templates() -> Vec<ModuleTemplate> {
    vec![
        ModuleTemplate {
            id: "story".to_string(),
            name: "Short Story / Fiction".to_string(),
            form_type: "story".to_string(),
            description: "Layered fiction arc with dramatic escalation, turning point, and earned resolution.".to_string(),
            default_layers: vec![
                TemplateLayerSeed {
                    level: "arc".to_string(),
                    title: "Primary Narrative Arc".to_string(),
                    beat_summary: "Core protagonist journey from disruption to transformation.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "1. Hook & Inciting Incident".to_string(),
                    beat_summary: "Establish voice, normal world, and the irreversible disruption.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "2. Rising Complication".to_string(),
                    beat_summary: "Escalate obstacles so easy exits close off.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "3. Climax & Cost".to_string(),
                    beat_summary: "Force a decisive choice with real consequences.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "4. Resolution".to_string(),
                    beat_summary: "Show the changed state without over-explaining.".to_string(),
                },
            ],
            default_criteria: vec![
                TemplateCriterionSeed {
                    name: "Narrative Tension".to_string(),
                    description: "Does each beat raise stakes or deepen uncertainty?".to_string(),
                    weight: 1.2,
                },
                TemplateCriterionSeed {
                    name: "Character Agency".to_string(),
                    description: "Do choices drive events rather than coincidence?".to_string(),
                    weight: 1.0,
                },
                TemplateCriterionSeed {
                    name: "Originality".to_string(),
                    description: "Does the arc avoid predictable tropes and safe resolutions?".to_string(),
                    weight: 1.0,
                },
                TemplateCriterionSeed {
                    name: "Emotional Payoff".to_string(),
                    description: "Does the ending feel earned by the preceding beats?".to_string(),
                    weight: 1.1,
                },
            ],
        },
        ModuleTemplate {
            id: "letter".to_string(),
            name: "Persuasive / Personal Letter".to_string(),
            form_type: "letter".to_string(),
            description: "High-stakes correspondence balancing candor, empathy, evidence, and a clear ask.".to_string(),
            default_layers: vec![
                TemplateLayerSeed {
                    level: "arc".to_string(),
                    title: "Primary Letter Arc".to_string(),
                    beat_summary: "Move the reader from skepticism or distance to shared understanding.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "1. Opening Context".to_string(),
                    beat_summary: "Acknowledge the relationship and why you are writing now.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "2. Core Position & Stakes".to_string(),
                    beat_summary: "State the truth or proposal plainly with concrete stakes.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "3. Counter-Anticipation".to_string(),
                    beat_summary: "Address the reader's strongest objection honestly.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "4. Closing Ask".to_string(),
                    beat_summary: "Leave a clear, respectful next step or boundary.".to_string(),
                },
            ],
            default_criteria: vec![
                TemplateCriterionSeed {
                    name: "Sincerity & Voice".to_string(),
                    description: "Does it sound authentically human rather than defensive or canned?".to_string(),
                    weight: 1.1,
                },
                TemplateCriterionSeed {
                    name: "Clarity".to_string(),
                    description: "Is the core message unmistakable on first read?".to_string(),
                    weight: 1.0,
                },
                TemplateCriterionSeed {
                    name: "Empathy & Tact".to_string(),
                    description: "Does it respect the recipient's perspective without diluting the point?".to_string(),
                    weight: 1.0,
                },
                TemplateCriterionSeed {
                    name: "Persuasiveness".to_string(),
                    description: "Are the stakes and ask compelling?".to_string(),
                    weight: 1.2,
                },
            ],
        },
        ModuleTemplate {
            id: "executive_comm".to_string(),
            name: "Executive / Stakeholder Comm".to_string(),
            form_type: "executive_comm".to_string(),
            description: "Decision-oriented communication: BLUF, situation, tradeoffs, recommendation, and next steps.".to_string(),
            default_layers: vec![
                TemplateLayerSeed {
                    level: "arc".to_string(),
                    title: "Primary Executive Brief".to_string(),
                    beat_summary: "Lead with the decision needed and substantiate with honest tradeoffs.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "1. BLUF / Headline".to_string(),
                    beat_summary: "State the recommendation and decision required in 2–3 sentences.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "2. Situation & Constraints".to_string(),
                    beat_summary: "Facts, timeline, and what changed since the last update.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "3. Options & Tradeoffs".to_string(),
                    beat_summary: "Compare realistic alternatives including cost, risk, and reversibility.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "4. Recommendation & Next Steps".to_string(),
                    beat_summary: "Owners, dates, and immediate decision gates.".to_string(),
                },
            ],
            default_criteria: vec![
                TemplateCriterionSeed {
                    name: "Precision".to_string(),
                    description: "Are claims specific, quantified where possible, and free of fluff?".to_string(),
                    weight: 1.2,
                },
                TemplateCriterionSeed {
                    name: "Risk Honesty".to_string(),
                    description: "Are downsides and uncertainties surfaced rather than hidden?".to_string(),
                    weight: 1.2,
                },
                TemplateCriterionSeed {
                    name: "Logical Rigor".to_string(),
                    description: "Does the recommendation follow cleanly from the tradeoffs?".to_string(),
                    weight: 1.0,
                },
                TemplateCriterionSeed {
                    name: "Actionability".to_string(),
                    description: "Can a busy executive act on this immediately?".to_string(),
                    weight: 1.0,
                },
            ],
        },
        ModuleTemplate {
            id: "speech_poem".to_string(),
            name: "Speech / Poem / Monologue".to_string(),
            form_type: "speech_poem".to_string(),
            description: "Rhythmic, spoken-word arc built around image, escalation, volta/turn, and resonance.".to_string(),
            default_layers: vec![
                TemplateLayerSeed {
                    level: "arc".to_string(),
                    title: "Primary Spoken Arc".to_string(),
                    beat_summary: "Build cadence and emotional momentum toward a memorable turn.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "1. Opening Image".to_string(),
                    beat_summary: "Anchor the listener in a concrete scene or question.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "2. Escalation".to_string(),
                    beat_summary: "Layer rhythm, contrast, and rising stakes.".to_string(),
                },
                TemplateLayerSeed {
                    level: "chapter".to_string(),
                    title: "3. Turn (Volta) & Resonance".to_string(),
                    beat_summary: "Shift perspective unexpectedly and land on a lingering final beat.".to_string(),
                },
            ],
            default_criteria: vec![
                TemplateCriterionSeed {
                    name: "Cadence & Rhythm".to_string(),
                    description: "Does it breathe naturally when read aloud?".to_string(),
                    weight: 1.1,
                },
                TemplateCriterionSeed {
                    name: "Imagery".to_string(),
                    description: "Are metaphors concrete and fresh rather than abstract?".to_string(),
                    weight: 1.0,
                },
                TemplateCriterionSeed {
                    name: "Emotional Turn".to_string(),
                    description: "Does the volta reframe what came before?".to_string(),
                    weight: 1.2,
                },
                TemplateCriterionSeed {
                    name: "Memorability".to_string(),
                    description: "Does the closing image echo after it ends?".to_string(),
                    weight: 1.0,
                },
            ],
        },
        ModuleTemplate {
            id: "custom".to_string(),
            name: "Blank / Custom Structure".to_string(),
            form_type: "custom".to_string(),
            description: "Minimal root arc so you can invent your own chapters, chunks, and scoring rubric.".to_string(),
            default_layers: vec![TemplateLayerSeed {
                level: "arc".to_string(),
                title: "Root Arc".to_string(),
                beat_summary: "Define your own narrative structure.".to_string(),
            }],
            default_criteria: vec![
                TemplateCriterionSeed {
                    name: "Coherence".to_string(),
                    description: "Do the parts build toward a unified whole?".to_string(),
                    weight: 1.0,
                },
                TemplateCriterionSeed {
                    name: "Impact".to_string(),
                    description: "Does it move or convince the intended audience?".to_string(),
                    weight: 1.0,
                },
            ],
        },
    ]
}
