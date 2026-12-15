"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  PlaySquare,
  ScanFace,
} from "lucide-react";
import type { CalibrationStatus, CameraStatus } from "@/hooks/useCognitiveLoad";

interface NavbarProps {
  calibrationStatus?: CalibrationStatus;
  cameraStatus?: CameraStatus;
  onRecalibrate?: () => void;
}

export function Navbar({
  calibrationStatus,
  cameraStatus,
  onRecalibrate,
}: NavbarProps) {
  const pathname = usePathname();
  const isDashboard = pathname?.startsWith("/dashboard");

  return (
    <header className="sticky top-0 z-40 border-b border-[#1F2937] bg-[#0B0F17]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#3B82F6] transition group-hover:bg-[#3B82F6]/25">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-heading text-base font-semibold tracking-tight text-white">
                NeuroPace
              </span>
              <span className="hidden rounded border border-[#1F2937] bg-[#131A26] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-400 sm:inline-block">
                Adaptive Engine
              </span>
            </div>
          </div>
        </Link>

        {/* View Toggle */}
        <nav
          aria-label="Primary view switch"
          className="flex items-center rounded-lg border border-[#1F2937] bg-[#131A26] p-1"
        >
          <Link
            href="/"
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              !isDashboard
                ? "bg-[#3B82F6] text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <PlaySquare className="h-4 w-4" />
            <span>Student View</span>
          </Link>
          <Link
            href="/dashboard"
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              isDashboard
                ? "bg-[#3B82F6] text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Instructor Dashboard</span>
          </Link>
        </nav>

        {/* Calibration & Sensor Status */}
        <div className="flex items-center gap-2.5">
          {calibrationStatus ? (
            <button
              type="button"
              onClick={onRecalibrate}
              title="Click to run 3-second baseline calibration"
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                calibrationStatus === "calibrated"
                  ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981] hover:bg-[#10B981]/20"
                  : calibrationStatus === "calibrating"
                  ? "border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#3B82F6]"
                  : "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B] hover:bg-[#F59E0B]/20"
              }`}
            >
              {calibrationStatus === "calibrated" ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <ScanFace className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {calibrationStatus === "calibrated"
                  ? cameraStatus === "denied" || cameraStatus === "unavailable"
                    ? "Behavior Mode"
                    : "Calibrated"
                  : calibrationStatus === "calibrating"
                  ? "Calibrating..."
                  : "Needs Calibration"}
              </span>
            </button>
          ) : (
            <div className="hidden items-center gap-2 rounded-full border border-[#1F2937] bg-[#131A26] px-3 py-1.5 text-xs text-slate-400 sm:flex">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span>Telemetry Synced</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
