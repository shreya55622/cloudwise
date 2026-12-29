"use client";

import { useState } from "react";
import {
  ComposedChart,
  Area,
  Line,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceDot,
} from "recharts";
import { AlertTriangle, CheckCircle2, Gauge, PiggyBank, Zap } from "lucide-react";
import type { EstimateResponse } from "@/lib/types";
import type { IaasVmSizeId } from "@/config/cloudwise.config";
import { formatInr, formatPercent } from "@/lib/format";

interface Props {
  estimate: EstimateResponse;
}

const TARGET_OPTIONS: Array<{ id: IaasVmSizeId | "paas"; label: string }> = [
  { id: "iaas-small", label: "VM Small (100 req/s)" },
  { id: "iaas-medium", label: "VM Medium (200 req/s)" },
  { id: "iaas-large", label: "VM Large (400 req/s)" },
  { id: "paas", label: "PaaS (150 req/s)" },
];

export function ElasticitySimulator({ estimate }: Props) {
  const defaultTarget = estimate.elasticity.targetId;
  const [selectedTarget, setSelectedTarget] = useState<IaasVmSizeId | "paas">(
    defaultTarget
  );

  const sim = estimate.elasticityByTarget[selectedTarget] ?? estimate.elasticity;

  const chartData = sim.hourly.map((pt) => ({
    hourLabel: pt.hourLabel,
    rps: pt.rps,
    "Fixed Peak Provisioning": pt.fixedPeakInstances,
    "Needed (Ideal Elastic)": pt.neededInstances,
    "Active (1h Scale-Up Delay)": pt.activeInstances,
    isSlaBreach: pt.isSlaBreach,
    isHardOverload: pt.isHardOverload,
    activeUtilisationPct: pt.activeUtilisationPct,
  }));

  const breachPoints = chartData.filter((pt) => pt.isSlaBreach);

  return (
    <div className="cw-card p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            24-Hour Elasticity & Scale-Up Delay Simulator
          </h2>
          <p className="text-sm text-slate-500">
            Target {Math.round(estimate.parameters.targetUtilisation * 100)}% utilisation · min{" "}
            {estimate.parameters.minInstances} instance ·{" "}
            {estimate.parameters.scaleUpDelayHours}h scale-up delay (new instances serve traffic next hour).
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
          {TARGET_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedTarget(opt.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedTarget === opt.id
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
            <Gauge className="w-3.5 h-3.5" />
            Over-Provisioning Waste
          </div>
          <p className="text-2xl font-bold text-amber-900 tabular-nums mt-1">
            {formatPercent(sim.overProvisioningWastePct)}
          </p>
          <p className="text-[11px] text-amber-700 mt-0.5">
            {sim.totalDailyFixedInstanceHours - sim.totalDailyElasticInstanceHours} wasted inst-hrs/day if fixed
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
            <PiggyBank className="w-3.5 h-3.5" />
            Saved by Scaling
          </div>
          <p className="text-2xl font-bold text-emerald-900 tabular-nums mt-1">
            {formatInr(sim.monthlySavedByScalingInr)}
          </p>
          <p className="text-[11px] text-emerald-700 mt-0.5">
            per month vs fixed peak ({formatInr(sim.fixedPeakMonthlyComputeInr)})
          </p>
        </div>

        <div
          className={`rounded-xl border p-3.5 ${
            sim.slaBreachCount > 0
              ? "border-rose-200 bg-rose-50/70"
              : "border-emerald-200 bg-emerald-50/70"
          }`}
        >
          <div
            className={`flex items-center gap-1.5 text-xs font-semibold ${
              sim.slaBreachCount > 0 ? "text-rose-800" : "text-emerald-800"
            }`}
          >
            {sim.slaBreachCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            SLA Breach Hours
          </div>
          <p
            className={`text-2xl font-bold tabular-nums mt-1 ${
              sim.slaBreachCount > 0 ? "text-rose-900" : "text-emerald-900"
            }`}
          >
            {sim.slaBreachCount} / 24 hrs
          </p>
          <p
            className={`text-[11px] mt-0.5 ${
              sim.slaBreachCount > 0 ? "text-rose-700" : "text-emerald-700"
            }`}
          >
            {sim.hardOverloadCount > 0
              ? `${sim.hardOverloadCount} hard overload (>100% cap)`
              : sim.slaBreachCount > 0
                ? "Target >70% utilisation exceeded"
                : "No scale-up delay violations"}
          </p>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-800">
            <Zap className="w-3.5 h-3.5" />
            Instance Range
          </div>
          <p className="text-2xl font-bold text-blue-900 tabular-nums mt-1">
            {sim.minInstancesUsed} → {sim.peakInstances}
          </p>
          <p className="text-[11px] text-blue-700 mt-0.5">
            Avg {sim.avgInstancesUsed} instances · ₹{sim.hourlyRateInr}/inst-hr
          </p>
        </div>
      </div>

      {/* Chart */}
      <div className="h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="hourLabel"
              tick={{ fill: "#475569", fontSize: 11 }}
              interval={1}
              axisLine={{ stroke: "#cbd5e1" }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: "#475569", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              label={{
                value: "Instances",
                angle: -90,
                position: "insideLeft",
                fill: "#64748b",
                fontSize: 12,
                offset: 12,
              }}
            />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload || payload.length === 0) return null;
                const d = payload[0].payload as (typeof chartData)[number];
                return (
                  <div className="bg-white border border-slate-300 rounded-xl shadow-lg p-3 text-xs space-y-1">
                    <div className="font-bold text-slate-900 flex items-center justify-between gap-4">
                      <span>Hour {label}</span>
                      <span className="font-mono text-slate-500">{d.rps} req/s</span>
                    </div>
                    <div className="flex justify-between gap-4 text-slate-600">
                      <span>Fixed Peak Provisioning:</span>
                      <span className="font-semibold tabular-nums">
                        {d["Fixed Peak Provisioning"]}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 text-blue-700">
                      <span>Needed (Ideal Elastic):</span>
                      <span className="font-semibold tabular-nums">
                        {d["Needed (Ideal Elastic)"]}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 text-emerald-700">
                      <span>Active (1h delay):</span>
                      <span className="font-semibold tabular-nums">
                        {d["Active (1h Scale-Up Delay)"]}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 text-slate-600 pt-1 border-t border-slate-100">
                      <span>Active Utilisation:</span>
                      <span
                        className={`font-semibold tabular-nums ${
                          d.isHardOverload
                            ? "text-rose-700"
                            : d.isSlaBreach
                              ? "text-amber-700"
                              : "text-emerald-700"
                        }`}
                      >
                        {formatPercent(d.activeUtilisationPct)}
                      </span>
                    </div>
                    {d.isSlaBreach && (
                      <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-1 rounded mt-1">
                        {d.isHardOverload
                          ? "Hard Overload: traffic exceeds 100% raw capacity"
                          : "SLA Breach: exceeds 70% target utilisation"}
                      </div>
                    )}
                  </div>
                );
              }}
            />
            <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
            <Area
              type="stepAfter"
              dataKey="Fixed Peak Provisioning"
              fill="#f1f5f9"
              stroke="#94a3b8"
              strokeDasharray="6 4"
              strokeWidth={2}
            />
            <Line
              type="stepAfter"
              dataKey="Needed (Ideal Elastic)"
              stroke="#1d4ed8"
              strokeWidth={2.5}
              dot={false}
            />
            <Line
              type="stepAfter"
              dataKey="Active (1h Scale-Up Delay)"
              stroke="#059669"
              strokeWidth={2.2}
              dot={false}
            />
            {breachPoints.map((pt) => (
              <ReferenceDot
                key={pt.hourLabel}
                x={pt.hourLabel}
                y={pt["Active (1h Scale-Up Delay)"]}
                r={5.5}
                fill={pt.isHardOverload ? "#dc2626" : "#f59e0b"}
                stroke="#ffffff"
                strokeWidth={2}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* SLA Breach Hours Table */}
      <div className="mt-5 pt-4 border-t border-slate-100">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
          SLA Breach Hours Caused by 1-Hour Scale-Up Delay ({sim.slaBreachCount})
        </h3>

        {sim.slaBreaches.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Zero SLA breaches on {sim.targetLabel}. Traffic never jumps fast enough to outpace instance count.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[560px]">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-left font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-2 px-3">Hour</th>
                  <th className="py-2 px-3 text-right">Traffic</th>
                  <th className="py-2 px-3 text-right">Needed</th>
                  <th className="py-2 px-3 text-right">Active</th>
                  <th className="py-2 px-3 text-right">Shortfall</th>
                  <th className="py-2 px-3 text-right">Utilisation</th>
                  <th className="py-2 px-3">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sim.slaBreaches.map((b) => (
                  <tr key={b.hour} className="hover:bg-rose-50/40">
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                      {b.hourLabel}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-700">
                      {b.rps} req/s
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-medium text-blue-700">
                      {b.neededInstances}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-medium text-slate-800">
                      {b.activeInstances}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-bold text-rose-700">
                      -{b.shortfallInstances}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-semibold">
                      {formatPercent(b.activeUtilisationPct)}
                    </td>
                    <td className="py-2 px-3">
                      {b.severity === "overload" ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                          Hard Overload (&gt;100%)
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                          Target SLA (&gt;70%)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
