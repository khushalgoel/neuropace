"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Zap,
} from "lucide-react";
import type {
  CameraStatus,
  ModelStatus,
  TelemetrySnapshot,
} from "@/hooks/useCognitiveLoad";

interface TelemetryHUDProps {
  telemetry: TelemetrySnapshot;
  cameraStatus: CameraStatus;
  modelStatus: ModelStatus;
  mediaStream: MediaStream | null;
  onTriggerDemoSpike: () => void;
}

export function getLoadBand(score: number) {
  if (score <= 40) {
    return {
      label: "Focused",
      color: "#10B981",
      badgeClass: "border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]",
      barClass: "bg-[#10B981]",
    };
  }
  if (score <= 70) {
    return {
      label: "Straining",
      color: "#F59E0B",
      badgeClass: "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]",
      barClass: "bg-[#F59E0B]",
    };
  }
  return {
    label: "Overloaded",
    color: "#EF4444",
    badgeClass: "border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]",
    barClass: "bg-[#EF4444]",
  };
}

export function TelemetryHUD({
  telemetry,
  cameraStatus,
  modelStatus,
  mediaStream,
  onTriggerDemoSpike,
}: TelemetryHUDProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showWebcamPreview, setShowWebcamPreview] = useState(true);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = previewVideoRef.current;
    if (!el) return;
    if (mediaStream && showWebcamPreview && !isCollapsed) {
      el.srcObject = mediaStream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [mediaStream, showWebcamPreview, isCollapsed]);

  const band = getLoadBand(telemetry.loadScore);

  return (
    <aside
      aria-label="Live cognitive telemetry HUD"
      className="w-64 rounded-xl border border-[#1F2937] bg-[#131A26]/92 shadow-2xl backdrop-blur-md transition-all"
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#3B82F6]" />
          <span className="font-heading text-xs font-semibold text-white">
            Live Telemetry
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${band.badgeClass}`}
          >
            {telemetry.loadScore}
          </span>
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="rounded p-1 text-slate-400 transition hover:bg-[#1F2937] hover:text-white"
            aria-label={isCollapsed ? "Expand telemetry HUD" : "Collapse telemetry HUD"}
          >
            {isCollapsed ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Demo mode indicator */}
      {telemetry.demoSpikeActive && (
        <div className="mx-3 mb-2 flex items-center justify-between rounded-md border border-[#EF4444]/40 bg-[#EF4444]/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#EF4444]">
          <span className="flex items-center gap-1">
            <Zap className="h-3 w-3" />
            Demo Spike (Shift+X)
          </span>
          <span>88</span>
        </div>
      )}

      {!isCollapsed && (
        <div className="space-y-3 border-t border-[#1F2937] px-3 py-3">
          {/* Optional Webcam Mini-Preview */}
          {mediaStream && cameraStatus === "active" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      telemetry.faceDetected ? "bg-[#10B981]" : "bg-[#F59E0B]"
                    }`}
                  />
                  {telemetry.faceDetected
                    ? "Face Tracked (6 FPS)"
                    : "Searching Face..."}
                </span>
                <button
                  type="button"
                  onClick={() => setShowWebcamPreview((v) => !v)}
                  className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-white"
                >
                  {showWebcamPreview ? (
                    <>
                      <EyeOff className="h-3 w-3" /> Hide
                    </>
                  ) : (
                    <>
                      <Eye className="h-3 w-3" /> Show
                    </>
                  )}
                </button>
              </div>
              {showWebcamPreview && (
                <div className="relative h-24 w-full overflow-hidden rounded-lg border border-[#1F2937] bg-[#0B0F17]">
                  <video
                    ref={previewVideoRef}
                    muted
                    playsInline
                    autoPlay
                    className="h-full w-full -scale-x-100 object-cover"
                  />
                </div>
              )}
            </div>
          )}

          {/* Metric Progress Bars */}
          <div className="space-y-2">
            <MetricBar label="Brow Tension (35%)" value={telemetry.browScore} />
            <MetricBar label="Gaze Drift (35%)" value={telemetry.gazeScore} />
            <MetricBar label="Blink Spike (10%)" value={telemetry.blinkScore} />
            <MetricBar
              label="Player Friction (20%)"
              value={telemetry.behavioralScore}
            />
          </div>

          {/* Footer status + failsafe trigger */}
          <div className="flex items-center justify-between border-t border-[#1F2937] pt-2 text-[10px] text-slate-400">
            <span>
              Status:{" "}
              <strong style={{ color: band.color }}>{band.label}</strong>
            </span>
            <button
              type="button"
              onClick={onTriggerDemoSpike}
              title="Trigger 5s simulated cognitive load spike (Shift + X)"
              className="inline-flex items-center gap-1 rounded border border-[#1F2937] bg-[#0B0F17] px-2 py-0.5 text-[10px] font-medium text-slate-300 transition hover:border-[#3B82F6] hover:text-white"
            >
              <Zap className="h-2.5 w-2.5 text-[#F59E0B]" />
              Shift+X
            </button>
          </div>
          {modelStatus === "fallback" && (
            <p className="text-[10px] text-slate-500">
              Behavioral + Demo mode active
            </p>
          )}
        </div>
      )}
    </aside>
  );
}

function MetricBar({ label, value }: { label: string; value: number }) {
  const band = getLoadBand(value);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-medium tabular-nums text-slate-200">{value}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B0F17]">
        <div
          className={`h-full rounded-full transition-all duration-500 ${band.barClass}`}
          style={{ width: `${Math.min(100, Math.max(4, value))}%` }}
        />
      </div>
    </div>
  );
}
