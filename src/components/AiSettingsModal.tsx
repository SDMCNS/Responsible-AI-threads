import { useState } from "react";
import { RefreshCw, X } from "lucide-react";
import type { AiSettings } from "../types";
import { api } from "../services/tauriApi";

interface AiSettingsModalProps {
  settings: AiSettings;
  onSave: (updated: AiSettings) => void;
  onClose: () => void;
}

export function AiSettingsModal({ settings, onSave, onClose }: AiSettingsModalProps) {
  const [provider, setProvider] = useState<AiSettings["provider"]>(settings.provider);
  const [lmUrl, setLmUrl] = useState(settings.lm_studio_url);
  const [lmModel, setLmModel] = useState(settings.lm_studio_model);
  const [geminiModel, setGeminiModel] = useState(settings.gemini_model);
  const [geminiKey, setGeminiKey] = useState("");
  const [lmModels, setLmModels] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState("");

  const handleRefreshModels = async () => {
    setStatusMsg("Checking LM Studio...");
    try {
      const list = await api.listLmStudioModels(lmUrl);
      setLmModels(list);
      if (list.length > 0 && !lmModel) {
        setLmModel(list[0]);
      }
      setStatusMsg(list.length > 0 ? `Found ${list.length} model(s).` : "Connected, no models loaded.");
    } catch (err) {
      setStatusMsg(String(err));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await api.saveAiSettings(
      provider,
      lmUrl,
      lmModel,
      geminiModel,
      geminiKey.trim() ? geminiKey.trim() : undefined
    );
    onSave(updated);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl flex flex-col gap-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-stone-900">AI Critic Provider Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1">Provider Mode</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as AiSettings["provider"])}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-600"
          >
            <option value="lm_studio">LM Studio (100% Local / Offline)</option>
            <option value="gemini">Google Gemini API (Key in OS Keyring)</option>
            <option value="offline">Strict Offline Mode (AI Disabled)</option>
          </select>
        </div>

        {provider === "lm_studio" && (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 flex flex-col gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">LM Studio URL</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={lmUrl}
                  onChange={(e) => setLmUrl(e.target.value)}
                  className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={handleRefreshModels}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-amber-500 flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Detect
                </button>
              </div>
              {statusMsg && <p className="mt-1 text-xs text-stone-500">{statusMsg}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Model ID</label>
              {lmModels.length > 0 ? (
                <select
                  value={lmModel}
                  onChange={(e) => setLmModel(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                >
                  {lmModels.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={lmModel}
                  onChange={(e) => setLmModel(e.target.value)}
                  placeholder="Leave blank for active LM Studio model"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                />
              )}
            </div>
          </div>
        )}

        {provider === "gemini" && (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 flex flex-col gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Gemini Model</label>
              <input
                type="text"
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Gemini API Key {settings.has_gemini_key ? "(Saved in OS Keyring)" : ""}
              </label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={settings.has_gemini_key ? "Leave blank to keep existing key" : "Paste Gemini API key..."}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-stone-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-stone-800"
          >
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
