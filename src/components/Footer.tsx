import Link from "next/link";
import { SYSTEM_PARAMETERS } from "@/config/cloudwise.config";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white mt-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
        <div>
          <p className="font-semibold text-slate-700">
            CloudWise · ABES Cloud Hackathon 2026 (Fundamental Cloud Computing · 25VA302)
          </p>
          <p className="mt-1">
            All prices come from the fictional ABES Cloud rate card. Nothing is actually billed.
            System parameters: {Math.round(SYSTEM_PARAMETERS.targetUtilisation * 100)}% target utilisation · min{" "}
            {SYSTEM_PARAMETERS.minInstances} instance · {SYSTEM_PARAMETERS.scaleUpDelayHours}h scale-up delay.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-medium shrink-0">
          <Link href="/how-we-decide" className="hover:text-blue-700 transition-colors">
            Decision Rules
          </Link>
          <a
            href="/api/estimate"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-blue-700 transition-colors font-mono"
          >
            POST /api/estimate
          </a>
          <a
            href="/health"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-emerald-700 transition-colors font-mono"
          >
            GET /health
          </a>
        </div>
      </div>
    </footer>
  );
}
