import type { AdminMetricsResponse } from "@/lib/backend-types";

/** Respuesta de ejemplo del contrato de `GET /admin/metrics` (backend PR #95). */
export const METRICAS: AdminMetricsResponse = {
  range: "30d",
  from: "2026-11-02T15:00:00Z",
  to: "2026-12-02T15:00:00Z",
  generatedAt: "2026-12-02T15:00:00Z",
  users: { total: 120, newInPeriod: 14, emailVerified: 98, individuals: 110, realEstateAgencies: 10, activeInPeriod: 61, businessActiveInPeriod: 55,
    dailyActiveUsers: [
      { date: "2026-11-26", count: 4 },
      { date: "2026-11-27", count: 0 },
      { date: "2026-11-28", count: 7 },
      { date: "2026-11-29", count: 3 },
      { date: "2026-11-30", count: 0 },
      { date: "2026-12-01", count: 8 },
      { date: "2026-12-02", count: 5 },
    ],
  },
  activation: {
    usersWithProperty: 80, usersWithActiveContract: 52,
    properties: { total: 190, newInPeriod: 22 },
    contracts: { total: 140, active: 97, newInPeriod: 18 },
    avgPropertiesPerActiveUser: 2.31, avgContractsPerActiveUser: 1.87, invoicesInPeriod: 210, paymentsInPeriod: 140,
  },
  adoption: {
    abl: { propertiesWithPeriods: 12, usersWithPeriods: 7, periodsUpdatedInPeriod: 30 },
    aiImports: { importsInPeriod: 9, usersInPeriod: 6, completedInPeriod: 5 },
    tenantPortal: { contractsWithNotificationsEnabled: 60, contractsWithAccessLinkSent: 64, accessLinksSentInPeriod: 8, notificationsSentInPeriod: 120 },
  },
  subscriptions: {
    byPlan: { BASIC: 100, PRO: 15, ULTRA: 5 },
    byStatus: { ACTIVE: 112, TRIALING: 6, PAST_DUE: 2, PENDING_PAYMENT: 0 },
    estimatedMrr: { amount: 412500, currency: "ARS" },
    realChargesInPeriod: { count: 12, amount: 215000, currency: "ARS", declinedCount: 1 },
    trialConversion: { started: 20, converted: 8, trialing: 6, rate: 0.4 },
    cancelAtPeriodEnd: 2,
    pastDue: 2,
  },
  ai: {
    usageInPeriod: { calls: 14, costUsd: 1.2345, avgCostPerCallUsd: 0.0882, distinctUsers: 6, callsByStatus: { RESERVED: 0, SETTLED: 14 } },
    budget: { currentMonth: "2026-12-01", monthlyBudgetUsd: 10, spentUsd: 2, reservedUsd: 0.5, remainingUsd: 7.5 },
  },
};
