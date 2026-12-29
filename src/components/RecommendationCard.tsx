"use client";

import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Cloud,
  Cpu,
  ShieldCheck,
} from "lucide-react";
import type { EstimateResponse } from "@/lib/types";
import { formatInr } from "@/lib/format";

interface Props {
  estimate: EstimateResponse;
}

export function RecommendationCard({ estimate }: Props) {
  const { recommendation, costs, trafficStats } = estimate;
  const cheapest = costs.ordered[0];

  const serviceBadgeColor =
    recommendation.serviceModel === "IaaS"
      ? "bg-blue-100 text-blue-800 border-blue-200"
      : recommendation.serviceModel === "PaaS"
        ? "bg-violet-100 text-violet-800 border-violet-200"
        : "bg-amber-100 text-amber-800 border-amber-200";

  const deployBadgeColor =
    recommendation.deploymentModel === "Public"
      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
      : recommendation.deploymentModel === "Hybrid"
        ? "bg-indigo-100 text-indigo-800 border-indigo-200"
        : recommendation.deploymentModel === "Private"
          ? "bg-slate-200 text-slate-800 border-slate-300"
          : "bg-cyan-100 text-cyan-800 border-cyan-200";

  return (
    <div className="cw-card overflow-hidden">
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-200 mb-2">
              <ShieldCheck className="w-3.5 h-3.5" />
              CloudWise Recommendation Engine
            </div>
            <h2 className="text-2xl font-bold tracking-tight flex flex-wrap items-center gap-2.5">
              <span className={`px-3 py-1 rounded-xl text-base border ${serviceBadgeColor}`}>
                {recommendation.serviceModel}
              </span>
              <span className="text-blue-200 font-normal text-lg">on</span>
              <span className={`px-3 py-1 rounded-xl text-base border ${deployBadgeColor}`}>
                {recommendation.deploymentModel} Cloud
              </span>
            </h2>
          </div>

          <div className="bg-white/10 border border-white/15 rounded-xl px-4 py-3 text-right backdrop-blur-sm">
            <span className="text-[11px] uppercase tracking-wider text-blue-200 block">
              Lowest Monthly Total
            </span>
            <span className="text-2xl font-bold tabular-nums">
              {formatInr(cheapest.totalMonthlyInr)}
            </span>
            <span className="text-xs text-blue-200 block">{cheapest.shortLabel}</span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-blue-100/90">
          <span>
            Peak: <strong className="text-white tabular-nums">{trafficStats.peakRps} req/s</strong>
          </span>
          <span>•</span>
          <span>
            Avg: <strong className="text-white tabular-nums">{trafficStats.avgRps} req/s</strong>
          </span>
          <span>•</span>
          <span>
            Peak/Avg Ratio:{" "}
            <strong className="text-white tabular-nums">
              {trafficStats.peakToAvgRatio.toFixed(2)}×
            </strong>
          </span>
        </div>
      </div>

      <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-3">
            <Cpu className="w-4 h-4 text-blue-600" />
            Why {recommendation.serviceModel}?
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-700">
            {recommendation.serviceReasons.map((reason, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-3">
            <Building2 className="w-4 h-4 text-indigo-600" />
            Why {recommendation.deploymentModel} Deployment?
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-700">
            {recommendation.deploymentReasons.map((reason, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 text-slate-500">
          <Cloud className="w-3.5 h-3.5" />
          Evaluated {recommendation.ruleTrace.length} transparent rules (Units 1–3).
        </span>
        <Link
          href="/how-we-decide"
          className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800"
        >
          See every rule on &ldquo;How we decide&rdquo;
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
