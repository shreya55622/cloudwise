import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Cpu,
  Gauge,
  IndianRupee,
  Layers,
  ShieldCheck,
} from "lucide-react";
import {
  ABES_RATE_CARD,
  RECOMMENDATION_RULES,
  SYSTEM_PARAMETERS,
} from "@/config/cloudwise.config";
import { formatInr } from "@/lib/format";

export default function HowWeDecidePage() {
  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full mb-2">
            <BookOpen className="w-3.5 h-3.5" />
            Transparent Rules · Units 1–3 Concepts
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            How CloudWise Decides
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Every recommendation rule, elasticity formula, system parameter, and ABES Cloud rate card entry used across this application — zero black-box math.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Estimator
        </Link>
      </div>

      {/* Section 1: System Parameters */}
      <section className="cw-card p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Gauge className="w-5 h-5 text-blue-700" />
          <h2 className="text-lg font-bold text-slate-900">
            1. System Parameters (Single Config File)
          </h2>
        </div>
        <p className="text-sm text-slate-600 mb-4">
          All system parameters are defined once in{" "}
          <code className="font-mono text-xs bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded text-slate-800">
            src/config/cloudwise.config.ts
          </code>{" "}
          and imported by both the React UI and the <code className="font-mono text-xs">POST /api/estimate</code> backend route.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
            <span className="text-xs font-semibold text-blue-800 uppercase tracking-wider">
              Target Utilisation
            </span>
            <p className="text-2xl font-bold text-blue-950 mt-1 tabular-nums">
              {Math.round(SYSTEM_PARAMETERS.targetUtilisation * 100)}%
            </p>
            <p className="text-xs text-blue-800/80 mt-0.5">Per running instance</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">
              Minimum Instances
            </span>
            <p className="text-2xl font-bold text-emerald-950 mt-1 tabular-nums">
              {SYSTEM_PARAMETERS.minInstances}
            </p>
            <p className="text-xs text-emerald-800/80 mt-0.5">Always running every hour</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
            <span className="text-xs font-semibold text-amber-800 uppercase tracking-wider">
              Scale-Up Delay
            </span>
            <p className="text-2xl font-bold text-amber-950 mt-1 tabular-nums">
              {SYSTEM_PARAMETERS.scaleUpDelayHours} hour
            </p>
            <p className="text-xs text-amber-800/80 mt-0.5">
              New instance serves traffic next hour
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-900 text-slate-100 p-4 font-mono text-xs sm:text-sm overflow-x-auto">
          instances_needed(h) = max(minInstances, ceil(rps(h) ÷ (instanceCapacity × targetUtilisation)))
        </div>
        <p className="text-xs text-slate-500 mt-3">
          When traffic jumps in hour <code className="font-mono">h</code> so that{" "}
          <code className="font-mono">needed(h) &gt; active(h)</code>, the missing instances take{" "}
          <strong>1 hour</strong> to boot and come online at hour <code className="font-mono">h + 1</code>.
          Every hour where <code className="font-mono">active(h) &lt; needed(h)</code> is flagged as an{" "}
          <strong>SLA breach hour</strong> (exceeding 70% target utilisation; marked{" "}
          <strong>Hard Overload</strong> when traffic exceeds 100% of active capacity).
        </p>
      </section>

      {/* Section 2: Service Model Rules */}
      <section className="cw-card p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Cpu className="w-5 h-5 text-violet-700" />
          <h2 className="text-lg font-bold text-slate-900">
            2. Service Model Rules (Evaluated in Priority Order)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Rule</th>
                <th className="py-3 px-4">Condition</th>
                <th className="py-3 px-4">Result</th>
                <th className="py-3 px-4">Why</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3 px-4 font-mono font-bold text-slate-800">S1</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-700">
                  needsOsControl === true
                </td>
                <td className="py-3 px-4">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                    IaaS
                  </span>
                </td>
                <td className="py-3 px-4 text-slate-600">
                  Only Infrastructure-as-a-Service gives root VM access for custom kernels, OS packages, and network daemons.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono font-bold text-slate-800">S2</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-700">
                  !needsOsControl &amp;&amp; SaaS ≤ min(PaaS, IaaS) &amp;&amp; peak ≤{" "}
                  {RECOMMENDATION_RULES.saasMaxPeakRps} req/s
                </td>
                <td className="py-3 px-4">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                    SaaS
                  </span>
                </td>
                <td className="py-3 px-4 text-slate-600">
                  Per-user subscription is cheaper than managing infrastructure for modest traffic and eliminates ops effort.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono font-bold text-slate-800">S3</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-700">
                  !needsOsControl (all other cases)
                </td>
                <td className="py-3 px-4">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-violet-100 text-violet-800">
                    PaaS
                  </span>
                </td>
                <td className="py-3 px-4 text-slate-600">
                  Managed app instances scale automatically with zero OS patching — ideal for custom startup apps like ERP or food delivery.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Deployment Model Rules */}
      <section className="cw-card p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Building2 className="w-5 h-5 text-indigo-700" />
          <h2 className="text-lg font-bold text-slate-900">
            3. Deployment Model Rules (Evaluated in Priority Order)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Rule</th>
                <th className="py-3 px-4">Condition</th>
                <th className="py-3 px-4">Result</th>
                <th className="py-3 px-4">Why</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3 px-4 font-mono font-bold text-slate-800">D1</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-700">
                  dataOnCampus === true &amp;&amp; peak/avg ≥{" "}
                  {RECOMMENDATION_RULES.hybridBurstRatioThreshold.toFixed(1)}×
                </td>
                <td className="py-3 px-4">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                    Hybrid
                  </span>
                </td>
                <td className="py-3 px-4 text-slate-600">
                  Sensitive data remains inside campus private infrastructure while elastic traffic bursts spill onto public cloud.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono font-bold text-slate-800">D2</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-700">
                  dataOnCampus === true &amp;&amp; peak/avg &lt;{" "}
                  {RECOMMENDATION_RULES.hybridBurstRatioThreshold.toFixed(1)}×
                </td>
                <td className="py-3 px-4">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-800">
                    Private
                  </span>
                </td>
                <td className="py-3 px-4 text-slate-600">
                  Steady campus demand maximizes data sovereignty without over-buying idle peak hardware.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono font-bold text-slate-800">D3</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-700">
                  !dataOnCampus &amp;&amp; sharedCommunityWorkload === true
                </td>
                <td className="py-3 px-4">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-cyan-100 text-cyan-800">
                    Community
                  </span>
                </td>
                <td className="py-3 px-4 text-slate-600">
                  Shared infrastructure pooled across partner institutions (e.g., AKTU colleges) with common governance and compliance.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono font-bold text-slate-800">D4</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-700">
                  !dataOnCampus &amp;&amp; !sharedCommunityWorkload
                </td>
                <td className="py-3 px-4">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                    Public
                  </span>
                </td>
                <td className="py-3 px-4 text-slate-600">
                  Pay-as-you-go elasticity with zero upfront CapEx — best default for startups without campus residency rules.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 4: ABES Cloud Rate Card */}
      <section className="cw-card p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <IndianRupee className="w-5 h-5 text-emerald-700" />
          <h2 className="text-lg font-bold text-slate-900">
            4. ABES Cloud Rate Card (Fictional Provider)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[580px]">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Option</th>
                <th className="py-2.5 px-4">Price</th>
                <th className="py-2.5 px-4">Capacity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ABES_RATE_CARD.iaasVms.map((vm) => (
                <tr key={vm.id}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{vm.label}</td>
                  <td className="py-2.5 px-4 tabular-nums">₹{vm.hourlyRateInr} per hour</td>
                  <td className="py-2.5 px-4 tabular-nums">{vm.capacityRps} req/s</td>
                </tr>
              ))}
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">
                  Reserved IaaS (any size)
                </td>
                <td className="py-2.5 px-4">40% off, charged for all 720 hours of the month</td>
                <td className="py-2.5 px-4">Same as on-demand</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">
                  PaaS app instance
                </td>
                <td className="py-2.5 px-4">
                  ₹{ABES_RATE_CARD.paas.hourlyRateInr} per hour, scales one instance at a time
                </td>
                <td className="py-2.5 px-4">{ABES_RATE_CARD.paas.capacityRps} req/s</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">
                  SaaS subscription
                </td>
                <td className="py-2.5 px-4">
                  ₹{ABES_RATE_CARD.saas.monthlyPerUserInr} per user per month
                </td>
                <td className="py-2.5 px-4">{ABES_RATE_CARD.saas.capacityLabel}</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">
                  On-premise server (= VM Large)
                </td>
                <td className="py-2.5 px-4">
                  {formatInr(ABES_RATE_CARD.onPremise.oneTimeCapexInr)} one-time over{" "}
                  {ABES_RATE_CARD.onPremise.amortizationMonths} months, plus{" "}
                  {formatInr(ABES_RATE_CARD.onPremise.monthlyPowerAndUpkeepInr)}/month power &amp; upkeep
                </td>
                <td className="py-2.5 px-4">{ABES_RATE_CARD.onPremise.capacityRps} req/s</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">Storage</td>
                <td className="py-2.5 px-4">
                  ₹{ABES_RATE_CARD.storage.monthlyPerGbInr} per GB-month
                </td>
                <td className="py-2.5 px-4">—</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-slate-900">Data transfer out</td>
                <td className="py-2.5 px-4">
                  ₹{ABES_RATE_CARD.dataTransferOut.perGbInr} per GB
                </td>
                <td className="py-2.5 px-4">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 5: Units 1-3 Concepts Mapped */}
      <section className="cw-card p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Layers className="w-5 h-5 text-blue-700" />
          <h2 className="text-lg font-bold text-slate-900">
            5. Cloud Computing Concepts Applied (Units 1–3)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
            <h3 className="font-bold text-slate-900 mb-1.5 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              NIST Characteristics
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>On-demand</strong> provisioning, <strong>rapid elasticity</strong> (24h simulator), and{" "}
              <strong>measured service</strong> (per-hour compute, per-GB storage &amp; egress) are modeled directly in the rate card engine.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
            <h3 className="font-bold text-slate-900 mb-1.5">
              Cloud Economics (CapEx vs OpEx)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              The <strong>Break-Even Chart</strong> contrasts upfront on-premise CapEx (₹2,40,000/server) against pay-as-you-go cloud OpEx, showing the exact crossover month.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
            <h3 className="font-bold text-slate-900 mb-1.5">
              Shared Responsibility
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Moving from <strong>IaaS → PaaS → SaaS</strong> trades OS/runtime control for lower operational overhead. CloudWise itself runs on <strong>PaaS/serverless</strong> (Vercel + managed Postgres).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
