"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";

export type CameraStatus =
  | "idle"
  | "requesting"
  | "active"
  | "denied"
  | "unavailable";

export type ModelStatus = "idle" | "loading" | "ready" | "fallback";

export type CalibrationStatus = "uncalibrated" | "calibrating" | "calibrated";

export interface TelemetrySnapshot {
  loadScore: number; // 0-100
  browScore: number; // 0-100
  gazeScore: number; // 0-100
  blinkScore: number; // 0-100
  behavioralScore: number; // 0-100
  faceDetected: boolean;
  demoSpikeActive: boolean;
  updatedAt: number;
}

interface RawFrameSample {
  timestamp: number;
  browRaw: number;
  gazeRaw: number;
  blinkRaw: number;
  faceDetected: boolean;
}

interface BaselineProfile {
  brow: number;
  gaze: number;
  blinkRatePer5s: number;
}

const DEFAULT_BASELINE: BaselineProfile = {
  brow: 0.08,
  gaze: 0.14,
  blinkRatePer5s: 1.5,
};

const INFERENCE_INTERVAL_MS = 166; // ~6 FPS
const UI_FLUSH_INTERVAL_MS = 1500; // 1.5s state flush
const BEHAVIOR_DECAY_MS = 15000; // 15s decay window
const DEMO_SPIKE_DURATION_MS = 5000;

const WASM_CDN_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const FACE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getBlendshapeValue(
  categories: { categoryName: string; score: number }[],
  name: string
): number {
  const found = categories.find((c) => c.categoryName === name);
  return found ? found.score : 0;
}

