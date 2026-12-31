import { useState } from "react";
import { X } from "lucide-react";
import type { ModuleTemplate } from "../types";

interface NewProjectModalProps {
  templates: ModuleTemplate[];
  onCreate: (title: string, templateId: string) => void;
  onClose: () => void;
}

export function NewProjectModal({ templates, onCreate, onClose }: NewProjectModalProps) {
  const [title, setTitle] = useState("");
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "story");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate(title.trim() || "Untitled Narrative", templateId);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl flex flex-col gap-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-stone-900">New Narrative Project</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1">Project Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Harbor Fire Short Story, Board Resignation Letter..."
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1.5">Module Template</label>
          <div className="grid grid-cols-1 gap-2 max-h-64 overflow-y-auto pr-1">
            {templates.map((tpl) => (
              <label
                key={tpl.id}
                className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer ${
                  templateId === tpl.id
                    ? "border-amber-600 bg-amber-50/70"
                    : "border-stone-200 hover:border-stone-300"
                }`}
              >
                <input
                  type="radio"
                  name="template"
                  checked={templateId === tpl.id}
                  onChange={() => setTemplateId(tpl.id)}
                  className="mt-1 accent-amber-600"
                />
                <div>
                  <div className="text-sm font-semibold text-stone-900">{tpl.name}</div>
                  <div className="text-xs text-stone-600">{tpl.description}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-stone-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-stone-800"
          >
            Create Project
          </button>
        </div>
      </form>
    </div>
  );
}
