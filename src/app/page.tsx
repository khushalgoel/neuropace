"use client";

import { useState, useSyncExternalStore } from "react";
import { Navbar } from "@/components/Navbar";
import { CalibrationModal } from "@/components/CalibrationModal";
import { AdaptiveVideoPlayer } from "@/components/AdaptiveVideoPlayer";
import { useCognitiveLoad } from "@/hooks/useCognitiveLoad";

const TAB_CALIBRATED_KEY = "neuropace_tab_calibrated";
const emptySubscribe = () => () => {};

function getTabCalibratedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(TAB_CALIBRATED_KEY) === "1";
  } catch {
    return false;
  }
}

export default function StudentLecturePage() {
  const {
    cameraStatus,
    modelStatus,
    calibrationStatus,
    calibrationCountdown,
    mediaStream,
    telemetry,
    startCalibration,
    skipCalibration,
    recordRewind,
    recordPlayPause,
    recordSlowSpeed,
    triggerDemoSpike,
  } = useCognitiveLoad();

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const tabAlreadyCalibrated = useSyncExternalStore(
    emptySubscribe,
    getTabCalibratedSnapshot,
    () => false
  );

  const [manualRecalibrateOpen, setManualRecalibrateOpen] = useState(false);

  const effectiveCalibrationStatus =
    tabAlreadyCalibrated && calibrationStatus === "uncalibrated"
      ? "calibrated"
      : calibrationStatus;

  const showCalibrationModal =
    isClient &&
    (effectiveCalibrationStatus !== "calibrated" || manualRecalibrateOpen);

  const handleStartCalibration = async () => {
    await startCalibration();
    try {
      window.sessionStorage.setItem(TAB_CALIBRATED_KEY, "1");
    } catch {
      // Ignore
    }
    setManualRecalibrateOpen(false);
  };

  const handleSkipCalibration = () => {
    skipCalibration();
    try {
      window.sessionStorage.setItem(TAB_CALIBRATED_KEY, "1");
    } catch {
      // Ignore
    }
    setManualRecalibrateOpen(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0F17]">
      <Navbar
        calibrationStatus={effectiveCalibrationStatus}
        cameraStatus={cameraStatus}
        onRecalibrate={() => setManualRecalibrateOpen(true)}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <AdaptiveVideoPlayer
          telemetry={telemetry}
          cameraStatus={cameraStatus}
          modelStatus={modelStatus}
          mediaStream={mediaStream}
          calibrated={effectiveCalibrationStatus === "calibrated"}
          onRecordRewind={recordRewind}
          onRecordPlayPause={recordPlayPause}
          onRecordSlowSpeed={recordSlowSpeed}
          onTriggerDemoSpike={triggerDemoSpike}
        />
      </main>

      <CalibrationModal
        isOpen={showCalibrationModal}
        calibrationStatus={calibrationStatus}
        calibrationCountdown={calibrationCountdown}
        cameraStatus={cameraStatus}
        modelStatus={modelStatus}
        mediaStream={mediaStream}
        onStartCalibration={handleStartCalibration}
        onSkipCalibration={handleSkipCalibration}
      />
    </div>
  );
}
