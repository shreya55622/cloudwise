"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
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
import { AlertTriangle, GitCompareArrows, Loader2 } from "lucide-react";
import { calculateEstimate } from "@/lib/calculator";
import { WORKLOAD_TEMPLATES } from "@/lib/templates";
import { formatInr, formatInrCompact, formatPercent } from "@/lib/format";
import type { SavedScenarioRecord, WorkloadInput } from "@/lib/types";

interface SelectableItem {
  key: string;
  label: string;
  source: "saved" | "template";
  workload: WorkloadInput;
}

function CompareContent() {
  const searchParams = useSearchParams();
  const [savedScenarios, setSavedScenarios] = useState<SavedScenarioRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbConfigured, setDbConfigured] = useState(true);

  const [keyA, setKeyA] = useState<string>("");
  const [keyB, setKeyB] = useState<string>("");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/scenarios", { cache: "no-store" });
        const data = await res.json();
        if (res.status === 503) {
          setDbConfigured(false);
          setSavedScenarios([]);
        } else if (res.ok) {
          setDbConfigured(true);
          setSavedScenarios(data.scenarios || []);
        }
      } catch {
        setDbConfigured(false);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const items: SelectableItem[] = useMemo(() => {
    const saved = savedScenarios.map((s) => ({
      key: `saved:${s.id}`,
      label: `[Saved] ${s.name} (${s.id})`,
      source: "saved" as const,
      workload: s.workload,
    }));
    const templates = WORKLOAD_TEMPLATES.map((t) => ({
      key: `tpl:${t.id}`,
      label: `[Template] ${t.name}`,
      source: "template" as const,
      workload: t.workload,
    }));
    return [...saved, ...templates];
  }, [savedScenarios]);

  useEffect(() => {
    if (items.length === 0) return;
    const paramA = searchParams.get("a");
    const paramB = searchParams.get("b");

    if (!keyA) {
      if (paramA && items.some((i) => i.key === `saved:${paramA}`)) {
        setKeyA(`saved:${paramA}`);
      } else {
        setKeyA(items[0].key);
      }
    }
    if (!keyB) {
      if (paramB && items.some((i) => i.key === `saved:${paramB}`)) {
        setKeyB(`saved:${paramB}`);
      } else if (items.length > 1) {
        setKeyB(items[1].key);
      } else {
        setKeyB(items[0].key);
      }
    }
  }, [items, keyA, keyB, searchParams]);

  const itemA = items.find((i) => i.key === keyA) ?? items[0];
  const itemB = items.find((i) => i.key === keyB) ?? items[1] ?? items[0];

  const estA = useMemo(
    () => (itemA ? calculateEstimate(itemA.workload) : null),
    [itemA]
  );
  const estB = useMemo(
    () => (itemB ? calculateEstimate(itemB.workload) : null),
    [itemB]
  );

  const comparisonChartData = useMemo(() => {
    if (!estA || !estB) return [];
    const options: Array<{ label: string; id: keyof typeof estA.costs }> = [
      { label: "On-Demand IaaS", id: "onDemandIaas" },
      { label: "Reserved IaaS", id: "reservedIaas" },
      { label: "Mixed Plan", id: "mixedIaas" },
      { label: "PaaS", id: "paas" },
      { label: "SaaS", id: "saas" },
      { label: "On-Premise", id: "onPrem" },
    ];
    return options.map((opt) => ({
      name: opt.label,
      [estA.workload.name]: Math.round(
        (estA.costs[opt.id] as { totalMonthlyInr: number }).totalMonthlyInr
      ),
      [estB.workload.name]: Math.round(
        (estB.costs[opt.id] as { totalMonthlyInr: number }).totalMonthlyInr
      ),
    }));
  }, [estA, estB]);

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full mb-2">
          <GitCompareArrows className="w-3.5 h-3.5" />
          Side-by-Side Scenario Comparison
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Compare Any Two Scenarios
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Contrast workload shape, recommendations, monthly cost breakdowns, elasticity waste, and SLA breaches.
        </p>
      </div>

      {!loading && !dbConfigured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          Cloud database not configured — showing built-in workload templates so you can test side-by-side comparison right away. Set <code className="font-mono bg-amber-100 px-1 rounded">DATABASE_URL</code> to compare saved Postgres scenarios.
        </div>
      )}

      {loading ? (
        <div className="cw-card p-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          Loading scenarios...
        </div>
      ) : (
        <>
          {/* Selectors */}
          <div className="cw-card p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="cmp-a"
                className="block text-xs font-bold uppercase tracking-wider text-blue-700 mb-1.5"
              >
                Scenario A
              </label>
              <select
                id="cmp-a"
                value={keyA}
                onChange={(e) => setKeyA(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600"
              >
                {items.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cmp-b"
                className="block text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1.5"
              >
                Scenario B
              </label>
              <select
                id="cmp-b"
                value={keyB}
                onChange={(e) => setKeyB(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
              >
                {items.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {estA && estB && (
            <>
              {/* Grouped Cost Bar Chart */}
              <div className="cw-card p-5 sm:p-6">
                <h2 className="text-lg font-bold text-slate-900 mb-4">
                  Monthly Total Cost Comparison (INR)
                </h2>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={comparisonChartData}
                      margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: "#475569", fontSize: 12 }} />
                      <YAxis
                        tickFormatter={(v) => formatInrCompact(Number(v))}
                        tick={{ fill: "#475569", fontSize: 12 }}
                        width={66}
                      />
                      <Tooltip
                        formatter={(v: unknown, name: unknown) => [
                          formatInr(Number(v)),
                          String(name),
                        ]}
                        contentStyle={{
                          borderRadius: "10px",
                          border: "1px solid #cbd5e1",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        dataKey={estA.workload.name}
                        fill="#1d4ed8"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey={estB.workload.name}
                        fill="#059669"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Side-by-Side Comparison Matrix */}
              <div className="cw-card overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[680px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-5 text-left">Metric</th>
                      <th className="py-3.5 px-5 text-right text-blue-700">
                        {estA.workload.name}
                      </th>
                      <th className="py-3.5 px-5 text-right text-emerald-700">
                        {estB.workload.name}
                      </th>
                      <th className="py-3.5 px-5 text-right">Delta (B - A)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-3 px-5 font-medium text-slate-700">
                        Recommended Service &amp; Deployment
                      </td>
                      <td className="py-3 px-5 text-right font-semibold text-blue-800">
                        {estA.recommendation.serviceModel} · {estA.recommendation.deploymentModel}
                      </td>
                      <td className="py-3 px-5 text-right font-semibold text-emerald-800">
                        {estB.recommendation.serviceModel} · {estB.recommendation.deploymentModel}
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-slate-400">—</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-5 font-medium text-slate-700">Users</td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estA.workload.users.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estB.workload.users.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums text-slate-600">
                        {(estB.workload.users - estA.workload.users).toLocaleString("en-IN")}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-5 font-medium text-slate-700">Peak Traffic (req/s)</td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estA.trafficStats.peakRps} req/s
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estB.trafficStats.peakRps} req/s
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums text-slate-600">
                        {estB.trafficStats.peakRps - estA.trafficStats.peakRps > 0 ? "+" : ""}
                        {estB.trafficStats.peakRps - estA.trafficStats.peakRps} req/s
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-5 font-medium text-slate-700">Storage / Data-Out</td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estA.workload.storageGb} GB / {estA.workload.dataOutGb} GB
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estB.workload.storageGb} GB / {estB.workload.dataOutGb} GB
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-slate-400">—</td>
                    </tr>
                    {(
                      [
                        ["On-Demand IaaS / mo", estA.costs.onDemandIaas.totalMonthlyInr, estB.costs.onDemandIaas.totalMonthlyInr],
                        ["Reserved IaaS / mo", estA.costs.reservedIaas.totalMonthlyInr, estB.costs.reservedIaas.totalMonthlyInr],
                        ["Optimal Mixed Plan / mo", estA.costs.mixedIaas.totalMonthlyInr, estB.costs.mixedIaas.totalMonthlyInr],
                        ["PaaS App Instances / mo", estA.costs.paas.totalMonthlyInr, estB.costs.paas.totalMonthlyInr],
                        ["SaaS Subscription / mo", estA.costs.saas.totalMonthlyInr, estB.costs.saas.totalMonthlyInr],
                        ["On-Premise (amortized) / mo", estA.costs.onPrem.totalMonthlyInr, estB.costs.onPrem.totalMonthlyInr],
                        ["Lowest Monthly Option", estA.costs.ordered[0].totalMonthlyInr, estB.costs.ordered[0].totalMonthlyInr],
                      ] as Array<[string, number, number]>
                    ).map(([label, aVal, bVal]) => {
                      const diff = bVal - aVal;
                      return (
                        <tr
                          key={label}
                          className={label === "Lowest Monthly Option" ? "bg-blue-50/40 font-bold" : ""}
                        >
                          <td className="py-3 px-5 text-slate-700">{label}</td>
                          <td className="py-3 px-5 text-right tabular-nums text-slate-900">
                            {formatInr(aVal)}
                          </td>
                          <td className="py-3 px-5 text-right tabular-nums text-slate-900">
                            {formatInr(bVal)}
                          </td>
                          <td
                            className={`py-3 px-5 text-right tabular-nums font-semibold ${
                              diff < 0
                                ? "text-emerald-700"
                                : diff > 0
                                  ? "text-rose-700"
                                  : "text-slate-400"
                            }`}
                          >
                            {diff > 0 ? `+${formatInr(diff)}` : formatInr(diff)}
                          </td>
                        </tr>
                      );
                    })}
                    <tr>
                      <td className="py-3 px-5 font-medium text-slate-700">
                        Over-Provisioning Waste (%)
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {formatPercent(estA.elasticity.overProvisioningWastePct)}
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {formatPercent(estB.elasticity.overProvisioningWastePct)}
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums text-slate-600">
                        {(
                          estB.elasticity.overProvisioningWastePct -
                          estA.elasticity.overProvisioningWastePct
                        ).toFixed(1)}
                        pp
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-5 font-medium text-slate-700">
                        SLA Breach Hours (1h delay)
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estA.elasticity.slaBreachCount} hrs
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estB.elasticity.slaBreachCount} hrs
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums text-slate-600">
                        {estB.elasticity.slaBreachCount - estA.elasticity.slaBreachCount > 0 ? "+" : ""}
                        {estB.elasticity.slaBreachCount - estA.elasticity.slaBreachCount} hrs
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-5 font-medium text-slate-700">
                        On-Prem Break-Even Month
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estA.breakEven.breakEvenVsBestCloudMonth
                          ? `Month ${estA.breakEven.breakEvenVsBestCloudMonth}`
                          : "Never"}
                      </td>
                      <td className="py-3 px-5 text-right tabular-nums">
                        {estB.breakEven.breakEvenVsBestCloudMonth
                          ? `Month ${estB.breakEven.breakEvenVsBestCloudMonth}`
                          : "Never"}
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-slate-400">—</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <div className="cw-card p-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          Loading comparison tool...
        </div>
      }
    >
      <CompareContent />
    </Suspense>
  );
}
