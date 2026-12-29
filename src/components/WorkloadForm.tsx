"use client";

import { useState } from "react";
import {
  AlertCircle,
  Loader2,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { WORKLOAD_TEMPLATES } from "@/lib/templates";
import { formatHour } from "@/lib/format";
import type { PreferredVmSize, WorkloadInput } from "@/lib/types";

interface Props {
  workload: WorkloadInput;
  onChange: (next: WorkloadInput) => void;
  validationErrors?: Record<string, string>;
}

export function WorkloadForm({ workload, onChange, validationErrors = {} }: Props) {
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [showHourlyInputs, setShowHourlyInputs] = useState(false);

  const updateField = <K extends keyof WorkloadInput>(
    key: K,
    value: WorkloadInput[K]
  ) => {
    onChange({ ...workload, [key]: value });
  };

  const updateHour = (hour: number, raw: string) => {
    const num = Number(raw);
    const sanitized = Number.isFinite(num) ? Math.max(0, Math.min(100_000, num)) : 0;
    const nextCurve = [...workload.trafficCurve];
    nextCurve[hour] = sanitized;
    updateField("trafficCurve", nextCurve);
  };

  const scaleCurve = (factor: number) => {
    const nextCurve = workload.trafficCurve.map((v) =>
      Math.max(1, Math.min(100_000, Math.round(v * factor)))
    );
    updateField("trafficCurve", nextCurve);
  };

  const handleAiFill = async () => {
    if (aiPrompt.trim().length < 10) {
      setAiStatus({
        type: "error",
        text: "Describe your app in at least 10 characters (e.g., users, peaks, storage, campus rule).",
      });
      return;
    }

    setAiLoading(true);
    setAiStatus(null);
    try {
      const res = await fetch("/api/ai-parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiStatus({
          type: "error",
          text: data.error || "Could not parse workload description.",
        });
        return;
      }
      onChange(data.workload);
      setAiStatus({
        type: "success",
        text: `${data.explanation}`,
      });
    } catch {
      setAiStatus({
        type: "error",
        text: "Network error calling /api/ai-parse. Please try again.",
      });
    } finally {
      setAiLoading(false);
    }
  };

  const previewData = workload.trafficCurve.map((rps, hour) => ({
    hour: formatHour(hour),
    rps,
  }));

  return (
    <div className="space-y-5">
      {/* AI Natural Language Bonus Box */}
      <div className="cw-card p-4 sm:p-5 bg-gradient-to-br from-indigo-50/80 via-white to-blue-50/60 border-indigo-200/80">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700">
            <Sparkles className="w-3.5 h-3.5" />
            AI Bonus · Describe in Plain English
          </div>
          <span className="text-[10px] font-medium text-indigo-600 bg-indigo-100/80 px-2 py-0.5 rounded-full">
            Free Hugging Face + Fallback
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAiFill();
              }
            }}
            placeholder='e.g. "College exam portal for 3000 students, 500 GB storage, 600 req/s peak, data must stay on campus"'
            className="flex-1 rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
          <button
            type="button"
            onClick={handleAiFill}
            disabled={aiLoading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-sm font-semibold shadow-sm transition-colors shrink-0"
          >
            {aiLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Wand2 className="w-4 h-4" />
            )}
            Auto-Fill Form
          </button>
        </div>
        {aiStatus && (
          <p
            className={`mt-2 text-xs font-medium ${
              aiStatus.type === "success" ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {aiStatus.text}
          </p>
        )}
      </div>

      {/* Main Workload Card */}
      <div className="cw-card p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">1. Workload Profile</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Start from a realistic template or customize every input below. Costs recalculate live.
          </p>
        </div>

        {/* Preset templates */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2">
            Quick Templates
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            {WORKLOAD_TEMPLATES.map((tpl) => {
              const isSelected = workload.name === tpl.workload.name;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onChange({ ...tpl.workload, trafficCurve: [...tpl.workload.trafficCurve] })}
                  className={`text-left rounded-xl border px-3 py-2.5 transition-all ${
                    isSelected
                      ? "border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/20"
                      : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{tpl.name}</span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {tpl.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                    {tpl.tagline}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scenario Name & Description */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="cw-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Scenario Name
            </label>
            <input
              id="cw-name"
              type="text"
              value={workload.name}
              onChange={(e) => updateField("name", e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600"
              placeholder="e.g. CampusBites Food Delivery"
            />
            {validationErrors.name && (
              <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {validationErrors.name}
              </p>
            )}
          </div>

          {/* Numeric Inputs Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-3">
            <div>
              <label htmlFor="cw-users" className="block text-xs font-semibold text-slate-700 mb-1">
                Users
              </label>
              <input
                id="cw-users"
                type="number"
                min={1}
                step={1}
                value={workload.users}
                onChange={(e) =>
                  updateField("users", Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600"
              />
              {validationErrors.users && (
                <p className="mt-1 text-[11px] text-rose-600">{validationErrors.users}</p>
              )}
            </div>

            <div>
              <label htmlFor="cw-storage" className="block text-xs font-semibold text-slate-700 mb-1">
                Storage (GB)
              </label>
              <input
                id="cw-storage"
                type="number"
                min={0}
                step={10}
                value={workload.storageGb}
                onChange={(e) =>
                  updateField("storageGb", Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600"
              />
              <span className="text-[10px] text-slate-400">₹2 / GB-month</span>
            </div>

            <div>
              <label htmlFor="cw-egress" className="block text-xs font-semibold text-slate-700 mb-1">
                Data-Out (GB)
              </label>
              <input
                id="cw-egress"
                type="number"
                min={0}
                step={10}
                value={workload.dataOutGb}
                onChange={(e) =>
                  updateField("dataOutGb", Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600"
              />
              <span className="text-[10px] text-slate-400">₹5 / GB</span>
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2 pt-2">
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={workload.needsOsControl}
                onChange={(e) => updateField("needsOsControl", e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs leading-snug">
                <strong className="text-slate-900 block">OS-level control needed</strong>
                <span className="text-slate-500">
                  Custom kernels, daemons, firewall, or root VM access (drives IaaS).
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={workload.dataOnCampus}
                onChange={(e) => updateField("dataOnCampus", e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs leading-snug">
                <strong className="text-slate-900 block">Data must stay on campus</strong>
                <span className="text-slate-500">
                  Institutional residency requirement (drives Private or Hybrid).
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={Boolean(workload.sharedCommunityWorkload)}
                onChange={(e) =>
                  updateField("sharedCommunityWorkload", e.target.checked)
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs leading-snug">
                <strong className="text-slate-900 block">
                  Shared multi-college consortium
                </strong>
                <span className="text-slate-500">
                  Optional: operated jointly across colleges (drives Community cloud).
                </span>
              </span>
            </label>
          </div>

          {/* Preferred IaaS VM Size */}
          <div className="pt-1">
            <label
              htmlFor="cw-vmsize"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              IaaS VM Size Comparison Basis
            </label>
            <select
              id="cw-vmsize"
              value={workload.preferredVmSize || "auto"}
              onChange={(e) =>
                updateField("preferredVmSize", e.target.value as PreferredVmSize)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600"
            >
              <option value="auto">Auto (Pick Cheapest VM Size)</option>
              <option value="iaas-small">IaaS VM Small (₹4/hr · 100 req/s)</option>
              <option value="iaas-medium">IaaS VM Medium (₹8/hr · 200 req/s)</option>
              <option value="iaas-large">IaaS VM Large (₹16/hr · 400 req/s)</option>
            </select>
          </div>
        </div>

        {/* 24-Hour Traffic Curve Editor */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                24-Hour Traffic Curve (req/s)
              </h3>
              <p className="text-[11px] text-slate-500">
                Peak {Math.max(...workload.trafficCurve)} req/s · Avg{" "}
                {Math.round(
                  workload.trafficCurve.reduce((a, b) => a + b, 0) / 24
                )}{" "}
                req/s
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scaleCurve(0.75)}
                className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                title="Scale all 24 hours by 0.75x"
              >
                -25%
              </button>
              <button
                type="button"
                onClick={() => scaleCurve(1.5)}
                className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                title="Scale all 24 hours by 1.5x"
              >
                +50%
              </button>
              <button
                type="button"
                onClick={() => setShowHourlyInputs((v) => !v)}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
              >
                {showHourlyInputs ? "Hide 24 Inputs" : "Edit 24 Hours"}
              </button>
            </div>
          </div>

          <div className="h-[130px] w-full rounded-xl border border-slate-200 bg-slate-50/60 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={previewData} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="cwTrafficFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 9, fill: "#64748b" }}
                  interval={5}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false} />
                <Tooltip
                  formatter={(v: unknown) => [`${v} req/s`, "Traffic"]}
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "11px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="rps"
                  stroke="#1d4ed8"
                  strokeWidth={2}
                  fill="url(#cwTrafficFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {showHourlyInputs && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-64 overflow-y-auto pr-1">
              {workload.trafficCurve.map((val, hour) => (
                <div key={hour} className="space-y-0.5">
                  <label
                    htmlFor={`cw-hr-${hour}`}
                    className="block text-[10px] font-mono text-slate-500 text-center"
                  >
                    {String(hour).padStart(2, "0")}:00
                  </label>
                  <input
                    id={`cw-hr-${hour}`}
                    type="number"
                    min={0}
                    max={100000}
                    value={val}
                    onChange={(e) => updateHour(hour, e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-xs text-center tabular-nums text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
