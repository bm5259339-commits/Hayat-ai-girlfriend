import { BatteryCharging, Leaf, Zap } from "lucide-react";

interface BatteryHealthWidgetProps {
  battery: number;
  powerSaving: boolean;
  brightness: number;
  bluetooth: boolean;
  onTogglePowerSaving: () => void;
  onBatteryChange: (level: number) => void;
}

function formatEstimatedRemaining(battery: number, powerSaving: boolean): string {
  const hoursFloat = battery * (powerSaving ? 0.22 : 0.15);
  const hours = Math.floor(hoursFloat);
  const minutes = Math.round((hoursFloat - hours) * 60);
  if (minutes === 60) {
    return `${hours + 1}h 0m`;
  }
  return `${hours}h ${minutes}m`;
}

export function BatteryHealthWidget({
  battery,
  powerSaving,
  brightness,
  bluetooth,
  onTogglePowerSaving,
  onBatteryChange,
}: BatteryHealthWidgetProps) {
  const clampedBattery = Math.max(0, Math.min(100, battery));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clampedBattery / 100);

  const ringColor = powerSaving
    ? "#34d399"
    : clampedBattery <= 20
    ? "#fb7185"
    : clampedBattery <= 45
    ? "#fbbf24"
    : "#22d3ee";

  const healthCondition = clampedBattery <= 15 ? "Critical" : powerSaving ? "Optimized" : "Good";
  const remainingTime = formatEstimatedRemaining(clampedBattery, powerSaving);

  return (
    <div
      aria-label="Battery Health widget"
      className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BatteryCharging
              className={`w-4 h-4 shrink-0 transition-colors ${
                powerSaving ? "text-emerald-400" : "text-cyan-400"
              }`}
            />
            <h2 className="text-base font-semibold text-slate-100 font-display">
              Battery Health
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {healthCondition} · 4,850 mAh Li-Po · ~{remainingTime} left
          </p>
        </div>

        <button
          type="button"
          onClick={onTogglePowerSaving}
          aria-pressed={powerSaving}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
            powerSaving
              ? "bg-emerald-400/15 border-emerald-400/45 text-emerald-200 hover:bg-emerald-400/25"
              : "bg-cyan-400 border-cyan-400 text-[#090D14] hover:bg-cyan-300"
          }`}
        >
          {powerSaving ? <Leaf className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
          <span>{powerSaving ? "Optimized" : "Optimize"}</span>
        </button>
      </div>

      {/* Circular Chart + Power Profile Details */}
      <div className="flex items-center gap-5 pt-1">
        <div className="relative w-[132px] h-[132px] shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 132 132"
            className="w-[132px] h-[132px] -rotate-90"
            role="img"
            aria-label={`Battery charge level ${clampedBattery}%`}
          >
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke="rgba(255, 255, 255, 0.08)"
              strokeWidth="10"
            />
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-2xl font-bold text-slate-50 font-display tabular-nums leading-none">
              {clampedBattery}%
            </span>
            <span
              className={`mt-1 text-[11px] font-medium ${
                powerSaving ? "text-emerald-300" : "text-slate-400"
              }`}
            >
              {powerSaving ? "Power Saver" : "Standard"}
            </span>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-3">
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="text-slate-400">Power Mode</span>
              <span
                className={`font-medium tabular-nums ${
                  powerSaving ? "text-emerald-300" : "text-slate-200"
                }`}
              >
                {powerSaving ? "Power Saving Active" : "Balanced"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="text-slate-400">Display Cap</span>
              <span className="font-mono tabular-nums text-slate-200">{brightness}%</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="text-slate-400">Bluetooth Scan</span>
              <span className="font-mono text-slate-200">
                {bluetooth ? "Active" : "Paused"}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
              <label htmlFor="hayat-battery-slider">Simulate Charge</label>
              <span className="font-mono tabular-nums text-slate-300">{clampedBattery}%</span>
            </div>
            <input
              id="hayat-battery-slider"
              type="range"
              min={5}
              max={100}
              value={clampedBattery}
              onChange={(e) => onBatteryChange(Number(e.target.value))}
              aria-label="Simulate battery charge percentage"
              className={`w-full cursor-pointer ${
                powerSaving ? "accent-emerald-400" : "accent-cyan-400"
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
