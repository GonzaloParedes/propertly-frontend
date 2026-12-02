import type { Cobro, Plan, Suscripcion } from "@/lib/suscripcion";

/** Un propietario en Basic con 1 de 2 contratos y la prueba disponible. */
export const SUB_BASIC: Suscripcion = {
  plan: "BASIC",
  status: "ACTIVE",
  billingPeriod: null,
  billableExtraContracts: 0,
  limit: 2,
  activeContracts: 1,
  trialAvailable: true,
  trialEndsAt: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  pastDueSince: null,
  nextCharge: null,
  simulatedBilling: true,
  paymentMethodOnFile: false,
  scheduledPlan: null,
  scheduledBillingPeriod: null,
};

export const SUB_PRO: Suscripcion = {
  ...SUB_BASIC,
  plan: "PRO",
  billingPeriod: "MONTHLY",
  limit: 10,
  activeContracts: 3,
  trialAvailable: false,
  currentPeriodEnd: "2026-12-23",
  nextCharge: { amount: 15000, date: "2026-12-23" },
  paymentMethodOnFile: true,
};

/** Ultra no tiene tope: `limit` es null y los contratos por encima de los 20 incluidos se cobran. */
export const SUB_ULTRA: Suscripcion = {
  ...SUB_PRO,
  plan: "ULTRA",
  limit: null,
  activeContracts: 23,
  billableExtraContracts: 3,
  nextCharge: { amount: 40000, date: "2026-12-23" },
};

export const PLANES_API: Plan[] = [
  { code: "BASIC", includedContracts: 2, maxContracts: 2, monthly: { baseAmount: 0, extraContractAmount: 0 }, yearly: { baseAmount: 0, extraContractAmount: 0 } },
  { code: "PRO", includedContracts: 10, maxContracts: 10, monthly: { baseAmount: 15000, extraContractAmount: 0 }, yearly: { baseAmount: 150000, extraContractAmount: 0 } },
  { code: "ULTRA", includedContracts: 20, maxContracts: null, monthly: { baseAmount: 25000, extraContractAmount: 5000 }, yearly: { baseAmount: 250000, extraContractAmount: 50000 } },
];

export const COBROS: Cobro[] = [
  { id: 2, amount: 15000, periodStart: "2026-11-23", periodEnd: "2026-12-23", status: "APPROVED", simulated: true, createdAt: "2026-11-23T15:00:00Z" },
  { id: 1, amount: 15000, periodStart: "2026-10-23", periodEnd: "2026-11-23", status: "DECLINED", simulated: true, createdAt: "2026-10-23T15:00:00Z" },
];
