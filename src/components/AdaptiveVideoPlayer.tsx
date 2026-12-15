"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Maximize2,
  Minimize2,
  MonitorPlay,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  SAMPLE_LECTURE,
  formatTimestamp,
  getTranscriptSegmentAt,
  getTranscriptSlice,
} from "@/data/sampleLecture";
import {
  BUCKET_SIZE_SECONDS,
  TOTAL_BUCKETS,
  getLiveSessionServerSnapshot,
  loadLiveSession,
  saveLiveSession,
  subscribeLiveSession,
  type BucketTelemetry,
} from "@/data/mockClassSessions";
import type {
  CameraStatus,
  ModelStatus,
  TelemetrySnapshot,
} from "@/hooks/useCognitiveLoad";
import type { InterventionPayload } from "@/app/api/intervene/route";
import { TelemetryHUD, getLoadBand } from "./TelemetryHUD";
import { InterventionModal } from "./InterventionModal";

interface AdaptiveVideoPlayerProps {
  telemetry: TelemetrySnapshot;
  cameraStatus: CameraStatus;
  modelStatus: ModelStatus;
  mediaStream: MediaStream | null;
  calibrated: boolean;
  onRecordRewind: () => void;
  onRecordPlayPause: () => void;
  onRecordSlowSpeed: (rate: number) => void;
  onTriggerDemoSpike: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];
const AUTO_PAUSE_THRESHOLD = 72;
const AUTO_PAUSE_CONSECUTIVE_SECONDS = 3;
const INTERVENTION_COOLDOWN_MS = 20000;

