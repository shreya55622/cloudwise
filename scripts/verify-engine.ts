import assert from "node:assert/strict";
import {
  calculateEstimate,
  calculateInstancesNeeded,
  simulateElasticity,
} from "../src/lib/calculator";
import { SYSTEM_PARAMETERS } from "../src/config/cloudwise.config";
import { WORKLOAD_TEMPLATES } from "../src/lib/templates";

console.log("Running CloudWise calculation engine verification...\n");

// 1. Verify system parameters match Page 1 exactly
assert.equal(SYSTEM_PARAMETERS.targetUtilisation, 0.7, "Target utilisation must be 70%");
assert.equal(SYSTEM_PARAMETERS.minInstances, 1, "Minimum instances must be 1");
assert.equal(SYSTEM_PARAMETERS.scaleUpDelayHours, 1, "Scale-up delay must be 1 hour");
assert.equal(SYSTEM_PARAMETERS.monthHours, 720, "Billing month must be 720 hours");

// 2. Verify instance calculation formula: ceiling(rps / (capacity * 0.70)), min 1
assert.equal(calculateInstancesNeeded(0, 100), 1);
assert.equal(calculateInstancesNeeded(70, 100), 1);
assert.equal(calculateInstancesNeeded(71, 100), 2);
assert.equal(calculateInstancesNeeded(140, 200), 1);
assert.equal(calculateInstancesNeeded(141, 200), 2);
assert.equal(calculateInstancesNeeded(280, 400), 1);
assert.equal(calculateInstancesNeeded(281, 400), 2);
assert.equal(calculateInstancesNeeded(105, 150), 1);
assert.equal(calculateInstancesNeeded(106, 150), 2);
console.log("PASS: Instance sizing formula matches Page 1 spec.");

// 3. Verify 1-hour scale-up delay creates SLA breaches on sudden jump
const spikeCurve = [
  10, 10, 10, 10, 10, 10, 10, 10, 10, 10,
  210, // jump from 1 to 3 VM Small instances -> breach at hour 10!
  350, // jump from 3 to 5 VM Small instances -> breach at hour 11!
  140, // drops to 2 -> scales down immediately, no breach
  10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10,
];
const sim = simulateElasticity(spikeCurve, "iaas-small", "IaaS VM Small", 100, 4);
assert.equal(sim.slaBreachCount, 2, "Expected 2 SLA breach hours during 2-hour ramp-up");
assert.equal(sim.slaBreaches[0].hour, 10);
assert.equal(sim.slaBreaches[0].activeInstances, 1);
assert.equal(sim.slaBreaches[0].neededInstances, 3);
assert.equal(sim.slaBreaches[1].hour, 11);
assert.equal(sim.slaBreaches[1].activeInstances, 3);
assert.equal(sim.slaBreaches[1].neededInstances, 5);
assert.ok(sim.overProvisioningWastePct > 50, "Expected high over-provisioning waste");
assert.ok(sim.monthlySavedByScalingInr > 0, "Expected positive monthly savings");
console.log(
  `PASS: Elasticity simulator detected ${sim.slaBreachCount} SLA breach hours, ` +
    `${sim.overProvisioningWastePct}% waste, ₹${sim.monthlySavedByScalingInr}/mo saved.`
);

// 4. Verify all 5 built-in templates produce coherent estimates and recommendations
const byId = Object.fromEntries(WORKLOAD_TEMPLATES.map((t) => [t.id, t.workload]));

const erpEst = calculateEstimate(byId["college-erp"]);
assert.equal(erpEst.recommendation.serviceModel, "PaaS");
assert.equal(erpEst.recommendation.deploymentModel, "Hybrid");
assert.equal(erpEst.costs.onPrem.storageCostInr, 450 * 2);
assert.equal(erpEst.costs.onPrem.transferCostInr, 220 * 5);

const foodEst = calculateEstimate(byId["food-delivery"]);
assert.equal(foodEst.recommendation.serviceModel, "PaaS");
assert.equal(foodEst.recommendation.deploymentModel, "Public");

const flashEst = calculateEstimate(byId["flash-sale"]);
assert.equal(flashEst.recommendation.serviceModel, "IaaS");
assert.equal(flashEst.recommendation.deploymentModel, "Public");

const crmEst = calculateEstimate(byId["startup-saas"]);
assert.equal(crmEst.recommendation.serviceModel, "SaaS");
assert.equal(crmEst.recommendation.deploymentModel, "Public");

const commEst = calculateEstimate(byId["aktu-consortium"]);
assert.equal(commEst.recommendation.serviceModel, "IaaS");
assert.equal(commEst.recommendation.deploymentModel, "Community");

// 5. Verify mixed plan is ALWAYS <= pure on-demand and <= pure reserved for the same VM size
for (const tpl of WORKLOAD_TEMPLATES) {
  const est = calculateEstimate(tpl.workload);
  const vmSummary = est.iaasSizes.find((s) => s.vmSizeId === est.mixedPlan.vmSizeId)!;
  assert.ok(
    est.mixedPlan.totalComputeMonthlyInr <= vmSummary.onDemandMonthlyComputeInr + 0.01,
    `Mixed plan exceeded on-demand for ${tpl.id}`
  );
  assert.ok(
    est.mixedPlan.totalComputeMonthlyInr <= vmSummary.reservedMonthlyComputeInr + 0.01,
    `Mixed plan exceeded reserved for ${tpl.id}`
  );
  console.log(
    `PASS [${tpl.id}]: ${est.recommendation.serviceModel}/${est.recommendation.deploymentModel} | ` +
      `Cheapest=${est.costs.ordered[0].shortLabel} (₹${Math.round(est.costs.ordered[0].totalMonthlyInr)}/mo) | ` +
      `Mix=${est.mixedPlan.reservedCount}R/${est.mixedPlan.maxInstancesNeeded} | ` +
      `BreakEven=${est.breakEven.breakEvenVsBestCloudMonth ?? "Never"}`
  );
}

// 6. Verify Private deployment when dataOnCampus=true and steady traffic
const steadyCampus = {
  ...byId["college-erp"],
  name: "Steady Campus Archive",
  trafficCurve: new Array(24).fill(100),
};
const privateEst = calculateEstimate(steadyCampus);
assert.equal(privateEst.recommendation.deploymentModel, "Private");
console.log("PASS: Steady campus workload correctly recommends Private deployment.");

console.log("\nAll CloudWise engine checks PASSED!");
