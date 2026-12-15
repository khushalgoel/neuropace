"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";
import {
  BUCKET_SIZE_SECONDS,
  MOCK_CLASS_SESSIONS,
  TOTAL_BUCKETS,
  clearLiveSession,
  getLiveSessionServerSnapshot,
  getTeachingRecommendation,
  loadLiveSession,
  subscribeLiveSession,
} from "@/data/mockClassSessions";
import {
  SAMPLE_LECTURE,
  formatTimestamp,
  getTranscriptSegmentAt,
} from "@/data/sampleLecture";
import { getLoadBand } from "./TelemetryHUD";

interface AggregatedBucket {
  bucketIndex: number;
  startSec: number;
  endSec: number;
  conceptTag: string;
  avgLoad: number;
  totalRewinds: number;
  studentCount: number;
}

export function InstructorHeatmap() {
  const liveSession = useSyncExternalStore(
    subscribeLiveSession,
    loadLiveSession,
    getLiveSessionServerSnapshot
  );
  const [hoveredBucket, setHoveredBucket] = useState<AggregatedBucket | null>(
    null
  );

  const hasLiveData =
    Object.keys(liveSession.buckets).length > 0 ||
    liveSession.interventions.length > 0;

  const sessions = useMemo(() => {
    return hasLiveData
      ? [...MOCK_CLASS_SESSIONS, liveSession]
      : MOCK_CLASS_SESSIONS;
  }, [hasLiveData, liveSession]);

  const analytics = useMemo(() => {
    const aggregatedBuckets: AggregatedBucket[] = [];

    for (let b = 0; b < TOTAL_BUCKETS; b++) {
      const startSec = b * BUCKET_SIZE_SECONDS;
      const endSec = startSec + BUCKET_SIZE_SECONDS;
      const seg = getTranscriptSegmentAt(startSec + 1);

      let loadSum = 0;
      let count = 0;
      let rewinds = 0;

      for (const s of sessions) {
        const bucket = s.buckets[b];
        if (bucket) {
          loadSum += bucket.avgLoad;
          count += 1;
          rewinds += bucket.rewinds;
        }
      }

      aggregatedBuckets.push({
        bucketIndex: b,
        startSec,
        endSec,
        conceptTag: seg.conceptTag,
        avgLoad: count > 0 ? Math.round(loadSum / count) : 0,
        totalRewinds: rewinds,
        studentCount: count,
      });
    }

    const activeBuckets = aggregatedBuckets.filter((b) => b.studentCount > 0);
    const overallAvgLoad =
      activeBuckets.length > 0
        ? Math.round(
            activeBuckets.reduce((acc, b) => acc + b.avgLoad, 0) /
              activeBuckets.length
          )
        : 0;

    const peakBucket =
      activeBuckets.reduce<AggregatedBucket | null>((best, curr) => {
        if (!best || curr.avgLoad > best.avgLoad) return curr;
        return best;
      }, null) ?? aggregatedBuckets[0];

    const allInterventions = sessions.flatMap((s) => s.interventions);
    const resolvedInterventions = allInterventions.filter(
      (i) => i.outcome === "resumed" || i.outcome === "rewound"
    );
    const resumedCount = resolvedInterventions.filter(
      (i) => i.outcome === "resumed"
    ).length;
    const resolutionRate =
      resolvedInterventions.length > 0
        ? Math.round((resumedCount / resolvedInterventions.length) * 100)
        : 0;

    // Top 5 highest-friction drop-off timestamps
    const topDropOffs = [...activeBuckets]
      .sort((a, b) => {
        const scoreA = a.avgLoad + a.totalRewinds * 1.5;
        const scoreB = b.avgLoad + b.totalRewinds * 1.5;
        return scoreB - scoreA;
      })
      .slice(0, 5);

    return {
      totalStudents: sessions.length,
      overallAvgLoad,
      peakBucket,
      resolutionRate,
      totalInterventions: resolvedInterventions.length,
      aggregatedBuckets,
      topDropOffs,
    };
  }, [sessions]);

  const handleResetLiveSession = () => {
    clearLiveSession();
  };

  const avgBand = getLoadBand(analytics.overallAvgLoad);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#3B82F6]/15 px-2 py-0.5 text-[11px] font-semibold text-[#3B82F6]">
              {SAMPLE_LECTURE.course}
            </span>
            {hasLiveData && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#10B981]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                Live Session Merged
              </span>
            )}
          </div>
          <h1 className="mt-1 font-heading text-xl font-semibold text-white sm:text-2xl">
            Instructor Cognitive Load Analytics
          </h1>
          <p className="text-xs text-slate-400 sm:text-sm">
            {SAMPLE_LECTURE.title} • {SAMPLE_LECTURE.instructor}
          </p>
        </div>

        {hasLiveData && (
          <button
            type="button"
            onClick={handleResetLiveSession}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#131A26] px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reset Live Student Session</span>
          </button>
        )}
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          icon={<Users className="h-5 w-5 text-[#3B82F6]" />}
          label="Total Students Analyzed"
          value={`${analytics.totalStudents}`}
          subtext={
            hasLiveData
              ? "20 cohort baseline + your live session"
              : "20 cohort baseline sessions"
          }
        />
        <KpiCard
          icon={<Flame className="h-5 w-5" style={{ color: avgBand.color }} />}
          label="Average Confusion Score"
          value={`${analytics.overallAvgLoad} / 100`}
          subtext={`Class status: ${avgBand.label}`}
          valueColor={avgBand.color}
        />
        <KpiCard
          icon={<Clock className="h-5 w-5 text-[#EF4444]" />}
          label="Most Confusing Timestamp"
          value={formatTimestamp(analytics.peakBucket.startSec)}
          subtext={`${analytics.peakBucket.conceptTag} (${analytics.peakBucket.avgLoad}/100)`}
        />
        <KpiCard
          icon={<CheckCircle2 className="h-5 w-5 text-[#10B981]" />}
          label="Intervention Resolution Rate"
          value={`${analytics.resolutionRate}%`}
          subtext={`Resumed without rewind (${analytics.totalInterventions} triggers)`}
          valueColor="#10B981"
        />
      </div>

      {/* Aggregate Class Confusion Heatmap */}
      <section className="rounded-2xl border border-[#1F2937] bg-[#131A26] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-semibold text-white">
              Aggregate Class Confusion Heatmap
            </h2>
            <p className="text-xs text-slate-400">
              5-second lecture buckets averaged across {analytics.totalStudents}{" "}
              students. Peak overload spikes (&gt;70) are flagged above bars.
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" /> 0–40
              Focused
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" /> 41–70
              Straining
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" /> 71–100
              Overloaded
            </span>
          </div>
        </div>

        {/* Hover Readout Bar */}
        <div className="mb-3 flex min-h-9 items-center justify-between rounded-lg border border-[#1F2937] bg-[#0B0F17] px-3.5 py-2 text-xs">
          {hoveredBucket ? (
            <div className="flex flex-wrap items-center gap-3 text-slate-200">
              <span className="font-mono font-semibold text-[#3B82F6]">
                {formatTimestamp(hoveredBucket.startSec)} –{" "}
                {formatTimestamp(hoveredBucket.endSec)}
              </span>
              <span className="text-slate-500">•</span>
              <span className="font-medium">{hoveredBucket.conceptTag}</span>
              <span className="text-slate-500">•</span>
              <span>
                Avg Load:{" "}
                <strong
                  style={{ color: getLoadBand(hoveredBucket.avgLoad).color }}
                >
                  {hoveredBucket.avgLoad}/100
                </strong>
              </span>
              <span className="text-slate-500">•</span>
              <span>Rewinds: {hoveredBucket.totalRewinds}</span>
            </div>
          ) : (
            <span className="text-slate-500">
              Hover any timeline bar below to inspect timestamp friction and
              rewind counts
            </span>
          )}
        </div>

        {/* Timeline Histogram */}
        <div className="relative rounded-xl border border-[#1F2937] bg-[#0B0F17] p-4">
          {/* Threshold dashed line at 70 */}
          <div
            className="pointer-events-none absolute inset-x-4 border-t border-dashed border-[#EF4444]/40"
            style={{ top: "34%" }}
          >
            <span className="absolute -top-4 right-0 text-[10px] font-medium text-[#EF4444]/80">
              Overload Threshold (70)
            </span>
          </div>

          <div
            className="grid h-44 items-end gap-1 pt-4"
            style={{
              gridTemplateColumns: `repeat(${TOTAL_BUCKETS}, minmax(0, 1fr))`,
            }}
          >
            {analytics.aggregatedBuckets.map((bucket) => {
              const band = getLoadBand(bucket.avgLoad);
              const isPeakSpike = bucket.avgLoad > 70;
              return (
                <div
                  key={bucket.bucketIndex}
                  onMouseEnter={() => setHoveredBucket(bucket)}
                  onMouseLeave={() => setHoveredBucket(null)}
                  className="group flex h-full flex-col items-center justify-end"
                >
                  {isPeakSpike && (
                    <span className="mb-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#EF4444]" />
                  )}
                  <div
                    className="w-full cursor-pointer rounded-t-sm transition-all duration-150 group-hover:brightness-125"
                    style={{
                      height: `${Math.max(8, bucket.avgLoad)}%`,
                      backgroundColor: band.color,
                      opacity: hoveredBucket?.bucketIndex === bucket.bucketIndex ? 1 : 0.85,
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* X-axis timestamps */}
          <div className="mt-2 flex items-center justify-between border-t border-[#1F2937] pt-2 font-mono text-[11px] text-slate-500">
            <span>0:00</span>
            <span>0:40</span>
            <span>1:20</span>
            <span>2:00</span>
            <span>2:40</span>
            <span>3:20</span>
            <span>4:00</span>
          </div>
        </div>
      </section>

      {/* Top Drop-Off Timestamps Table */}
      <section className="rounded-2xl border border-[#1F2937] bg-[#131A26] p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <AlertTriangle className="h-5 w-5 text-[#F59E0B]" />
          <div>
            <h2 className="font-heading text-base font-semibold text-white">
              Top Drop-Off & High-Friction Timestamps
            </h2>
            <p className="text-xs text-slate-400">
              Ranked segments with highest combined cognitive load and student
              rewinds
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#1F2937] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="pb-3 pr-4">Timestamp</th>
                <th className="pb-3 pr-4">Concept Tag</th>
                <th className="pb-3 pr-4">Avg Load Score</th>
                <th className="pb-3 pr-4">Rewind Count</th>
                <th className="pb-3">AI-Recommended Teaching Fix</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937]">
              {analytics.topDropOffs.map((row) => {
                const band = getLoadBand(row.avgLoad);
                return (
                  <tr
                    key={row.bucketIndex}
                    className="transition hover:bg-[#0B0F17]/60"
                  >
                    <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-[#3B82F6]">
                      {formatTimestamp(row.startSec)} –{" "}
                      {formatTimestamp(row.endSec)}
                    </td>
                    <td className="py-3.5 pr-4 text-xs font-medium text-white">
                      {row.conceptTag}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${band.badgeClass}`}
                      >
                        {row.avgLoad} / 100
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-xs text-slate-300 tabular-nums">
                      {row.totalRewinds} rewinds
                    </td>
                    <td className="py-3.5 text-xs leading-relaxed text-slate-300">
                      <span className="inline-flex items-start gap-1.5">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                        <span>{getTeachingRecommendation(row.conceptTag)}</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  subtext,
  valueColor,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  subtext: string;
  valueColor?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#1F2937] bg-[#131A26] p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1F2937] bg-[#0B0F17]">
          {icon}
        </div>
      </div>
      <div
        className="mt-3 font-heading text-2xl font-bold tracking-tight text-white tabular-nums"
        style={valueColor ? { color: valueColor } : undefined}
      >
        {value}
      </div>
      <p className="mt-1 text-xs text-slate-400">{subtext}</p>
    </div>
  );
}
