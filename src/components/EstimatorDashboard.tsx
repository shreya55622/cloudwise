"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookmarkPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Share2,
  AlertTriangle,
} from "lucide-react";
import { calculateEstimate } from "@/lib/calculator";
import { DEFAULT_WORKLOAD } from "@/lib/templates";
import { WorkloadInputSchema, type WorkloadInput } from "@/lib/types";
import { exportScenarioPdf } from "@/lib/pdf-export";
import { WorkloadForm } from "@/components/WorkloadForm";
import { RecommendationCard } from "@/components/RecommendationCard";
import { CostComparisonChart } from "@/components/CostComparisonChart";
import { ElasticitySimulator } from "@/components/ElasticitySimulator";
import { BonusInsights } from "@/components/BonusInsights";

interface Props {
  initialWorkload?: WorkloadInput;
  scenarioId?: string;
  createdAt?: string;
  readOnlyBanner?: boolean;
}

export function EstimatorDashboard({
  initialWorkload = DEFAULT_WORKLOAD,
  scenarioId,
  createdAt,
  readOnlyBanner = false,
}: Props) {
  const [workload, setWorkload] = useState<WorkloadInput>(initialWorkload);
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState<{
    id?: string;
    shareUrl?: string;
    error?: string;
  } | null>(
    scenarioId ? { id: scenarioId, shareUrl: `/scenario/${scenarioId}` } : null
  );
  const [copied, setCopied] = useState(false);

  const validation = useMemo(
    () => WorkloadInputSchema.safeParse(workload),
    [workload]
  );

  const validationErrors = useMemo(() => {
    const errors: Record<string, string> = {};
    if (!validation.success) {
      for (const issue of validation.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!errors[key]) errors[key] = issue.message;
      }
    }
    return errors;
  }, [validation]);

  // Always compute with safe validated data (or fallback to current valid workload)
  const estimate = useMemo(() => {
    const safeInput = validation.success
      ? validation.data
      : {
          ...workload,
          name: workload.name.trim().length >= 2 ? workload.name : "Draft Scenario",
          users: Math.max(1, Math.round(workload.users || 1)),
          storageGb: Math.max(0, workload.storageGb || 0),
          dataOutGb: Math.max(0, workload.dataOutGb || 0),
        };
    return calculateEstimate(safeInput);
  }, [validation, workload]);

  const handleSaveScenario = async () => {
    if (!validation.success) {
      setSaveResult({
        error: "Fix the highlighted workload validation errors before saving.",
      });
      return;
    }

    setSaving(true);
    setSaveResult(null);
    try {
      const res = await fetch("/api/scenarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveResult({
          error: data.error || "Failed to save scenario to cloud database.",
        });
        return;
      }
      setSaveResult({
        id: data.scenario.id,
        shareUrl: data.shareUrl,
      });
    } catch {
      setSaveResult({
        error: "Network error while saving scenario. Check server connectivity.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!saveResult?.shareUrl) return;
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${saveResult.shareUrl}`
        : saveResult.shareUrl;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleExportPdf = () => {
    const fullUrl =
      saveResult?.shareUrl && typeof window !== "undefined"
        ? `${window.location.origin}${saveResult.shareUrl}`
        : undefined;
    exportScenarioPdf(estimate, fullUrl);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          {readOnlyBanner && scenarioId ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full mb-2">
              <Share2 className="w-3.5 h-3.5" />
              Saved Scenario · ID: <span className="font-mono">{scenarioId}</span>
              {createdAt && (
                <span className="text-blue-500">
                  · {new Date(createdAt).toLocaleDateString("en-IN")}
                </span>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 px-3 py-1 rounded-full mb-2">
              ABES Cloud Rate Card · Simulated Costs (INR)
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {readOnlyBanner ? workload.name : "Service-Model & Cost Advisor"}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            {readOnlyBanner
              ? "Shared scenario loaded from cloud database. Edit inputs below to explore what-if changes or save a new snapshot."
              : "Help your startup pick IaaS, PaaS, or SaaS and Public, Private, Hybrid, or Community cloud — with elastic scaling simulation and break-even analysis."}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold shadow-sm transition-colors"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={handleSaveScenario}
            disabled={saving || !validation.success}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <BookmarkPlus className="w-4 h-4" />
            )}
            {readOnlyBanner ? "Save as New" : "Save & Share"}
          </button>
        </div>
      </div>

      {/* Save / Share feedback bar */}
      {saveResult?.error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Unable to save scenario</p>
            <p className="text-xs mt-0.5 text-amber-800">{saveResult.error}</p>
          </div>
        </div>
      )}

      {saveResult?.shareUrl && !saveResult.error && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">Shareable URL ready:</span>
            <Link
              href={saveResult.shareUrl}
              className="font-mono text-xs bg-white px-2.5 py-1 rounded-lg border border-emerald-200 text-emerald-800 hover:underline inline-flex items-center gap-1"
            >
              {saveResult.shareUrl}
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareUrl}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied!" : "Copy Link"}
            </button>
            {saveResult.id && (
              <Link
                href={`/compare?a=${saveResult.id}`}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Compare
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Main Split Layout: Form left, Analytics right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 lg:sticky lg:top-20">
          <WorkloadForm
            workload={workload}
            onChange={setWorkload}
            validationErrors={validationErrors}
          />
        </div>

        <div className="lg:col-span-8 space-y-6">
          <RecommendationCard estimate={estimate} />
          <CostComparisonChart estimate={estimate} />
          <ElasticitySimulator estimate={estimate} />
        </div>
      </div>

      {/* Full-width Bonus Section */}
      <BonusInsights estimate={estimate} />
    </div>
  );
}
