import { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import type { EmotionCue, MemoryEntry } from "../types/hayat";

interface WeeklyEmotionTrendChartProps {
  entries: MemoryEntry[];
  activeEmotionFilter: "all" | EmotionCue;
  onSelectEmotion: (emotion: EmotionCue) => void;
}

const ALL_EMOTIONS: EmotionCue[] = [
  "warm",
  "joyful",
  "grateful",
  "calm",
  "reflective",
  "neutral",
  "excited",
  "energized",
  "curious",
  "stressed",
];

const EMOTION_COLOR_MAP: Record<EmotionCue, string> = {
  warm: "#FB923C",
  joyful: "#FACC15",
  grateful: "#F59E0B",
  calm: "#22D3EE",
  reflective: "#38BDF8",
  neutral: "#94A3B8",
  excited: "#C084FC",
  energized: "#A78BFA",
  curious: "#34D399",
  stressed: "#F87171",
};

interface DayBucket {
  dateKey: string;
  axisLabel: string;
  fullLabel: string;
  total: number;
  counts: Record<EmotionCue, number>;
}

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createEmptyCounts(): Record<EmotionCue, number> {
  return {
    warm: 0,
    joyful: 0,
    calm: 0,
    excited: 0,
    energized: 0,
    reflective: 0,
    stressed: 0,
    grateful: 0,
    curious: 0,
    neutral: 0,
  };
}

export function WeeklyEmotionTrendChart({
  entries,
  activeEmotionFilter,
  onSelectEmotion,
}: WeeklyEmotionTrendChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [chartWidth, setChartWidth] = useState(560);
  const [hoveredDayKey, setHoveredDayKey] = useState<string | null>(null);

  const { buckets, activeEmotions, emotionTotals, totalSevenDays, dominantEmotion } =
    useMemo(() => {
      const now = new Date();
      const dayList: DayBucket[] = [];
      const bucketMap = new Map<string, DayBucket>();

      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
        const dateKey = toLocalDateKey(d);
        const axisLabel =
          offset === 0
            ? "Today"
            : d.toLocaleDateString("en-US", { weekday: "short" });
        const fullLabel = d.toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        });

        const bucket: DayBucket = {
          dateKey,
          axisLabel,
          fullLabel,
          total: 0,
          counts: createEmptyCounts(),
        };
        dayList.push(bucket);
        bucketMap.set(dateKey, bucket);
      }

      const totals = createEmptyCounts();
      let grandTotal = 0;

      for (const entry of entries) {
        const parsed = new Date(entry.timestamp);
        if (Number.isNaN(parsed.getTime())) continue;
        const bucket = bucketMap.get(toLocalDateKey(parsed));
        if (!bucket) continue;
        const emotion = entry.emotion in bucket.counts ? entry.emotion : "neutral";
        bucket.counts[emotion] += 1;
        bucket.total += 1;
        totals[emotion] += 1;
        grandTotal += 1;
      }

      const present = ALL_EMOTIONS.filter((emo) => totals[emo] > 0);
      const emotionsToDisplay =
        present.length > 0 ? present : (["warm", "calm", "excited", "stressed"] as EmotionCue[]);

      let topEmotion: EmotionCue | null = null;
      let topCount = 0;
      for (const emo of present) {
        if (totals[emo] > topCount) {
          topCount = totals[emo];
          topEmotion = emo;
        }
      }

      return {
        buckets: dayList,
        activeEmotions: emotionsToDisplay,
        emotionTotals: totals,
        totalSevenDays: grandTotal,
        dominantEmotion: topEmotion,
      };
    }, [entries]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.max(280, Math.floor(el.clientWidth));
      setChartWidth(next);
    };

    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const height = 210;
    const margin = { top: 14, right: 14, bottom: 26, left: 28 };
    const innerWidth = Math.max(120, chartWidth - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();
    svg.attr("viewBox", `0 0 ${chartWidth} ${height}`);

    const root = svg
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const xScale = d3
      .scaleBand<string>()
      .domain(buckets.map((b) => b.dateKey))
      .range([0, innerWidth])
      .padding(0.36);

    const maxDaily = d3.max(buckets, (b) => b.total) ?? 0;
    const yMax = Math.max(3, maxDaily);

    const yScale = d3
      .scaleLinear()
      .domain([0, yMax])
      .nice()
      .range([innerHeight, 0]);

    const yTicks = yScale.ticks(Math.min(5, yMax)).filter((t) => Number.isInteger(t));

    // Horizontal dashed gridlines
    root
      .append("g")
      .attr("class", "grid-lines")
      .call(
        d3
          .axisLeft(yScale)
          .tickValues(yTicks)
          .tickSize(-innerWidth)
          .tickFormat(() => "")
      )
      .call((g) => g.select(".domain").remove())
      .call((g) =>
        g
          .selectAll("line")
          .attr("stroke", "rgba(255, 255, 255, 0.06)")
          .attr("stroke-dasharray", "3,3")
      );

    // Y axis
    root
      .append("g")
      .call(
        d3
          .axisLeft(yScale)
          .tickValues(yTicks)
          .tickFormat(d3.format("d"))
          .tickSize(0)
          .tickPadding(8)
      )
      .call((g) => g.select(".domain").remove())
      .call((g) =>
        g
          .selectAll("text")
          .attr("fill", "#94A3B8")
          .attr("font-size", "11px")
          .attr("font-family", "JetBrains Mono, monospace")
      );

    // X axis
    const labelMap = new Map(buckets.map((b) => [b.dateKey, b.axisLabel]));
    root
      .append("g")
      .attr("transform", `translate(0,${innerHeight})`)
      .call(
        d3
          .axisBottom(xScale)
          .tickFormat((key) => labelMap.get(key) ?? key)
          .tickSize(0)
          .tickPadding(10)
      )
      .call((g) => g.select(".domain").attr("stroke", "rgba(255, 255, 255, 0.08)"))
      .call((g) =>
        g
          .selectAll("text")
          .attr("fill", (d) => (d === buckets[buckets.length - 1]?.dateKey ? "#E2E8F0" : "#94A3B8"))
          .attr("font-size", "11px")
          .attr("font-family", "Plus Jakarta Sans, sans-serif")
      );

    // Stacked emotion bars
    type StackRow = { dateKey: string } & Record<EmotionCue, number>;
    const stackRows: StackRow[] = buckets.map((b) => ({
      dateKey: b.dateKey,
      ...b.counts,
    }));

    const stackGenerator = d3
      .stack<StackRow, EmotionCue>()
      .keys(activeEmotions);

    const stackedSeries = stackGenerator(stackRows);

    const barsGroup = root.append("g").attr("class", "emotion-bars");
    barsGroup
      .selectAll("g.emotion-layer")
      .data(stackedSeries)
      .join("g")
      .attr("class", "emotion-layer")
      .attr("fill", (layer) => EMOTION_COLOR_MAP[layer.key])
      .attr("fill-opacity", (layer) =>
        activeEmotionFilter === "all" || activeEmotionFilter === layer.key ? 0.88 : 0.2
      )
      .selectAll("rect")
      .data((layer) => layer)
      .join("rect")
      .attr("x", (d) => xScale(d.data.dateKey) ?? 0)
      .attr("width", xScale.bandwidth())
      .attr("y", (d) => yScale(d[1]))
      .attr("height", (d) => Math.max(0, yScale(d[0]) - yScale(d[1])))
      .attr("rx", 2.5);

    // Smooth total trend line across the 7 days
    const lineGenerator = d3
      .line<DayBucket>()
      .x((b) => (xScale(b.dateKey) ?? 0) + xScale.bandwidth() / 2)
      .y((b) => yScale(b.total))
      .curve(d3.curveMonotoneX);

    root
      .append("path")
      .datum(buckets)
      .attr("fill", "none")
      .attr("stroke", "rgba(226, 232, 240, 0.55)")
      .attr("stroke-width", 1.75)
      .attr("d", lineGenerator);

    root
      .selectAll("circle.trend-dot")
      .data(buckets.filter((b) => b.total > 0))
      .join("circle")
      .attr("class", "trend-dot")
      .attr("cx", (b) => (xScale(b.dateKey) ?? 0) + xScale.bandwidth() / 2)
      .attr("cy", (b) => yScale(b.total))
      .attr("r", 3)
      .attr("fill", "#F8FAFC")
      .attr("stroke", "#0B0F17")
      .attr("stroke-width", 1.5);

    // Interactive hover column overlays
    root
      .selectAll("rect.hover-col")
      .data(buckets)
      .join("rect")
      .attr("class", "hover-col")
      .attr("x", (b) => (xScale(b.dateKey) ?? 0) - 4)
      .attr("y", 0)
      .attr("width", xScale.bandwidth() + 8)
      .attr("height", innerHeight)
      .attr("fill", (b) =>
        hoveredDayKey === b.dateKey ? "rgba(255, 255, 255, 0.04)" : "transparent"
      )
      .style("cursor", "pointer")
      .on("mouseenter", (_event, b) => setHoveredDayKey(b.dateKey))
      .on("mouseleave", () => setHoveredDayKey(null));
  }, [buckets, activeEmotions, activeEmotionFilter, chartWidth, hoveredDayKey]);

  const hoveredBucket = useMemo(
    () => buckets.find((b) => b.dateKey === hoveredDayKey) ?? null,
    [buckets, hoveredDayKey]
  );

  return (
    <div className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 font-display">
            Weekly Emotion Trend
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            Last 7 days · {totalSevenDays} stored{" "}
            {totalSevenDays === 1 ? "memory" : "memories"}
            {dominantEmotion ? ` · Top mood ${dominantEmotion}` : ""}
          </p>
        </div>

        {hoveredBucket && (
          <div className="text-right text-xs tabular-nums">
            <p className="font-medium text-slate-100">
              {hoveredBucket.fullLabel} · {hoveredBucket.total}{" "}
              {hoveredBucket.total === 1 ? "entry" : "entries"}
            </p>
            <p className="text-slate-400 capitalize">
              {hoveredBucket.total === 0
                ? "No memories logged"
                : activeEmotions
                    .filter((emo) => hoveredBucket.counts[emo] > 0)
                    .map((emo) => `${emo} (${hoveredBucket.counts[emo]})`)
                    .join(" · ")}
            </p>
          </div>
        )}
      </div>

      {/* Responsive D3 Chart Canvas */}
      <div ref={containerRef} className="w-full overflow-hidden">
        <svg
          ref={svgRef}
          className="w-full h-[210px] block"
          role="img"
          aria-label="D3 stacked bar and trend chart showing detected emotion frequency over the last 7 days"
        />
      </div>

      {/* Emotion Frequency Legend & Filter Controls */}
      <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-x-4 gap-y-2">
        {activeEmotions.map((emo) => {
          const isSelected = activeEmotionFilter === emo;
          return (
            <button
              key={emo}
              type="button"
              onClick={() => onSelectEmotion(emo)}
              aria-pressed={isSelected}
              className={`min-h-[32px] px-1.5 py-1 rounded-md flex items-center gap-1.5 text-xs capitalize transition-opacity whitespace-nowrap shrink-0 ${
                activeEmotionFilter === "all" || isSelected
                  ? "text-slate-200 opacity-100"
                  : "text-slate-500 opacity-55 hover:opacity-90"
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: EMOTION_COLOR_MAP[emo] }}
                aria-hidden="true"
              />
              <span>{emo}</span>
              <span className="font-mono tabular-nums text-slate-400">
                {emotionTotals[emo]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
