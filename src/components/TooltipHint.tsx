import { HelpCircle } from "lucide-react";

export function TooltipHint({ tip }: { tip: string }) {
  return (
    <span className="group relative inline-flex items-center cursor-help text-stone-400 hover:text-stone-700">
      <HelpCircle className="w-3.5 h-3.5" />
      <span className="pointer-events-none absolute left-1/2 bottom-full mb-1.5 -translate-x-1/2 w-56 rounded-lg bg-stone-900 px-2.5 py-1.5 text-[11px] font-normal leading-snug text-stone-100 opacity-0 shadow-lg transition-opacity group-hover:opacity-100 z-50">
        {tip}
      </span>
    </span>
  );
}
