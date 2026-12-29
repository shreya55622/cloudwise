import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { EstimateResponse } from "@/lib/types";
import { formatHour, formatPercent } from "@/lib/format";

// Standard PDF built-in fonts do not render the ₹ glyph, so format INR as "Rs."
function pdfInr(amount: number): string {
  const formatted = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
  return amount < 0 ? `-Rs. ${formatted.replace("-", "")}` : `Rs. ${formatted}`;
}

export function exportScenarioPdf(estimate: EstimateResponse, shareUrl?: string): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, pageWidth, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("CloudWise Scenario Report", 14, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    "ABES Cloud Hackathon 2026  |  Problem 2  |  Simulated ABES Cloud Rate Card",
    14,
    20.5
  );

  doc.setTextColor(15, 23, 42);
  let y = 37;

  // Scenario Title & Meta
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(estimate.workload.name, 14, y);
  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Generated: ${new Date(estimate.generatedAt).toLocaleString("en-IN")}${
      shareUrl ? `  |  Share URL: ${shareUrl}` : ""
    }`,
    14,
    y
  );
  y += 6;

  if (estimate.workload.description) {
    const descLines = doc.splitTextToSize(estimate.workload.description, pageWidth - 28);
    doc.text(descLines, 14, y);
    y += descLines.length * 4.5 + 3;
  }

  // Recommendation Highlight Box
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(14, y, pageWidth - 28, 22, 2, 2, "FD");
  doc.setTextColor(29, 78, 216);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(
    `Recommended Architecture: ${estimate.recommendation.serviceModel} on ${estimate.recommendation.deploymentModel} Cloud`,
    18,
    y + 7.5
  );
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const topReason =
    estimate.recommendation.serviceReasons[0] ||
    estimate.recommendation.deploymentReasons[0] ||
    "";
  const reasonLines = doc.splitTextToSize(topReason, pageWidth - 36);
  doc.text(reasonLines.slice(0, 2), 18, y + 13.5);
  y += 28;

  // Workload Inputs & System Parameters
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("1. Workload Profile & System Parameters", 14, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    head: [["Workload Input", "Value", "System Parameter", "Value"]],
    body: [
      [
        "Users",
        estimate.workload.users.toLocaleString("en-IN"),
        "Target Utilisation",
        `${Math.round(estimate.parameters.targetUtilisation * 100)}% per instance`,
      ],
      [
        "Peak Traffic (req/s)",
        `${estimate.trafficStats.peakRps} req/s at ${formatHour(estimate.trafficStats.peakHour)}`,
        "Minimum Instances",
        `${estimate.parameters.minInstances} per hour`,
      ],
      [
        "Storage / Data-out",
        `${estimate.workload.storageGb} GB / ${estimate.workload.dataOutGb} GB`,
        "Scale-up Delay",
        `${estimate.parameters.scaleUpDelayHours} hour`,
      ],
      [
        "OS Control / Campus Data",
        `${estimate.workload.needsOsControl ? "Yes" : "No"} / ${
          estimate.workload.dataOnCampus ? "Yes" : "No"
        }`,
        "Billing Month",
        `${estimate.parameters.monthDays} days (${estimate.parameters.monthHours} hrs)`,
      ],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Monthly Cost Comparison Table
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("2. Monthly Cost Comparison (Compute, Storage & Transfer)", 14, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    theme: "striped",
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [29, 78, 216], textColor: 255 },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right", fontStyle: "bold" },
    },
    head: [["Option", "Compute", "Storage", "Data Transfer", "Total / Month"]],
    body: estimate.costs.ordered.map((row) => [
      row.label,
      pdfInr(row.computeCostInr),
      pdfInr(row.storageCostInr),
      pdfInr(row.transferCostInr),
      pdfInr(row.totalMonthlyInr),
    ]),
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Bonus Highlights: Mixed Plan & Break-even
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("3. Optimization & Break-Even Insights", 14, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [5, 150, 105], textColor: 255 },
    head: [["Metric", "Result"]],
    body: [
      [
        "Optimal Mixed Plan (Bonus)",
        `${estimate.mixedPlan.reservedCount} reserved (${estimate.mixedPlan.vmSizeLabel}) + on-demand burst = ${pdfInr(
          estimate.mixedPlan.totalComputeMonthlyInr
        )}/mo compute`,
      ],
      [
        "Mixed Savings vs On-Demand / Reserved",
        `${pdfInr(estimate.mixedPlan.savingsVsOnDemandInr)}/mo (${formatPercent(
          estimate.mixedPlan.savingsVsOnDemandPct
        )}) vs On-Demand | ${pdfInr(
          estimate.mixedPlan.savingsVsReservedInr
        )}/mo vs Reserved`,
      ],
      [
        "On-Premise Break-Even vs Best Cloud",
        estimate.breakEven.breakEvenVsBestCloudMonth
          ? `Month ${estimate.breakEven.breakEvenVsBestCloudMonth} (against ${estimate.breakEven.bestCloudOptionLabel})`
          : `Does not break even within typical horizon (monthly ongoing cost exceeds ${estimate.breakEven.bestCloudOptionLabel})`,
      ],
      [
        "Elasticity Over-Provisioning Waste",
        `${formatPercent(estimate.elasticity.overProvisioningWastePct)} wasted if fixed for peak`,
      ],
      [
        "Money Saved by Elastic Scaling",
        `${pdfInr(estimate.elasticity.monthlySavedByScalingInr)} / month (${estimate.elasticity.targetLabel})`,
      ],
      [
        "SLA Breach Hours (1h Scale-Up Delay)",
        `${estimate.elasticity.slaBreachCount} hour(s)${
          estimate.elasticity.slaBreachCount > 0
            ? ": " + estimate.elasticity.slaBreaches.map((b) => b.hourLabel).join(", ")
            : " (none)"
        }`,
      ],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Recommendation reasoning page or bottom block
  if (y > 235) {
    doc.addPage();
    y = 20;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("4. Recommendation Reasoning", 14, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  const reasons = [
    ...estimate.recommendation.serviceReasons.map((r) => `• [Service] ${r}`),
    ...estimate.recommendation.deploymentReasons.map((r) => `• [Deployment] ${r}`),
  ];
  for (const line of reasons) {
    const wrapped = doc.splitTextToSize(line, pageWidth - 28);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 4.2 + 1.5;
  }

  // SLA Breach Table if any exist
  if (estimate.elasticity.slaBreaches.length > 0) {
    if (y > 220) {
      doc.addPage();
      y = 20;
    }
    y += 4;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("5. SLA Breach Hours Detail (1-Hour Scale-Up Delay)", 14, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      theme: "striped",
      styles: { fontSize: 8.2, cellPadding: 2.2 },
      headStyles: { fillColor: [220, 38, 38], textColor: 255 },
      head: [
        ["Hour", "Traffic (req/s)", "Needed", "Active", "Shortfall", "Utilisation", "Severity"],
      ],
      body: estimate.elasticity.slaBreaches.map((b) => [
        b.hourLabel,
        String(b.rps),
        String(b.neededInstances),
        String(b.activeInstances),
        `-${b.shortfallInstances}`,
        formatPercent(b.activeUtilisationPct),
        b.severity === "overload" ? "Hard Overload (>100%)" : "Target SLA (>70%)",
      ]),
    });
  }

  // Footer disclaimer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `CloudWise · ABES Cloud Hackathon 2026 · Simulated costs only · Page ${p} of ${totalPages}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 8,
      { align: "center" }
    );
  }

  const slug = estimate.workload.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  doc.save(`cloudwise-${slug || "scenario"}.pdf`);
}
