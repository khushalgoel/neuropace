"use client";

import { useEffect, useRef } from "react";
import { Camera, CameraOff, ScanFace, ShieldCheck, Sparkles } from "lucide-react";
import type {
  CalibrationStatus,
  CameraStatus,
  ModelStatus,
} from "@/hooks/useCognitiveLoad";

interface CalibrationModalProps {
  isOpen: boolean;
  calibrationStatus: CalibrationStatus;
  calibrationCountdown: number;
  cameraStatus: CameraStatus;
  modelStatus: ModelStatus;
  mediaStream: MediaStream | null;
  onStartCalibration: () => void;
  onSkipCalibration: () => void;
}

export function CalibrationModal({
  isOpen,
  calibrationStatus,
  calibrationCountdown,
  cameraStatus,
  modelStatus,
  mediaStream,
  onStartCalibration,
  onSkipCalibration,
}: CalibrationModalProps) {
  const previewRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const videoEl = previewRef.current;
    if (!videoEl) return;
    if (mediaStream) {
      videoEl.srcObject = mediaStream;
      videoEl.play().catch(() => {});
    } else {
      videoEl.srcObject = null;
    }
  }, [mediaStream, isOpen]);

  if (!isOpen) return null;

  const isCalibrating = calibrationStatus === "calibrating";
  const cameraBlocked =
    cameraStatus === "denied" || cameraStatus === "unavailable";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calibration-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#1F2937] bg-[#131A26] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/15 text-[#3B82F6]">
              <ScanFace className="h-6 w-6" />
            </div>
            <div>
              <h2
                id="calibration-title"
                className="font-heading text-lg font-semibold text-white"
              >
                3-Second Baseline Calibration
              </h2>
              <p className="text-xs text-slate-400">
                Measures your resting expression to eliminate false positives.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1F2937] bg-[#0B0F17] px-2.5 py-1 text-[11px] font-medium text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
            100% On-Device
          </span>
        </div>

        {/* Camera / Calibration Viewport */}
        <div className="relative mt-5 aspect-video w-full overflow-hidden rounded-xl border border-[#1F2937] bg-[#0B0F17]">
          {mediaStream && !cameraBlocked ? (
            <video
              ref={previewRef}
              muted
              playsInline
              autoPlay
              className="h-full w-full -scale-x-100 object-cover"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              {cameraBlocked ? (
                <>
                  <CameraOff className="h-8 w-8 text-[#F59E0B]" />
                  <p className="text-sm font-medium text-slate-200">
                    Webcam Access Unavailable
                  </p>
                  <p className="max-w-sm text-xs text-slate-400">
                    You can continue in Behavior + Demo Mode using player
                    rewinds, pauses, and <kbd className="rounded bg-[#1F2937] px-1.5 py-0.5 text-slate-200">Shift + X</kbd>.
                  </p>
                </>
              ) : (
                <>
                  <Camera className="h-8 w-8 text-[#3B82F6]" />
                  <p className="text-sm font-medium text-slate-200">
                    Ready for Neutral Face Baseline
                  </p>
                  <p className="max-w-sm text-xs text-slate-400">
                    Look naturally at the lecture screen while MediaPipe
                    samples your resting brow & gaze profile.
                  </p>
                </>
              )}
            </div>
          )}

          {/* Countdown overlay */}
          {isCalibrating && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0F17]/65 backdrop-blur-[2px]">
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#3B82F6] bg-[#131A26]/90 font-heading text-3xl font-bold text-white shadow-lg">
                {calibrationCountdown > 0 ? calibrationCountdown : "✓"}
              </div>
              <p className="mt-3 text-xs font-medium tracking-wide text-slate-200">
                Hold a relaxed, natural gaze...
              </p>
            </div>
          )}
        </div>

        {/* Status Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1F2937] bg-[#0B0F17] px-3.5 py-2.5 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                cameraStatus === "active"
                  ? "bg-[#10B981]"
                  : cameraBlocked
                  ? "bg-[#F59E0B]"
                  : "bg-slate-500"
              }`}
            />
            <span>
              Camera:{" "}
              <strong className="font-medium text-slate-200">
                {cameraStatus === "active"
                  ? "Connected"
                  : cameraStatus === "requesting"
                  ? "Requesting..."
                  : cameraBlocked
                  ? "Denied / Fallback"
                  : "Standby"}
              </strong>
            </span>
          </div>
          <div>
            Vision:{" "}
            <strong className="font-medium text-slate-200">
              {modelStatus === "ready"
                ? "MediaPipe 6 FPS"
                : modelStatus === "loading"
                ? "Loading WASM..."
                : modelStatus === "fallback"
                ? "Behavioral Engine"
                : "On Start"}
            </strong>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={isCalibrating}
            onClick={onSkipCalibration}
            className="rounded-lg border border-[#1F2937] bg-[#0B0F17] px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white disabled:opacity-50"
          >
            Skip / Behavior-Only Mode
          </button>
          <button
            type="button"
            disabled={isCalibrating}
            onClick={onStartCalibration}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {isCalibrating
              ? `Calibrating (${calibrationCountdown}s)...`
              : "Start 3-Second Calibration"}
          </button>
        </div>
      </div>
    </div>
  );
}
