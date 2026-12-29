"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Award, CheckCircle2, Info } from "lucide-react";
import type { EstimateResponse } from "@/lib/types";
import { formatInr, formatInrCompact } from "@/lib/format";

interface Props {
  estimate: EstimateResponse;
}

export function CostComparisonChart({ estimate }: Props) {
  const { ordered, cheapestOverallId } = estimate.costs;

  const chartData = ordered.map((item) => ({
    name: item.shortLabel,
    fullLabel: item.label,
    Compute: Math.round(item.computeCostInr),
    Storage: Math.round(item.storageCostInr),
    "Data Transfer": Math.round(item.transferCostInr),
    total: Math.round(item.totalMonthlyInr),
  }));

  return (
    <div className="cw-card p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Monthly Cost Comparison (30-Day Month)
          </h2>
          <p className="text-sm text-slate-500">
            Compute, storage (₹2/GB), and data transfer out (₹5/GB) broken out separately.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 self-start sm:self-auto">
          <Award className="w-3.5 h-3.5" />
          Cheapest: {ordered[0].shortLabel} ({formatInr(ordered[0].totalMonthlyInr)}/mo)
        </span>
      </div>

      {/* Stacked Bar Chart */}
      <div className="h-[300px] w-full mb-6">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fill: "#475569", fontSize: 12 }}
              axisLine={{ stroke: "#cbd5e1" }}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v) => formatInrCompact(Number(v))}
              tick={{ fill: "#475569", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={66}
            />
            <Tooltip
              formatter={(value: unknown, name: unknown) => [
                formatInr(Number(value)),
                String(name),
              ]}
              labelFormatter={(_label, payload) => {
                const first = payload?.[0]?.payload as
                  | { fullLabel?: string; total?: number }
                  | undefined;
                if (!first) return String(_label);
                return `${first.fullLabel} — Total: ${formatInr(first.total ?? 0)}/mo`;
              }}
              contentStyle={{
                borderRadius: "12px",
                border: "1px solid #cbd5e1",
                boxShadow: "0 10px 25px rgba(15, 23, 42, 0.08)",
                fontSize: "13px",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
            <Bar dataKey="Compute" stackId="cost" fill="#1d4ed8" radius={[0, 0, 0, 0]} />
            <Bar dataKey="Storage" stackId="cost" fill="#0ea5e9" />
            <Bar
              dataKey="Data Transfer"
              stackId="cost"
              fill="#f59e0b"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Detailed Breakdown Table */}
      <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
        <table className="w-full text-sm border-collapse min-w-[680px]">
          <thead>
            <tr className="border-y border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 px-3">Option</th>
              <th className="py-3 px-3 text-right">Compute</th>
              <th className="py-3 px-3 text-right">Storage</th>
              <th className="py-3 px-3 text-right">Transfer Out</th>
              <th className="py-3 px-3 text-right">Total / Month</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ordered.map((item) => {
              const isCheapest = item.id === cheapestOverallId;
              const isMixed = item.id === "mixed-iaas";
              return (
                <tr
                  key={item.id}
                  className={
                    isCheapest
                      ? "bg-emerald-50/50 hover:bg-emerald-50 transition-colors"
                      : "hover:bg-slate-50 transition-colors"
                  }
                >
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{item.label}</span>
                      {isCheapest && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3" />
                          Lowest
                        </span>
                      )}
                      {isMixed && !isCheapest && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-100 text-indigo-700">
                          Bonus Mix
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{item.billingNote}</p>
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                    {formatInr(item.computeCostInr)}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                    {formatInr(item.storageCostInr)}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                    {formatInr(item.transferCostInr)}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900">
                    {formatInr(item.totalMonthlyInr)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* IaaS VM size comparison pills */}
      <div className="mt-5 pt-4 border-t border-slate-100">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
          <Info className="w-3.5 h-3.5" />
          All IaaS VM Sizes Compared (Compute Only / Month)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {estimate.iaasSizes.map((vm) => {
            const selected = vm.vmSizeId === estimate.selectedIaasVmSizeId;
            return (
              <div
                key={vm.vmSizeId}
                className={`rounded-xl border p-3 text-xs ${
                  selected
                    ? "border-blue-300 bg-blue-50/50"
                    : "border-slate-200 bg-slate-50/40"
                }`}
              >
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>{vm.shortLabel}</span>
                  {selected && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-600 text-white">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-slate-500 mt-0.5">
                  ₹{vm.hourlyRateInr}/hr · {vm.capacityRps} req/s · Peak {vm.peakInstances} inst
                </p>
                <div className="mt-2 space-y-0.5 tabular-nums text-slate-700">
                  <div className="flex justify-between">
                    <span>On-Demand:</span>
                    <span className="font-medium">{formatInr(vm.onDemandMonthlyComputeInr)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Reserved (40% off):</span>
                    <span className="font-medium">{formatInr(vm.reservedMonthlyComputeInr)}</span>
                  </div>
                  <div className="flex justify-between text-indigo-700">
                    <span>Best Mixed ({vm.bestMixedReservedCount}R):</span>
                    <span className="font-semibold">{formatInr(vm.bestMixedMonthlyComputeInr)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
