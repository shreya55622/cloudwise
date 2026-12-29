"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Layers, Sparkles, TrendingUp } from "lucide-react";
import type { EstimateResponse } from "@/lib/types";
import { formatInr, formatInrCompact, formatPercent } from "@/lib/format";

interface Props {
  estimate: EstimateResponse;
}

export function BonusInsights({ estimate }: Props) {
  const { mixedPlan, breakEven } = estimate;

  const breakEvenData = breakEven.points.map((pt) => ({
    month: pt.month,
    "On-Premise (Cash)": pt.onPremCumulativeCashInr,
    "On-Demand IaaS": pt.onDemandIaasCumulativeInr,
    "Reserved IaaS": pt.reservedIaasCumulativeInr,
    "Mixed IaaS": pt.mixedIaasCumulativeInr,
    PaaS: pt.paasCumulativeInr,
    SaaS: pt.saasCumulativeInr,
  }));

  // Limit SaaS line visibility only if it doesn't totally dwarf other lines (or toggle via legend)
  const maxNonSaas = Math.max(
    breakEvenData[breakEvenData.length - 1]?.["On-Premise (Cash)"] ?? 0,
    breakEvenData[breakEvenData.length - 1]?.["On-Demand IaaS"] ?? 0,
    breakEvenData[breakEvenData.length - 1]?.PaaS ?? 0
  );
  const saasMax = breakEvenData[breakEvenData.length - 1]?.SaaS ?? 0;
  const showSaasLine = saasMax <= maxNonSaas * 2.5;

  const mixedCurveData = mixedPlan.curve.map((pt) => ({
    reserved: pt.reservedCount,
    "Reserved Base": pt.reservedCostInr,
    "On-Demand Burst": pt.onDemandBurstCostInr,
    total: pt.totalComputeInr,
  }));

  const breakEvenPointObj =
    breakEven.breakEvenVsBestCloudMonth &&
    breakEven.breakEvenVsBestCloudMonth <= breakEven.horizonMonths
      ? breakEvenData.find((d) => d.month === breakEven.breakEvenVsBestCloudMonth)
      : undefined;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Bonus 1: Break-Even Chart */}
      <div className="cw-card p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full mb-1.5">
              <Sparkles className="w-3 h-3" />
              Bonus Feature · Break-Even
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              On-Premise vs Cloud Break-Even
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cumulative cash cost over {breakEven.horizonMonths} months (
              {breakEven.onPremServers} {breakEven.onPremServers === 1 ? "server" : "servers"} ={" "}
              {formatInr(breakEven.onPremUpfrontCapexInr)} upfront +{" "}
              {formatInr(breakEven.onPremMonthlyOngoingInr)}/mo upkeep, storage & egress).
            </p>
          </div>
          <TrendingUp className="w-5 h-5 text-indigo-600 shrink-0 mt-1" />
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 mb-4 text-sm">
          {breakEven.breakEvenVsBestCloudMonth ? (
            <p className="text-slate-800">
              On-premise becomes cheaper than your best cloud option (
              <span className="font-semibold">{breakEven.bestCloudOptionLabel}</span>) in{" "}
              <span className="font-bold text-indigo-700">
                Month {breakEven.breakEvenVsBestCloudMonth}
              </span>{" "}
              ({(breakEven.breakEvenVsBestCloudMonth / 12).toFixed(1)} years).
              {breakEven.breakEvenVsBestCloudMonth > breakEven.horizonMonths && (
                <span className="text-xs text-slate-500 block mt-0.5">
                  Beyond the 48-month window shown below.
                </span>
              )}
            </p>
          ) : (
            <p className="text-slate-800">
              On-premise <span className="font-bold text-emerald-700">never breaks even</span>{" "}
              against <span className="font-semibold">{breakEven.bestCloudOptionLabel}</span> (
              {formatInr(breakEven.bestCloudMonthlyInr)}/mo) because monthly ongoing power/upkeep +
              storage + transfer already exceeds the cloud bill.
            </p>
          )}
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={breakEvenData}
              margin={{ top: 10, right: 14, left: 4, bottom: 6 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="month"
                tick={{ fill: "#475569", fontSize: 11 }}
                tickFormatter={(m) => `M${m}`}
              />
              <YAxis
                tickFormatter={(v) => formatInrCompact(Number(v))}
                tick={{ fill: "#475569", fontSize: 11 }}
                width={66}
              />
              <Tooltip
                formatter={(value: unknown, name: unknown) => [
                  formatInr(Number(value)),
                  String(name),
                ]}
                labelFormatter={(m) => `Month ${m}`}
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #cbd5e1",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <ReferenceLine
                x={36}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                label={{ value: "36m", position: "top", fontSize: 10, fill: "#64748b" }}
              />
              <Line
                type="monotone"
                dataKey="On-Premise (Cash)"
                stroke="#0f172a"
                strokeWidth={2.5}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="On-Demand IaaS"
                stroke="#1d4ed8"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="Mixed IaaS"
                stroke="#059669"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="PaaS"
                stroke="#7c3aed"
                strokeWidth={1.8}
                dot={false}
              />
              {showSaasLine && (
                <Line
                  type="monotone"
                  dataKey="SaaS"
                  stroke="#d97706"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                  dot={false}
                />
              )}
              {breakEvenPointObj && (
                <ReferenceDot
                  x={breakEvenPointObj.month}
                  y={breakEvenPointObj["On-Premise (Cash)"]}
                  r={5.5}
                  fill="#4f46e5"
                  stroke="#fff"
                  strokeWidth={2}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {!showSaasLine && (
          <p className="text-[11px] text-slate-400 mt-2">
            Note: SaaS line omitted from chart scale ({formatInrCompact(saasMax)} at month 48) so
            infrastructure curves remain readable.
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          {[
            ["On-Demand", breakEven.breakEvenByOption["on-demand-iaas"]],
            ["Reserved", breakEven.breakEvenByOption["reserved-iaas"]],
            ["Mixed Plan", breakEven.breakEvenByOption["mixed-iaas"]],
            ["PaaS", breakEven.breakEvenByOption.paas],
          ].map(([label, month]) => (
            <div
              key={String(label)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white flex flex-col"
            >
              <span className="text-slate-500">{label}</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {month ? `Month ${month}` : "Never"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bonus 2: Mixed Plan Optimizer */}
      <div className="cw-card p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full mb-1.5">
              <Sparkles className="w-3 h-3" />
              Bonus Feature · Auto-Optimizer
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              Optimal Mixed Plan (Reserved + Burst)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically tests every reserved base count (0 to {mixedPlan.maxInstancesNeeded}) on{" "}
              {mixedPlan.vmSizeLabel} to minimize total monthly compute cost.
            </p>
          </div>
          <Layers className="w-5 h-5 text-emerald-600 shrink-0 mt-1" />
        </div>

        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <span className="text-[11px] font-semibold text-emerald-800 block">
              Cheapest Mix
            </span>
            <span className="text-xl font-bold text-emerald-900 tabular-nums">
              {mixedPlan.reservedCount}R + Burst
            </span>
            <span className="text-[11px] text-emerald-700 block">
              of {mixedPlan.maxInstancesNeeded} peak
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-[11px] font-semibold text-slate-600 block">
              vs On-Demand
            </span>
            <span className="text-xl font-bold text-slate-900 tabular-nums">
              {formatPercent(mixedPlan.savingsVsOnDemandPct)}
            </span>
            <span className="text-[11px] text-emerald-700 block font-medium">
              Save {formatInr(mixedPlan.savingsVsOnDemandInr)}/mo
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-[11px] font-semibold text-slate-600 block">
              vs Reserved
            </span>
            <span className="text-xl font-bold text-slate-900 tabular-nums">
              {formatPercent(mixedPlan.savingsVsReservedPct)}
            </span>
            <span className="text-[11px] text-emerald-700 block font-medium">
              Save {formatInr(mixedPlan.savingsVsReservedInr)}/mo
            </span>
          </div>
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={mixedCurveData}
              margin={{ top: 10, right: 14, left: 4, bottom: 6 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="reserved"
                tick={{ fill: "#475569", fontSize: 11 }}
                label={{
                  value: "Reserved Base Instances",
                  position: "insideBottom",
                  offset: -2,
                  fontSize: 11,
                  fill: "#64748b",
                }}
              />
              <YAxis
                tickFormatter={(v) => formatInrCompact(Number(v))}
                tick={{ fill: "#475569", fontSize: 11 }}
                width={66}
              />
              <Tooltip
                formatter={(value: unknown, name: unknown) => [
                  formatInr(Number(value)),
                  String(name),
                ]}
                labelFormatter={(r) => {
                  const row = mixedCurveData.find((d) => d.reserved === Number(r));
                  return `${r} Reserved Base — Total Compute: ${formatInr(row?.total ?? 0)}/mo`;
                }}
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #cbd5e1",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }} />
              <ReferenceLine
                x={mixedPlan.reservedCount}
                stroke="#059669"
                strokeWidth={2}
                strokeDasharray="4 4"
                label={{
                  value: `Optimal (${mixedPlan.reservedCount}R)`,
                  position: "top",
                  fontSize: 10,
                  fill: "#047857",
                }}
              />
              <Area
                type="monotone"
                dataKey="Reserved Base"
                stackId="1"
                stroke="#1d4ed8"
                fill="#dbeafe"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="On-Demand Burst"
                stackId="1"
                stroke="#f59e0b"
                fill="#fef3c7"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <p className="text-[11px] text-slate-500 mt-3">
          Compute split at optimum: <strong className="text-slate-700">{formatInr(mixedPlan.reservedMonthlyCostInr)}</strong> reserved
          (₹{mixedPlan.hourlyReservedRateInr}/hr × {mixedPlan.reservedCount} × 720 hrs) +{" "}
          <strong className="text-slate-700">{formatInr(mixedPlan.onDemandBurstMonthlyCostInr)}</strong> on-demand bursts
          (₹{mixedPlan.hourlyOnDemandRateInr}/hr).
        </p>
      </div>
    </div>
  );
}
