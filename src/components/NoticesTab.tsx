"use client";

import { BookOpen, FileText } from "lucide-react";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { GuidesMethodoView } from "./GuidesMethodoView";
import { NoticesHistoryView } from "./NoticesHistoryView";

type NoticesSubTab = "notices" | "guide-had";

export function NoticesTab() {
  const [sub, setSub] = useLocalStorage<NoticesSubTab>("dim:notices:subtab", "notices");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              ["notices", "Notices techniques", FileText],
              ["guide-had", "Guide HAD 2027", BookOpen],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSub(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                sub === key
                  ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {sub === "notices" && <NoticesHistoryView />}
      {sub === "guide-had" && <GuidesMethodoView champ="HAD" />}
    </div>
  );
}
