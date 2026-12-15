import { SAMPLE_LECTURE, getTranscriptSegmentAt } from "./sampleLecture";

export const TELEMETRY_STORAGE_KEY = "neuropace_student_session_v1";
export const BUCKET_SIZE_SECONDS = 5;
export const TOTAL_BUCKETS = Math.ceil(
  SAMPLE_LECTURE.durationSeconds / BUCKET_SIZE_SECONDS
);

export interface BucketTelemetry {
  bucketIndex: number; // 0 .. 47 (5s each)
  startSec: number;
  endSec: number;
  avgLoad: number; // 0..100
  sampleCount: number;
  rewinds: number;
  conceptTag: string;
}

export interface InterventionRecord {
  id: string;
  timestamp: number;
  conceptTag: string;
  triggerLoad: number;
  outcome: "resumed" | "rewound" | "pending";
  createdAt: number;
}

export interface StudentSession {
  sessionId: string;
  studentLabel: string;
  isLiveUser?: boolean;
  calibrated: boolean;
  updatedAt: number;
  buckets: Record<number, BucketTelemetry>;
  interventions: InterventionRecord[];
  totalRewinds: number;
}

/**
 * Deterministic PRNG so the 20 pre-seeded class sessions stay identical
 * across server & client renders without hydration mismatches.
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Baseline cognitive load curve across the 4-minute Backpropagation lecture.
 * Reflects realistic difficulty spikes during Jacobian chain rule, learning rate
 * divergence, and vanishing gradients.
 */
function baseDifficultyCurve(startSec: number): number {
  // 0-50s: intuitive intro (22-36)
  if (startSec < 50) return 24 + (startSec / 50) * 12;
  // 50-75s: gradient descent basics (35-48)
  if (startSec < 75) return 38 + ((startSec - 50) / 25) * 12;
  // 75-95s: learning rate overshoot spike (55-70)
  if (startSec < 95) return 60 + Math.sin(((startSec - 75) / 20) * Math.PI) * 14;
  // 95-110s: computational graph transition (48-58)
  if (startSec < 110) return 52;
  // 110-140s: Peak confusion #1 — Chain Rule & Jacobians (74-88)
  if (startSec < 140)
    return 74 + Math.sin(((startSec - 110) / 30) * Math.PI) * 16;
  // 140-170s: Local gradient gates (46-60)
  if (startSec < 170) return 52 + ((startSec - 140) / 30) * 8;
  // 170-195s: Peak confusion #2 — Vanishing Gradients (68-82)
  if (startSec < 195)
    return 70 + Math.sin(((startSec - 170) / 25) * Math.PI) * 13;
  // 195-225s: Mini-batch SGD & Adam (38-50)
  if (startSec < 225) return 44;
  // 225-240s: Summary (28)
  return 28;
}

const STUDENT_ARCHETYPES = [
  "Alex M.",
  "Priya S.",
  "Marcus T.",
  "Sophia L.",
  "Devon K.",
  "Nadia R.",
  "Liam C.",
  "Hannah W.",
  "Omar Z.",
  "Chloe P.",
  "Ethan B.",
  "Maya G.",
  "Lucas V.",
  "Aria N.",
  "Noah H.",
  "Zoe F.",
  "Caleb D.",
  "Elena K.",
  "Ryan J.",
  "Tara Q.",
];

export const MOCK_CLASS_SESSIONS: StudentSession[] = STUDENT_ARCHETYPES.map(
  (name, idx) => {
    const rand = createSeededRandom(4200 + idx * 137);
    // Individual student baseline offset (-10 to +12)
    const studentOffset = (rand() - 0.45) * 20;
    const buckets: Record<number, BucketTelemetry> = {};
    const interventions: InterventionRecord[] = [];
    let totalRewinds = 0;

    for (let b = 0; b < TOTAL_BUCKETS; b++) {
      const startSec = b * BUCKET_SIZE_SECONDS;
      const endSec = startSec + BUCKET_SIZE_SECONDS;
      const seg = getTranscriptSegmentAt(startSec + 1);
      const rawLoad =
        baseDifficultyCurve(startSec) + studentOffset + (rand() - 0.5) * 16;
      const avgLoad = Math.round(Math.max(8, Math.min(98, rawLoad)));

      const rewinds =
        avgLoad > 74 && rand() > 0.45
          ? 2
          : avgLoad > 60 && rand() > 0.65
          ? 1
          : 0;
      totalRewinds += rewinds;

      buckets[b] = {
        bucketIndex: b,
        startSec,
        endSec,
        avgLoad,
        sampleCount: 3 + Math.floor(rand() * 3),
        rewinds,
        conceptTag: seg.conceptTag,
      };
    }

    // Add realistic triggered interventions at high-load segments
    const candidateTimestamps = [80, 120, 130, 180];
    for (const ts of candidateTimestamps) {
      const bucketIdx = Math.floor(ts / BUCKET_SIZE_SECONDS);
      const bucket = buckets[bucketIdx];
      if (bucket && bucket.avgLoad >= 70 && rand() > 0.25) {
        const resolvedWithoutRewind = rand() > 0.24; // ~76% resolution rate
        interventions.push({
          id: `mock-${idx}-${ts}`,
          timestamp: ts,
          conceptTag: bucket.conceptTag,
          triggerLoad: bucket.avgLoad,
          outcome: resolvedWithoutRewind ? "resumed" : "rewound",
          createdAt: 1734200000000 + idx * 60000 + ts * 1000,
        });
      }
    }

    return {
      sessionId: `student-${idx + 1}`,
      studentLabel: name,
      calibrated: true,
      updatedAt: 1734200000000 + idx * 60000,
      buckets,
      interventions,
      totalRewinds,
    };
  }
);

