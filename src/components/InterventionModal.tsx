"use client";

import { Brain, Lightbulb, Play, RotateCcw, Sparkles } from "lucide-react";
import { MermaidDiagram } from "./MermaidDiagram";
import { formatTimestamp } from "@/data/sampleLecture";
import type { InterventionPayload } from "@/app/api/intervene/route";

interface InterventionModalProps {
  isOpen: boolean;
  isLoading: boolean;
  timestamp: number;
  conceptTag: string;
  triggerLoad: number;
  data: InterventionPayload | null;
  onResume: () => void;
  onRewind15: () => void;
}

export function InterventionModal({
  isOpen,
  isLoading,
  timestamp,
  conceptTag,
  triggerLoad,
  data,
  onResume,
  onRewind15,
}: InterventionModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intervention-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#1F2937] bg-[#131A26] p-6 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2937] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]">
              <Brain className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#EF4444]">
                  Cognitive Overload Detected ({triggerLoad}/100)
                </span>
                <span className="rounded bg-[#0B0F17] px-2 py-0.5 text-[11px] font-medium text-slate-400">
                  {formatTimestamp(timestamp)}
                </span>
              </div>
              <h2
                id="intervention-title"
                className="font-heading text-lg font-semibold text-white"
              >
                {isLoading
                  ? "Generating 15-Second Visual Analogy..."
                  : data?.title ?? "15-Second Visual Analogy"}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-3 py-1 text-xs font-medium text-[#3B82F6]">
              {conceptTag}
            </span>
          </div>
        </div>

        {/* Body */}
        {isLoading ? (
          <div className="mt-5 space-y-4 animate-pulse">
            <div className="h-20 rounded-xl bg-[#0B0F17]" />
            <div className="h-40 rounded-xl bg-[#0B0F17]" />
            <div className="h-12 rounded-xl bg-[#0B0F17]" />
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* Analogy Card */}
            <div className="rounded-xl border border-[#1F2937] bg-[#0B0F17] p-4">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#3B82F6]">
                  <Sparkles className="h-3.5 w-3.5" />
                  15-Second Everyday Analogy
                </span>
                <span className="text-[11px] text-slate-500">
                  {data?.source === "gemini"
                    ? "Gemini Flash AI"
                    : "Instant Concept Cache"}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-200">
                {data?.analogy}
              </p>
            </div>

            {/* Mermaid Diagram */}
            {data?.mermaidCode && <MermaidDiagram code={data.mermaidCode} />}

            {/* Key Takeaway */}
            <div className="flex items-start gap-3 rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 p-3.5">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
              <p className="text-xs leading-relaxed text-emerald-100 sm:text-sm">
                <strong className="font-semibold text-[#10B981]">
                  Bottom Line:{" "}
                </strong>
                {data?.keyTakeaway}
              </p>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={isLoading}
            onClick={onRewind15}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#1F2937] bg-[#0B0F17] px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:text-white disabled:opacity-50 sm:text-sm"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Rewind 15s & Rewatch</span>
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onResume}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50 sm:text-sm"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Got it, Resume Lecture</span>
          </button>
        </div>
      </div>
    </div>
  );
}