export function useCognitiveLoad() {
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");
  const [modelStatus, setModelStatus] = useState<ModelStatus>("idle");
  const [calibrationStatus, setCalibrationStatus] =
    useState<CalibrationStatus>("uncalibrated");
  const [calibrationCountdown, setCalibrationCountdown] = useState<number>(3);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    loadScore: 18,
    browScore: 12,
    gazeScore: 14,
    blinkScore: 8,
    behavioralScore: 0,
    faceDetected: false,
    demoSpikeActive: false,
    updatedAt: 0,
  });

  // Hidden processing video element so collapsing the HUD never stops CV
  const processingVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastInferenceAtRef = useRef<number>(0);
  const lastVideoTsRef = useRef<number>(0);

  // High-frequency telemetry refs (zero React re-render lag)
  const frameBufferRef = useRef<RawFrameSample[]>([]);
  const calibrationSamplesRef = useRef<RawFrameSample[]>([]);
  const isCalibratingRef = useRef<boolean>(false);
  const baselineRef = useRef<BaselineProfile>(DEFAULT_BASELINE);

  // Blink detection over rolling 5s window
  const blinkEventsRef = useRef<number[]>([]);
  const wasBlinkingRef = useRef<boolean>(false);

  // Behavioral friction accumulator with 15s decay
  const behavioralPointsRef = useRef<number>(0);
  const lastBehaviorDecayAtRef = useRef<number>(0);
  const lastPlayToggleAtRef = useRef<number>(0);

  // Demo failsafe (Shift + X)
  const demoSpikeUntilRef = useRef<number>(0);

  const computeDecayedBehaviorScore = useCallback((now: number): number => {
    if (lastBehaviorDecayAtRef.current === 0) {
      lastBehaviorDecayAtRef.current = now;
      return clamp(behavioralPointsRef.current, 0, 100);
    }
    const elapsed = Math.max(0, now - lastBehaviorDecayAtRef.current);
    if (elapsed > 0 && behavioralPointsRef.current > 0) {
      const decayFactor = Math.exp(-elapsed / (BEHAVIOR_DECAY_MS / 2.3));
      behavioralPointsRef.current = behavioralPointsRef.current * decayFactor;
      if (behavioralPointsRef.current < 0.5) {
        behavioralPointsRef.current = 0;
      }
    }
    lastBehaviorDecayAtRef.current = now;
    return clamp(behavioralPointsRef.current, 0, 100);
  }, []);

  const flushTelemetry = useCallback(() => {
    const now = Date.now();
    const demoActive = now < demoSpikeUntilRef.current;

    if (demoActive) {
      setTelemetry({
        loadScore: 88,
        browScore: 86,
        gazeScore: 91,
        blinkScore: 74,
        behavioralScore: Math.max(
          65,
          Math.round(computeDecayedBehaviorScore(now))
        ),
        faceDetected: true,
        demoSpikeActive: true,
        updatedAt: now,
      });
      return;
    }

    const samples = frameBufferRef.current;
    frameBufferRef.current = [];

    // Prune blink events older than 5 seconds
    blinkEventsRef.current = blinkEventsRef.current.filter(
      (ts) => now - ts <= 5000
    );
    const blinksInWindow = blinkEventsRef.current.length;

    const baseline = baselineRef.current;
    const behavioralScore = computeDecayedBehaviorScore(now);

    if (samples.length === 0) {
      // No camera or face frames yet: drive score primarily from behavior + gentle baseline
      const total = Math.round(clamp(0.2 * behavioralScore + 14, 0, 100));
      setTelemetry({
        loadScore: total,
        browScore: 12,
        gazeScore: 14,
        blinkScore: 8,
        behavioralScore: Math.round(behavioralScore),
        faceDetected: false,
        demoSpikeActive: false,
        updatedAt: now,
      });
      return;
    }

    const detectedSamples = samples.filter((s) => s.faceDetected);
    const faceDetected = detectedSamples.length > 0;

    if (!faceDetected) {
      // Face temporarily out of frame -> elevated gaze drift + behavioral score
      const gazeScore = 72;
      const total = Math.round(
        clamp(0.35 * 18 + 0.35 * gazeScore + 0.1 * 15 + 0.2 * behavioralScore, 0, 100)
      );
      setTelemetry({
        loadScore: total,
        browScore: 18,
        gazeScore,
        blinkScore: 15,
        behavioralScore: Math.round(behavioralScore),
        faceDetected: false,
        demoSpikeActive: false,
        updatedAt: now,
      });
      return;
    }

    const avgBrowRaw =
      detectedSamples.reduce((acc, s) => acc + s.browRaw, 0) /
      detectedSamples.length;
    const avgGazeRaw =
      detectedSamples.reduce((acc, s) => acc + s.gazeRaw, 0) /
      detectedSamples.length;

    // Deviation above personal resting baseline
    const browDeviation = Math.max(0, avgBrowRaw - baseline.brow);
    const gazeDeviation = Math.max(0, avgGazeRaw - baseline.gaze);
    const blinkSpike = Math.max(0, blinksInWindow - baseline.blinkRatePer5s);

    const browScore = clamp(browDeviation * 260 + 10, 0, 100);
    const gazeScore = clamp(gazeDeviation * 230 + 10, 0, 100);
    const blinkScore = clamp(blinkSpike * 28 + 8, 0, 100);

    // Exact weighted formula: 35% brow + 35% gaze + 10% blink + 20% behavioral
    const combinedLoad =
      0.35 * browScore +
      0.35 * gazeScore +
      0.1 * blinkScore +
      0.2 * behavioralScore;

    setTelemetry({
      loadScore: Math.round(clamp(combinedLoad, 0, 100)),
      browScore: Math.round(browScore),
      gazeScore: Math.round(gazeScore),
      blinkScore: Math.round(blinkScore),
      behavioralScore: Math.round(behavioralScore),
      faceDetected: true,
      demoSpikeActive: false,
      updatedAt: now,
    });
  }, [computeDecayedBehaviorScore]);

  // Behavioral action recorders
  const recordRewind = useCallback(() => {
    const now = Date.now();
    computeDecayedBehaviorScore(now);
    behavioralPointsRef.current = clamp(
      behavioralPointsRef.current + 25,
      0,
      100
    );
  }, [computeDecayedBehaviorScore]);

  const recordPlayPause = useCallback(() => {
    const now = Date.now();
    const sinceLast = now - lastPlayToggleAtRef.current;
    lastPlayToggleAtRef.current = now;
    // Rapid pause/play within 4 seconds adds +15 behavioral friction
    if (sinceLast < 4000) {
      computeDecayedBehaviorScore(now);
      behavioralPointsRef.current = clamp(
        behavioralPointsRef.current + 15,
        0,
        100
      );
    }
  }, [computeDecayedBehaviorScore]);

  const recordSlowSpeed = useCallback(
    (playbackRate: number) => {
      if (playbackRate < 1) {
        const now = Date.now();
        computeDecayedBehaviorScore(now);
        behavioralPointsRef.current = clamp(
          behavioralPointsRef.current + 10,
          0,
          100
        );
      }
    },
    [computeDecayedBehaviorScore]
  );

  const triggerDemoSpike = useCallback(() => {
    demoSpikeUntilRef.current = Date.now() + DEMO_SPIKE_DURATION_MS;
    flushTelemetry();
  }, [flushTelemetry]);

  // Initialize Webcam + MediaPipe FaceLandmarker cleanly on client
  const initVision = useCallback(async () => {
    if (typeof window === "undefined") return;

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus("unavailable");
      setModelStatus("fallback");
      return;
    }

    setCameraStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320 },
          height: { ideal: 240 },
          facingMode: "user",
        },
        audio: false,
      });

      streamRef.current = stream;
      setMediaStream(stream);
      setCameraStatus("active");

      if (!processingVideoRef.current) {
        const hiddenVideo = document.createElement("video");
        hiddenVideo.muted = true;
        hiddenVideo.playsInline = true;
        hiddenVideo.autoplay = true;
        processingVideoRef.current = hiddenVideo;
      }

      processingVideoRef.current.srcObject = stream;
      await processingVideoRef.current.play().catch(() => {});
    } catch {
      setCameraStatus("denied");
      setModelStatus("fallback");
      return;
    }

    // Load MediaPipe FaceLandmarker
    setModelStatus("loading");
    try {
      const vision = await import("@mediapipe/tasks-vision");
      const { FaceLandmarker, FilesetResolver } = vision;
      const filesetResolver = await FilesetResolver.forVisionTasks(WASM_CDN_URL);

      const landmarker = await FaceLandmarker.createFromOptions(
        filesetResolver,
        {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate: "GPU",
          },
          outputFaceBlendshapes: true,
          runningMode: "VIDEO",
          numFaces: 1,
        }
      );

      landmarkerRef.current = landmarker;
      setModelStatus("ready");
    } catch (err) {
      console.warn("[NeuroPace] MediaPipe CDN init fallback:", err);
      setModelStatus("fallback");
    }
  }, []);

  // Start 6 FPS requestAnimationFrame loop once mounted
  useEffect(() => {
    let active = true;

    const loop = (rafTime: number) => {
      if (!active) return;

      if (rafTime - lastInferenceAtRef.current >= INFERENCE_INTERVAL_MS) {
        lastInferenceAtRef.current = rafTime;
        const videoEl = processingVideoRef.current;
        const landmarker = landmarkerRef.current;

        if (
          videoEl &&
          landmarker &&
          videoEl.readyState >= 2 &&
          videoEl.videoWidth > 0
        ) {
          let ts = performance.now();
          if (ts <= lastVideoTsRef.current) {
            ts = lastVideoTsRef.current + 1;
          }
          lastVideoTsRef.current = ts;

          try {
            const result = landmarker.detectForVideo(videoEl, ts);
            const categories =
              result.faceBlendshapes?.[0]?.categories ?? [];

            if (categories.length > 0) {
              const browDownLeft = getBlendshapeValue(
                categories,
                "browDownLeft"
              );
              const browDownRight = getBlendshapeValue(
                categories,
                "browDownRight"
              );
              const browInnerUp = getBlendshapeValue(
                categories,
                "browInnerUp"
              );
              const browRaw =
                (browDownLeft + browDownRight + browInnerUp) / 3;

              const eyeLookOutLeft = getBlendshapeValue(
                categories,
                "eyeLookOutLeft"
              );
              const eyeLookOutRight = getBlendshapeValue(
                categories,
                "eyeLookOutRight"
              );
              const eyeLookUpLeft = getBlendshapeValue(
                categories,
                "eyeLookUpLeft"
              );
              const eyeLookDownLeft = getBlendshapeValue(
                categories,
                "eyeLookDownLeft"
              );
              const gazeRaw = Math.max(
                eyeLookOutLeft,
                eyeLookOutRight,
                eyeLookUpLeft,
                eyeLookDownLeft
              );

              const blinkLeft = getBlendshapeValue(categories, "eyeBlinkLeft");
              const blinkRight = getBlendshapeValue(
                categories,
                "eyeBlinkRight"
              );
              const blinkRaw = (blinkLeft + blinkRight) / 2;

              // Detect blink edge transition
              if (blinkRaw > 0.45 && !wasBlinkingRef.current) {
                wasBlinkingRef.current = true;
                blinkEventsRef.current.push(Date.now());
              } else if (blinkRaw < 0.3) {
                wasBlinkingRef.current = false;
              }

              const sample: RawFrameSample = {
                timestamp: Date.now(),
                browRaw,
                gazeRaw,
                blinkRaw,
                faceDetected: true,
              };

              if (isCalibratingRef.current) {
                calibrationSamplesRef.current.push(sample);
              } else {
                frameBufferRef.current.push(sample);
              }
            } else {
              const emptySample: RawFrameSample = {
                timestamp: Date.now(),
                browRaw: 0,
                gazeRaw: 0,
                blinkRaw: 0,
                faceDetected: false,
              };
              if (!isCalibratingRef.current) {
                frameBufferRef.current.push(emptySample);
              }
            }
          } catch {
            // Skip transient frame errors cleanly
          }
        }
      }

      rafIdRef.current = window.requestAnimationFrame(loop);
    };

    rafIdRef.current = window.requestAnimationFrame(loop);

    return () => {
      active = false;
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  // 1.5s throttled UI flush timer
  useEffect(() => {
    const intervalId = window.setInterval(flushTelemetry, UI_FLUSH_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [flushTelemetry]);

  // Global Shift + X demo failsafe shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === "x") {
        e.preventDefault();
        triggerDemoSpike();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [triggerDemoSpike]);

  // Cleanup webcam & landmarker on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
      }
    };
  }, []);

  // 3-second Baseline Calibration flow
  const startCalibration = useCallback(async () => {
    if (cameraStatus === "idle") {
      await initVision();
    }

    calibrationSamplesRef.current = [];
    blinkEventsRef.current = [];
    isCalibratingRef.current = true;
    setCalibrationStatus("calibrating");
    setCalibrationCountdown(3);

    const step = (remaining: number) => {
      if (remaining <= 0) {
        isCalibratingRef.current = false;
        const samples = calibrationSamplesRef.current.filter(
          (s) => s.faceDetected
        );
        if (samples.length >= 3) {
          const avgBrow =
            samples.reduce((acc, s) => acc + s.browRaw, 0) / samples.length;
          const avgGaze =
            samples.reduce((acc, s) => acc + s.gazeRaw, 0) / samples.length;
          const recentBlinks = blinkEventsRef.current.filter(
            (ts) => Date.now() - ts <= 3000
          ).length;
          baselineRef.current = {
            brow: avgBrow,
            gaze: avgGaze,
            blinkRatePer5s: Math.max(1, (recentBlinks / 3) * 5),
          };
        } else {
          baselineRef.current = DEFAULT_BASELINE;
        }
        setCalibrationStatus("calibrated");
        setCalibrationCountdown(0);
        flushTelemetry();
        return;
      }

      setCalibrationCountdown(remaining);
      window.setTimeout(() => step(remaining - 1), 1000);
    };

    window.setTimeout(() => step(2), 1000);
  }, [cameraStatus, initVision, flushTelemetry]);

  const skipCalibration = useCallback(() => {
    isCalibratingRef.current = false;
    baselineRef.current = DEFAULT_BASELINE;
    setCalibrationStatus("calibrated");
    setCalibrationCountdown(0);
    if (cameraStatus === "idle") {
      void initVision();
    }
  }, [cameraStatus, initVision]);

  return {
    cameraStatus,
    modelStatus,
    calibrationStatus,
    calibrationCountdown,
    mediaStream,
    telemetry,
    initVision,
    startCalibration,
    skipCalibration,
    recordRewind,
    recordPlayPause,
    recordSlowSpeed,
    triggerDemoSpike,
  };
}