const SERVER_EMPTY_SESSION: StudentSession = {
  sessionId: "live-student-session",
  studentLabel: "You (Live Session)",
  isLiveUser: true,
  calibrated: false,
  updatedAt: 0,
  buckets: {},
  interventions: [],
  totalRewinds: 0,
};

export function createEmptyLiveSession(): StudentSession {
  return {
    ...SERVER_EMPTY_SESSION,
    buckets: {},
    interventions: [],
  };
}

let cachedSessionSnapshot: StudentSession | null = null;
const sessionListeners = new Set<() => void>();

function notifySessionListeners() {
  sessionListeners.forEach((listener) => listener());
}

export function subscribeLiveSession(listener: () => void): () => void {
  sessionListeners.add(listener);
  if (typeof window !== "undefined") {
    window.addEventListener("storage", listener);
  }
  return () => {
    sessionListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", listener);
    }
  };
}

export function getLiveSessionServerSnapshot(): StudentSession {
  return SERVER_EMPTY_SESSION;
}

export function loadLiveSession(): StudentSession {
  if (typeof window === "undefined") {
    return SERVER_EMPTY_SESSION;
  }
  if (cachedSessionSnapshot) {
    return cachedSessionSnapshot;
  }
  try {
    const raw = window.localStorage.getItem(TELEMETRY_STORAGE_KEY);
    if (!raw) {
      cachedSessionSnapshot = createEmptyLiveSession();
      return cachedSessionSnapshot;
    }
    const parsed = JSON.parse(raw) as StudentSession;
    if (!parsed || typeof parsed !== "object" || !parsed.buckets) {
      cachedSessionSnapshot = createEmptyLiveSession();
      return cachedSessionSnapshot;
    }
    cachedSessionSnapshot = parsed;
    return cachedSessionSnapshot;
  } catch {
    cachedSessionSnapshot = createEmptyLiveSession();
    return cachedSessionSnapshot;
  }
}

export function saveLiveSession(session: StudentSession): void {
  if (typeof window === "undefined") return;
  const nextSession: StudentSession = { ...session, updatedAt: Date.now() };
  cachedSessionSnapshot = nextSession;
  try {
    window.localStorage.setItem(
      TELEMETRY_STORAGE_KEY,
      JSON.stringify(nextSession)
    );
  } catch {
    // Ignore storage quota errors in private browsing modes
  }
  notifySessionListeners();
}

export function clearLiveSession(): void {
  cachedSessionSnapshot = createEmptyLiveSession();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(TELEMETRY_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  notifySessionListeners();
}

export function getTeachingRecommendation(conceptTag: string): string {
  const recommendations: Record<string, string> = {
    "Chain Rule & Jacobians":
      "Walk through a 2x2 scalar numerical example before introducing Jacobian matrix notation.",
    "Vanishing Gradients":
      "Side-by-side plot of sigmoid'(x) vs ReLU'(x) over 10 layers makes exponential decay visual.",
    "Learning Rate Hyperparameter":
      "Show an animated ball rolling across a steep vs flat bowl to contrast oscillation vs slow crawl.",
    "Computational Graph & Chain Rule":
      "Annotate forward values above wires and backward gradients below wires in distinct colors.",
    "Local Gradient Gates":
      "Pause for a 30-second quick check asking students to compute local gradients for x * y.",
  };
  return (
    recommendations[conceptTag] ??
    "Insert a 15-second concrete visual analogy and check understanding before advancing."
  );
}