export function AdaptiveVideoPlayer({
  telemetry,
  cameraStatus,
  modelStatus,
  mediaStream,
  calibrated,
  onRecordRewind,
  onRecordPlayPause,
  onRecordSlowSpeed,
  onTriggerDemoSpike,
}: AdaptiveVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(SAMPLE_LECTURE.durationSeconds);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Chalkboard visual mode ensures 100% reliable lecture playback even offline
  const [chalkboardMode, setChalkboardMode] = useState(false);
  const [videoLoadFailed, setVideoLoadFailed] = useState(false);

  // Scrubber hover state
  const [hoveredBucket, setHoveredBucket] = useState<number | null>(null);

  // Session telemetry & heatmap buckets (hydration-safe external store)
  const session = useSyncExternalStore(
    subscribeLiveSession,
    loadLiveSession,
    getLiveSessionServerSnapshot
  );

  // Intervention modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [interventionData, setInterventionData] =
    useState<InterventionPayload | null>(null);
  const [activeInterventionId, setActiveInterventionId] = useState<
    string | null
  >(null);
  const [interventionTs, setInterventionTs] = useState(0);
  const [interventionConcept, setInterventionConcept] = useState("");
  const [interventionTriggerLoad, setInterventionTriggerLoad] = useState(0);

  // Auto-pause tracking refs
  const highLoadStreakMsRef = useRef<number>(0);
  const lastSampleTickRef = useRef<number>(0);
  const lastInterventionAtRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  // Synthetic clock when in Chalkboard Mode (offline fallback or user toggle)
  useEffect(() => {
    if (!chalkboardMode || !isPlaying || modalOpen) return;

    const tickMs = 250;
    const id = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + (tickMs / 1000) * playbackRate;
        if (next >= SAMPLE_LECTURE.durationSeconds) {
          setIsPlaying(false);
          return SAMPLE_LECTURE.durationSeconds;
        }
        return next;
      });
    }, tickMs);

    return () => window.clearInterval(id);
  }, [chalkboardMode, isPlaying, playbackRate, modalOpen]);

  // Listen for fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const pauseLecture = useCallback(() => {
    setIsPlaying(false);
    if (!chalkboardMode && videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
  }, [chalkboardMode]);

  const playLecture = useCallback(() => {
    setIsPlaying(true);
    if (!chalkboardMode && videoRef.current && videoRef.current.paused) {
      videoRef.current.play().catch(() => {
        // If browser autoplay/stream fails, switch seamlessly to Chalkboard Mode
        setVideoLoadFailed(true);
        setChalkboardMode(true);
      });
    }
  }, [chalkboardMode]);

  const seekTo = useCallback(
    (targetSec: number, countAsRewind = false) => {
      const clamped = Math.max(
        0,
        Math.min(SAMPLE_LECTURE.durationSeconds, targetSec)
      );
      const prevTime = currentTimeRef.current;
      const isBackward = clamped < prevTime - 1;

      if (countAsRewind || isBackward) {
        onRecordRewind();
        const bucketIdx = Math.min(
          TOTAL_BUCKETS - 1,
          Math.floor(prevTime / BUCKET_SIZE_SECONDS)
        );
        const currentSession = loadLiveSession();
        const existing = currentSession.buckets[bucketIdx];
        const seg = getTranscriptSegmentAt(bucketIdx * BUCKET_SIZE_SECONDS);
        const updatedBucket: BucketTelemetry = existing
          ? { ...existing, rewinds: existing.rewinds + 1 }
          : {
              bucketIndex: bucketIdx,
              startSec: bucketIdx * BUCKET_SIZE_SECONDS,
              endSec: (bucketIdx + 1) * BUCKET_SIZE_SECONDS,
              avgLoad: telemetry.loadScore,
              sampleCount: 1,
              rewinds: 1,
              conceptTag: seg.conceptTag,
            };
        saveLiveSession({
          ...currentSession,
          totalRewinds: currentSession.totalRewinds + 1,
          buckets: { ...currentSession.buckets, [bucketIdx]: updatedBucket },
        });
      }

      setCurrentTime(clamped);
      if (videoRef.current && !videoLoadFailed) {
        try {
          videoRef.current.currentTime = clamped;
        } catch {
          // Ignore if metadata not yet ready
        }
      }
    },
    [onRecordRewind, telemetry.loadScore, videoLoadFailed]
  );

  const togglePlayPause = useCallback(() => {
    onRecordPlayPause();
    if (isPlaying) {
      pauseLecture();
    } else {
      playLecture();
    }
  }, [isPlaying, onRecordPlayPause, pauseLecture, playLecture]);

  const handleSpeedChange = useCallback(
    (rate: number) => {
      setPlaybackRate(rate);
      onRecordSlowSpeed(rate);
      if (videoRef.current) {
        videoRef.current.playbackRate = rate;
      }
    },
    [onRecordSlowSpeed]
  );

  const handleVolumeChange = useCallback((nextVol: number) => {
    setVolume(nextVol);
    setIsMuted(nextVol === 0);
    if (videoRef.current) {
      videoRef.current.volume = nextVol;
      videoRef.current.muted = nextVol === 0;
    }
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  }, [isMuted]);

  const toggleFullscreen = useCallback(async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Trigger AI Intervention Modal
  const triggerIntervention = useCallback(
    async (timestamp: number, triggerLoad: number) => {
      pauseLecture();
      highLoadStreakMsRef.current = 0;
      lastInterventionAtRef.current = Date.now();

      const seg = getTranscriptSegmentAt(timestamp);
      const transcriptSlice = getTranscriptSlice(timestamp, 40, 5);
      const newId = `live-int-${Date.now()}`;

      setActiveInterventionId(newId);
      setInterventionTs(timestamp);
      setInterventionConcept(seg.conceptTag);
      setInterventionTriggerLoad(triggerLoad);
      setInterventionData(null);
      setModalOpen(true);
      setModalLoading(true);

      const currentSession = loadLiveSession();
      saveLiveSession({
        ...currentSession,
        interventions: [
          ...currentSession.interventions,
          {
            id: newId,
            timestamp,
            conceptTag: seg.conceptTag,
            triggerLoad,
            outcome: "pending",
            createdAt: Date.now(),
          },
        ],
      });

      try {
        const res = await fetch("/api/intervene", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            timestamp,
            transcriptSlice,
            conceptTag: seg.conceptTag,
          }),
        });
        const payload = (await res.json()) as InterventionPayload;
        setInterventionData(payload);
      } catch {
        setInterventionData({
          title: `Clarifying ${seg.conceptTag}`,
          analogy:
            "Think of each neural layer passing feedback backward like a bucket brigade—every step adjusts slightly based on the final error score.",
          keyTakeaway:
            "Follow the local derivative chain from loss back to each parameter.",
          mermaidCode:
            "flowchart LR\n  A[Forward Pass] --> B[Loss Error]\n  B --> C[Backward Chain]\n  C --> D[Weight Update]",
          source: "fallback",
        });
      } finally {
        setModalLoading(false);
      }
    },
    [pauseLecture]
  );

  // Record live heatmap buckets & check 3-second > 72 auto-pause threshold
  useEffect(() => {
    const now = Date.now();
    const dt =
      lastSampleTickRef.current === 0
        ? 1500
        : Math.min(3000, Math.max(0, now - lastSampleTickRef.current));
    lastSampleTickRef.current = now;

    if (!isPlaying || modalOpen) {
      highLoadStreakMsRef.current = 0;
      return;
    }

    const t = Math.min(
      SAMPLE_LECTURE.durationSeconds - 0.1,
      currentTimeRef.current
    );
    const bucketIdx = Math.min(
      TOTAL_BUCKETS - 1,
      Math.max(0, Math.floor(t / BUCKET_SIZE_SECONDS))
    );
    const seg = getTranscriptSegmentAt(t);

    // Update rolling bucket average in localStorage + store
    const currentSession = loadLiveSession();
    const existing = currentSession.buckets[bucketIdx];
    const nextCount = existing ? existing.sampleCount + 1 : 1;
    const nextAvg = existing
      ? Math.round(
          (existing.avgLoad * existing.sampleCount + telemetry.loadScore) /
            nextCount
        )
      : telemetry.loadScore;

    const nextBucket: BucketTelemetry = {
      bucketIndex: bucketIdx,
      startSec: bucketIdx * BUCKET_SIZE_SECONDS,
      endSec: (bucketIdx + 1) * BUCKET_SIZE_SECONDS,
      avgLoad: nextAvg,
      sampleCount: nextCount,
      rewinds: existing?.rewinds ?? 0,
      conceptTag: seg.conceptTag,
    };

    saveLiveSession({
      ...currentSession,
      calibrated: calibrated || currentSession.calibrated,
      buckets: { ...currentSession.buckets, [bucketIdx]: nextBucket },
    });

    // Check rolling auto-pause condition: > 72 for 3 consecutive seconds, 20s cooldown
    if (telemetry.loadScore > AUTO_PAUSE_THRESHOLD) {
      highLoadStreakMsRef.current += dt > 0 ? dt : 1500;
    } else {
      highLoadStreakMsRef.current = 0;
    }

    const cooldownElapsed =
      now - lastInterventionAtRef.current >= INTERVENTION_COOLDOWN_MS;

    if (
      highLoadStreakMsRef.current >= AUTO_PAUSE_CONSECUTIVE_SECONDS * 1000 &&
      cooldownElapsed
    ) {
      void triggerIntervention(t, telemetry.loadScore);
    }
  }, [
    telemetry.updatedAt,
    telemetry.loadScore,
    isPlaying,
    modalOpen,
    calibrated,
    triggerIntervention,
  ]);

  // Modal action handlers
  const handleModalResume = useCallback(() => {
    setModalOpen(false);
    lastInterventionAtRef.current = Date.now();
    highLoadStreakMsRef.current = 0;
    if (activeInterventionId) {
      const currentSession = loadLiveSession();
      saveLiveSession({
        ...currentSession,
        interventions: currentSession.interventions.map((item) =>
          item.id === activeInterventionId
            ? { ...item, outcome: "resumed" }
            : item
        ),
      });
    }
    playLecture();
  }, [activeInterventionId, playLecture]);

  const handleModalRewind15 = useCallback(() => {
    setModalOpen(false);
    lastInterventionAtRef.current = Date.now();
    highLoadStreakMsRef.current = 0;
    if (activeInterventionId) {
      const currentSession = loadLiveSession();
      saveLiveSession({
        ...currentSession,
        interventions: currentSession.interventions.map((item) =>
          item.id === activeInterventionId
            ? { ...item, outcome: "rewound" }
            : item
        ),
      });
    }
    seekTo(Math.max(0, currentTimeRef.current - 15), true);
    playLecture();
  }, [activeInterventionId, playLecture, seekTo]);

  const activeSegment = useMemo(
    () => getTranscriptSegmentAt(currentTime),
    [currentTime]
  );

  const progressPct = Math.min(
    100,
    Math.max(0, (currentTime / duration) * 100)
  );

  const hoveredBucketData =
    hoveredBucket !== null ? session.buckets[hoveredBucket] : null;
  const hoveredBucketStart =
    hoveredBucket !== null ? hoveredBucket * BUCKET_SIZE_SECONDS : 0;
  const hoveredConcept =
    hoveredBucketData?.conceptTag ??
    getTranscriptSegmentAt(hoveredBucketStart + 1).conceptTag;

  return (
    <div className="space-y-4">
      {/* Main Video Stage */}
      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-2xl border border-[#1F2937] bg-[#131A26] shadow-2xl"
      >
        {/* Top Lecture Mode Pill + Concept Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F2937] bg-[#0B0F17]/80 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="rounded-md bg-[#3B82F6]/15 px-2 py-0.5 text-[11px] font-semibold text-[#3B82F6]">
              {SAMPLE_LECTURE.course}
            </span>
            <h1 className="font-heading text-xs font-semibold text-white sm:text-sm">
              {SAMPLE_LECTURE.title}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setChalkboardMode((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2937] bg-[#131A26] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-[#3B82F6] hover:text-white"
            title="Switch between MP4 Video Stream and Synchronized STEM Chalkboard Slides"
          >
            <MonitorPlay className="h-3.5 w-3.5 text-[#3B82F6]" />
            <span>
              {chalkboardMode || videoLoadFailed
                ? "STEM Chalkboard Mode"
                : "MP4 Video Mode"}
            </span>
          </button>
        </div>

        {/* Viewport */}
        <div className="relative aspect-video w-full bg-[#070A10]">
          {/* Always-mounted HTML5 <video> element */}
          <video
            ref={videoRef}
            src={SAMPLE_LECTURE.videoUrl}
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              if (vid.duration && Number.isFinite(vid.duration)) {
                setDuration(
                  Math.min(vid.duration, SAMPLE_LECTURE.durationSeconds)
                );
              }
            }}
            onTimeUpdate={(e) => {
              if (chalkboardMode) return;
              const t = e.currentTarget.currentTime;
              if (t >= SAMPLE_LECTURE.durationSeconds) {
                e.currentTarget.pause();
                setIsPlaying(false);
                setCurrentTime(SAMPLE_LECTURE.durationSeconds);
              } else {
                setCurrentTime(t);
              }
            }}
            onEnded={() => setIsPlaying(false)}
            onError={() => {
              setVideoLoadFailed(true);
              setChalkboardMode(true);
            }}
            className={`h-full w-full object-cover transition-opacity duration-300 ${
              chalkboardMode || videoLoadFailed
                ? "pointer-events-none opacity-0"
                : "opacity-100"
            }`}
          />

          {/* Synchronized STEM Chalkboard Stage (shown if offline or toggled) */}
          {(chalkboardMode || videoLoadFailed) && (
            <div className="absolute inset-0 flex flex-col justify-between bg-[radial-gradient(circle_at_top_right,#172554_0%,#0B0F17_55%,#070A10_100%)] p-6 sm:p-10">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-3 py-1 text-xs font-medium text-[#3B82F6]">
                  <Sparkles className="h-3.5 w-3.5" />
                  {activeSegment.conceptTag}
                </span>
                <span className="font-mono text-xs text-slate-400">
                  {formatTimestamp(currentTime)} /{" "}
                  {formatTimestamp(SAMPLE_LECTURE.durationSeconds)}
                </span>
              </div>

              {/* Central Chalkboard Equation & Neural Diagram */}
              <div className="my-auto max-w-2xl space-y-4">
                <div className="inline-block rounded-xl border border-[#1F2937] bg-[#131A26]/85 px-4 py-3 font-mono text-xs text-blue-300 sm:text-sm">
                  {currentTime < 50 && "ŷ = σ(W · x + b)   |   L = (y - ŷ)²"}
                  {currentTime >= 50 &&
                    currentTime < 90 &&
                    "w_new = w_old − η · (∂L / ∂w)"}
                  {currentTime >= 90 &&
                    currentTime < 140 &&
                    "∂L / ∂w₁ = (∂L / ∂y) · (∂y / ∂z) · (∂z / ∂w₁)"}
                  {currentTime >= 140 &&
                    currentTime < 170 &&
                    "z = x · y  ⇒  ∂L/∂x = (∂L/∂z) · y,   ∂L/∂y = (∂L/∂z) · x"}
                  {currentTime >= 170 &&
                    currentTime < 200 &&
                    "σ'(x) ≤ 0.25   ⇒   (0.25)¹⁰ ≈ 9.5 × 10⁻⁷  (Vanishing)"}
                  {currentTime >= 200 &&
                    "v_t = β·v_{t-1} + (1−β)·∇L   |   w ← w − η·v_t"}
                </div>
                <p className="font-heading text-lg font-medium leading-snug text-white sm:text-2xl">
                  {activeSegment.text}
                </p>
              </div>

              <div className="text-xs text-slate-500">
                {SAMPLE_LECTURE.instructor} • Synchronized STEM Lecture Canvas
              </div>
            </div>
          )}

          {/* Live Caption Pill (when MP4 video is visible) */}
          {!chalkboardMode && !videoLoadFailed && (
            <div className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
              <div className="max-w-2xl rounded-xl border border-[#1F2937]/90 bg-[#0B0F17]/85 px-4 py-2.5 text-center backdrop-blur-md">
                <span className="mr-2 rounded bg-[#3B82F6]/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#3B82F6]">
                  {activeSegment.conceptTag}
                </span>
                <span className="text-xs leading-relaxed text-slate-100 sm:text-sm">
                  {activeSegment.text}
                </span>
              </div>
            </div>
          )}

          {/* Click-to-play overlay when paused & not in modal */}
          {!isPlaying && !modalOpen && (
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label="Play lecture"
              className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-[#3B82F6]/90 text-white shadow-2xl transition hover:scale-105 hover:bg-[#3B82F6]"
            >
              <Play className="ml-1 h-7 w-7 fill-current" />
            </button>
          )}

          {/* Top-Right Telemetry HUD */}
          <div className="absolute right-3 top-3 z-20">
            <TelemetryHUD
              telemetry={telemetry}
              cameraStatus={cameraStatus}
              modelStatus={modelStatus}
              mediaStream={mediaStream}
              onTriggerDemoSpike={onTriggerDemoSpike}
            />
          </div>
        </div>

        {/* Confusion Heatmap + Scrubber + Custom Controls */}
        <div className="border-t border-[#1F2937] bg-[#131A26] px-4 pb-4 pt-3">
          {/* Scrubber Heatmap Header & Tooltip */}
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-3 text-slate-400">
              <span className="font-medium text-slate-300">
                Confusion Heatmap Scrubber
              </span>
              <div className="hidden items-center gap-2 sm:flex">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Focused
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> Straining
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#EF4444]" /> Overloaded
                </span>
              </div>
            </div>

            {hoveredBucket !== null ? (
              <div className="rounded-md border border-[#1F2937] bg-[#0B0F17] px-2.5 py-0.5 text-[11px] text-slate-200">
                <span className="font-mono text-[#3B82F6]">
                  {formatTimestamp(hoveredBucketStart)}–
                  {formatTimestamp(hoveredBucketStart + BUCKET_SIZE_SECONDS)}
                </span>
                <span className="mx-1.5 text-slate-600">•</span>
                <span>{hoveredConcept}</span>
                <span className="mx-1.5 text-slate-600">•</span>
                <span className="font-semibold">
                  {hoveredBucketData
                    ? `Load ${hoveredBucketData.avgLoad}/100`
                    : "Unwatched"}
                </span>
              </div>
            ) : (
              <span className="text-slate-500">
                Hover segments for concept & load score
              </span>
            )}
          </div>

          {/* Segmented 5s Confusion Heatmap Bar */}
          <div
            className="relative mb-1.5 grid h-3.5 w-full gap-0.5 rounded-md bg-[#0B0F17] p-0.5"
            style={{
              gridTemplateColumns: `repeat(${TOTAL_BUCKETS}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: TOTAL_BUCKETS }).map((_, idx) => {
              const bucket = session.buckets[idx];
              const band = bucket ? getLoadBand(bucket.avgLoad) : null;
              return (
                <button
                  key={idx}
                  type="button"
                  onMouseEnter={() => setHoveredBucket(idx)}
                  onMouseLeave={() => setHoveredBucket(null)}
                  onClick={() => seekTo(idx * BUCKET_SIZE_SECONDS)}
                  aria-label={`Jump to ${formatTimestamp(
                    idx * BUCKET_SIZE_SECONDS
                  )}`}
                  className="h-full w-full rounded-[2px] transition-transform hover:scale-y-125"
                  style={{
                    backgroundColor: band ? band.color : "#1F2937",
                    opacity: band ? 0.92 : 0.45,
                  }}
                />
              );
            })}
          </div>

          {/* Progress Scrubber Bar */}
          <div
            role="slider"
            aria-label="Lecture progress"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(
                0,
                Math.min(1, (e.clientX - rect.left) / rect.width)
              );
              seekTo(ratio * duration);
            }}
            className="group relative h-2 w-full cursor-pointer rounded-full bg-[#0B0F17]"
          >
            <div
              className="h-full rounded-full bg-[#3B82F6] transition-[width] duration-150"
              style={{ width: `${progressPct}%` }}
            />
            <div
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#3B82F6] shadow transition-transform group-hover:scale-125"
              style={{ left: `${progressPct}%` }}
            />
          </div>

          {/* Custom Controls Row */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlayPause}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#3B82F6] text-white transition hover:bg-blue-500"
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => seekTo(Math.max(0, currentTime - 10), true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#1F2937] bg-[#0B0F17] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
                title="Rewind 10 seconds (+25 behavioral friction)"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>-10s</span>
              </button>

              <span className="ml-1 font-mono text-xs text-slate-300 tabular-nums">
                {formatTimestamp(currentTime)} / {formatTimestamp(duration)}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Playback Speed */}
              <div className="flex items-center rounded-lg border border-[#1F2937] bg-[#0B0F17] p-0.5">
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => handleSpeedChange(rate)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                      playbackRate === rate
                        ? "bg-[#3B82F6] text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>

              {/* Volume */}
              <div className="hidden items-center gap-1.5 sm:flex">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="rounded-lg border border-[#1F2937] bg-[#0B0F17] p-2 text-slate-300 transition hover:text-white"
                  aria-label={isMuted ? "Unmute" : "Mute"}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="h-1 w-16 cursor-pointer accent-[#3B82F6]"
                />
              </div>

              {/* Fullscreen */}
              <button
                type="button"
                onClick={toggleFullscreen}
                className="rounded-lg border border-[#1F2937] bg-[#0B0F17] p-2 text-slate-300 transition hover:text-white"
                aria-label={
                  isFullscreen ? "Exit fullscreen" : "Enter fullscreen"
                }
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Transcript Strip */}
      <div className="rounded-2xl border border-[#1F2937] bg-[#131A26] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-heading text-sm font-semibold text-white">
            Interactive Lecture Transcript
          </h2>
          <span className="text-xs text-slate-400">
            Click any segment to jump • Press{" "}
            <kbd className="rounded border border-[#1F2937] bg-[#0B0F17] px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
              Shift + X
            </kbd>{" "}
            to simulate cognitive overload
          </span>
        </div>
        <div className="grid max-h-48 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {SAMPLE_LECTURE.transcript.map((seg) => {
            const isActive =
              currentTime >= seg.start && currentTime < seg.end;
            return (
              <button
                key={seg.start}
                type="button"
                onClick={() => seekTo(seg.start)}
                className={`rounded-xl border p-3 text-left transition ${
                  isActive
                    ? "border-[#3B82F6]/60 bg-[#3B82F6]/10"
                    : "border-[#1F2937] bg-[#0B0F17]/70 hover:border-slate-700"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#3B82F6]">
                    {formatTimestamp(seg.start)}
                  </span>
                  <span className="truncate text-[10px] font-medium text-slate-400">
                    {seg.conceptTag}
                  </span>
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">
                  {seg.text}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* AI Adaptive Intervention Modal */}
      <InterventionModal
        isOpen={modalOpen}
        isLoading={modalLoading}
        timestamp={interventionTs}
        conceptTag={interventionConcept}
        triggerLoad={interventionTriggerLoad}
        data={interventionData}
        onResume={handleModalResume}
        onRewind15={handleModalRewind15}
      />
    </div>
  );
}
