// --- Auth ---

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  taxId: string;
  phoneNumber: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export interface ConfirmEmailRequest {
  token: string;
}

export interface ResendVerificationRequest {
  email: string;
}

// --- Users ---

export interface UserResponse {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  taxId?: string;
  realEstateAgency?: boolean;
  phoneNumber?: string;
}

/**
 * Es un reemplazo total, no un patch: los cuatro campos son @NotBlank en el
 * backend, así que cambiar sólo el teléfono obliga a reenviar el resto.
 */
export interface UserUpdateRequest {
  firstName: string;
  lastName: string;
  taxId: string;
  phoneNumber: string;
}

// --- Tenants ---

/**
 * Persona física (`legalEntity` ausente o false): nombre y apellido obligatorios.
 * Persona jurídica: razón social (`businessName`) obligatoria, sin nombre ni apellido.
 * El backend descarta los campos del otro tipo (ALQ-191).
 */
export interface TenantRequest {
  firstName?: string | null;
  lastName?: string | null;
  taxId?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
  legalEntity?: boolean;
  businessName?: string | null;
}

/** Controlled input values; empty optional fields are accepted by the API. */
export interface TenantFormValues {
  legalEntity: boolean;
  firstName: string;
  lastName: string;
  businessName: string;
  taxId: string;
  email: string;
  phoneNumber: string;
}

/** Lo mínimo para nombrar a un inquilino: ver `nombreDeInquilino`. */
export interface NombreDeInquilino {
  firstName?: string | null;
  lastName?: string | null;
  legalEntity?: boolean;
  businessName?: string | null;
}

export interface TenantResponse extends NombreDeInquilino {
  id: number;
  firstName: string | null;
  lastName: string | null;
  taxId?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
  /** Razón social si es persona jurídica; si no, «nombre apellido». */
  displayName?: string;
}

/** `GET /tools/credit-check`: el resultado del BCRA para cualquier CUIT/CUIL (ALQ-145). */
export type CreditCheckResponse = Omit<TenantCreditCheckResponse, "denominacionMismatch">;

export interface TenantCreditCheckResponse {
  noDebtsReported: boolean;
  denominacion?: string | null;
  denominacionMismatch: boolean;
  worstSituation?: number | null;
  entityCount?: number | null;
  totalAmountPesos?: number | null;
  hasLegalSituation: boolean;
  hasJudicialProcess: boolean;
  latestPeriod?: string | null;
}

// --- Herramientas (ALQ-145) ---

export type PriceIndex = "ICL" | "IPC";

/** Los meses van como `yyyy-MM` («2026-05»), igual en el pedido y en la respuesta. */
export interface RentIncreaseParams {
  index: PriceIndex;
  amount: number;
  lastAdjustment: string;
  frequencyMonths: number;
}

export interface RentIncreaseMonthlyRate {
  period: string;
  /** Tasa del mes en porcentaje, como la publica el índice. */
  rate: number;
  /** El mes todavía no estaba publicado y repite la tasa del anterior. */
  estimated: boolean;
}

export interface RentIncreaseResponse {
  index: PriceIndex;
  amount: number;
  lastAdjustment: string;
  frequencyMonths: number;
  /** Mes desde el que rige el nuevo alquiler. */
  effectiveFrom: string;
  /** Aumento acumulado en porcentaje, redondeado a dos decimales. */
  increasePercentage: number;
  increaseAmount: number;
  newAmount: number;
  lastMonthEstimated: boolean;
  months: RentIncreaseMonthlyRate[];
}

/** `POST /tools/rent-estimate`: una propiedad que no está cargada, con lo mínimo. */
export interface RentEstimateToolRequest {
  city?: string | null;
  province?: string | null;
  latitude: number;
  longitude: number;
  bedrooms?: number | null;
  bathrooms?: number | null;
  coveredArea: number;
  category?: PropertyCategory | null;
  currency: Currency;
}

// --- Properties ---

// Las ocho de la lista de producto. Las cuatro últimas llegaron con la rama
// `codex/frontend-integration-lots` (P1-3); antes había que ofrecer sólo cuatro.
export type PropertyCategory =
  | "PH"
  | "HOUSE"
  | "APARTMENT"
  | "COMMERCIAL_PREMISES"
  | "OFFICE"
  | "GARAGE"
  | "LAND"
  | "OTHER";

/**
 * El contrato vigente de la propiedad, reducido. Evita traerse `/contracts`
 * entero para saber si una propiedad está alquilada (P0-7).
 */
export interface ActiveContractSummary {
  id: number;
  currentRent: number;
  /** La del contrato. Ausente = ARS (backends anteriores a ALQ-187). */
  currency?: Currency;
  status: ContractStatus;
}

export interface PropertyRequest {
  street: string;
  number: string;
  floorUnit?: string;
  city: string;
  province: string;
  postalCode?: string;
  /**
   * Obligatorias desde ALQ-92: toda propiedad tiene ubicación. El propietario la
   * verifica/corrige en el mapa del alta/edición, así que el par siempre viaja.
   * El backend valida el rango de cada una por separado ([-90,90] / [-180,180]).
   */
  latitude: number;
  longitude: number;
  tenantId?: number;
  bedrooms?: number;
  bathrooms?: number;
  coveredArea?: number;
  petsAllowed?: boolean;
  furnished?: boolean;
  category: PropertyCategory;
}

export interface PropertyResponse {
  id: number;
  street: string;
  number: string;
  floorUnit?: string;
  city: string;
  province: string;
  postalCode?: string;
  /** Obligatorias desde ALQ-92: toda propiedad tiene ubicación. */
  latitude: number;
  longitude: number;
  /** Decoración heredada: no se sincroniza con nada. El inquilino sale del
   *  contrato. Confirmado por el backend el 17/09/2026. */
  tenant?: TenantResponse;
  bedrooms?: number;
  bathrooms?: number;
  coveredArea?: number;
  petsAllowed?: boolean;
  furnished?: boolean;
  category: PropertyCategory;
  /**
   * `null` cuando la propiedad no tiene contrato vigente — el backend manda el
   * campo siempre, con valor nulo. Verificado contra la instancia el 28/09/2026.
   * Ausente (`undefined`) sólo contra un build anterior a
   * `codex/frontend-integration-lots`, y esa diferencia es la que deja
   * distinguir «sin alquilar» de «el backend no me lo dijo».
   */
  activeContract?: ActiveContractSummary | null;
  /** Instante ISO-8601. `null` si no está archivada. */
  archivedAt?: string | null;
  /** `true` cuando hay al menos un período ABL en estado UNPAID (ALQ-207). */
  unpaidAbl?: boolean;
}

// --- ABL (ALQ-207) ---

export type AblJurisdiction = "CABA_AGIP" | "PBA_ARBA";
export type AblStatus = "PAID" | "UNPAID" | "UNKNOWN";
export type AblPayer = "TENANT" | "LANDLORD";

export interface AblResponse {
  jurisdiction: AblJurisdiction | null;
  partida: string | null;
  verificationDigit: string | null;
  unpaidAbl: boolean;
}

export interface AblPeriodResponse {
  /** Mes en formato `YYYY-MM`. */
  period: string;
  status: AblStatus;
  payer: AblPayer;
  hasReceipt: boolean;
  receiptFileName: string | null;
  receiptContentType: string | null;
  receiptSize: number | null;
  createdAt: string;
  updatedAt: string;
}

// --- Rent estimate (ALQ-45) ---

// Cuánta confianza da la estimación, según cuántos comparables la respaldan.
export type PriceConfidence = "LOW" | "MEDIUM" | "HIGH";

// De qué portal salió un comparable. `OTHER` es la red de seguridad para lo que
// el scraper traiga nuevo. Espeja el enum `ListingSource` del backend.
export type ListingSource =
  | "ZONAPROP"
  | "ARGENPROP"
  | "MERCADO_LIBRE"
  | "PROPERATI"
  | "REMAX"
  | "OTHER";

// Un aviso de mercado que respaldó la estimación, tal como se muestra. `comparable`
// marca el subconjunto que el modelo señala como más parecido a la propiedad (los
// que el front distingue en la lista y el mapa); el resto viaja igual porque todos
// se usaron en la predicción. Todo después de `currency` es opcional: una fuente
// real puede no publicar un campo, y las coordenadas faltan cuando la propiedad no
// tiene ubicación que las ancle.
export interface ComparableListing {
  source: ListingSource;
  title: string;
  monthlyRent: number;
  currency: Currency;
  coveredArea?: number | null;
  bedrooms?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  url?: string | null;
  /** `true` para los más parecidos a la propiedad, que el front resalta. */
  comparable: boolean;
}

// Respuesta de `GET /properties/{id}/rent-estimate`. Un alquiler mensual
// sugerido, con el rango que lo enmarca y cuántos avisos se consideraron. Es
// una referencia, nunca un precio fijo. Lo produce el servicio predictor.
export interface RentEstimate {
  estimatedMonthlyRent: number;
  currency: Currency;
  range: { low: number; high: number };
  /** Cuántos avisos entrenaron el modelo (= `listings.length`). */
  listingsConsidered: number;
  /**
   * Todos los avisos usados en la predicción. Los marcados con `comparable: true`
   * son los más parecidos a la propiedad; el front los muestra todos y distingue
   * a los comparables del resto.
   */
  listings: ComparableListing[];
  /**
   * La ubicación de la propiedad estimada, para anclar el mapa. `null` cuando la
   * propiedad nunca se geocodificó (ver ALQ-92, que garantiza coordenadas).
   */
  subjectLocation: { latitude: number; longitude: number } | null;
  confidence: PriceConfidence;
  /** Instante ISO-8601 en que se calculó la estimación. */
  estimatedAt: string;
}

// --- Contracts ---

/** `NONE`: el alquiler no se ajusta nunca (ALQ-188); va sin frecuencia, índice ni valor. */
export type IncrementMethod = "FIXED_PERCENTAGE" | "FIXED_AMOUNT" | "INDEX" | "NONE";
export type ContractStatus = "ACTIVE" | "SCHEDULED" | "TERMINATED" | "EXPIRED" | "SUPERSEDED";

export type Currency = "ARS" | "USD";

// Tres, no las cinco que ofrecía `ContractForm`: no existen aval bancario ni
// «otro». Ver el pendiente de P1-4 en docs/backend/.
export type GuaranteeType = "PERSONAL" | "PROPERTY" | "SURETY_INSURANCE";

/**
 * Cada tipo usa sólo sus campos: el backend rechaza uno que no le corresponde
 * (`GUARANTEE_FIELD_NOT_ALLOWED`). Un contrato lleva hasta tres, y al actualizar
 * la lista reemplaza a la anterior.
 */
export interface GuaranteeRequest {
  type: GuaranteeType;
  /** PERSONAL y PROPERTY: obligatorio. */
  fullName?: string;
  taxId?: string;
  phoneNumber?: string;
  email?: string;
  address?: string;
  /** Sólo PERSONAL. */
  employer?: string;
  /** Sólo PROPERTY: obligatoria. */
  propertyAddress?: string;
  propertyRegistry?: string;
  /** Sólo SURETY_INSURANCE: obligatoria. */
  insurerName?: string;
  policyNumber?: string;
}

export type GuaranteeResponse = GuaranteeRequest;

// `SHARED`, no `SPLIT`: pedimos uno y mandaron el otro. Manda el backend.
export type CommissionPayer = "LANDLORD" | "TENANT" | "SHARED";

/** Un aumento ya aplicado. La ventana del índice sólo viene en contratos INDEX. */
export interface RentIncrementResponse {
  periodNumber: number;
  appliedAt: string;
  sourceValue: number;
  resultingRent: number;
  indexWindowStartPeriod?: string;
  indexWindowEndPeriod?: string;
}

/** El enlace del portal, para copiarlo sin reenviar el mail. */
export interface TenantAccessResponse {
  url: string;
}

export interface ContractRequest {
  propertyId: number;
  tenantId: number;
  initialRentAmount: number;
  startDate: string;
  termMonths: number;
  /** Día de vencimiento. El backend lo acota a 1–28: febrero fija el techo. */
  dueDay: number;
  incrementMethod: IncrementMethod;
  /** Obligatoria salvo con `NONE`, que la prohíbe. */
  incrementFrequencyMonths?: number;
  incrementIndexName?: string;
  incrementValue?: number;
  /** Ausente = ARS. El backend no la exige y las cuotas heredan la del contrato. */
  currency?: Currency;
  depositAmount?: number;
  /** Obligatoria si hay `depositAmount` y prohibida si no lo hay. Independiente de `currency`. */
  depositCurrency?: Currency;
  /** Hasta tres. Ausente en un contrato sin garantías. */
  guarantees?: GuaranteeRequest[];
  /** 0 a 100. */
  commissionPercent?: number;
  commissionPayer?: CommissionPayer;
  /** Cómo se cobra el atraso, con su unidad. Ausente = el contrato no define punitorios. */
  lateFeeMethod?: LateFeeMethod;
  /** Porcentaje o monto según el método: ver `LateFeeMethod`. */
  lateFeeValue?: number;
  lateFeeGraceDays?: number;
  autoRenewal?: boolean;
  terminationNoticeMonths?: number;
  earlyTerminationPenalty?: number;
  /** Sólo al crear, y obligatorio si el contrato ya tiene cuotas con vencimiento anterior a hoy. */
  elapsed?: ElapsedDecision;
}

/** Las condiciones de un contrato, sin sus participantes: viajan aparte en el alta en un solo paso. */
export type ContractTerms = Omit<ContractRequest, "propertyId" | "tenantId" | "elapsed">;

/** Exactamente uno de los dos: una propiedad que ya existe, o los datos de una nueva. */
export type PropertySelection = { id: number; new?: never } | { id?: never; new: PropertyRequest };
export type TenantSelection = { id: number; new?: never } | { id?: never; new: TenantRequest };

/**
 * `POST /contracts/onboarding`: crea propiedad, inquilino y contrato juntos, o nada. Valida todo
 * antes y ubica cada error con un prefijo (`property.`, `tenant.`, `contract.`).
 * No acepta `tenantNotificationsEnabled`: el alta queda con los avisos apagados.
 */
export interface ContractOnboardingRequest {
  property: PropertySelection;
  tenant: TenantSelection;
  contract: ContractTerms;
  elapsed?: ElapsedDecision;
  /** El borrador del que sale el contrato: el backend lo borra y pasa su PDF al contrato. */
  draftId?: number;
}

/** Hasta qué mes se cobraron las cuotas transcurridas. */
export interface ElapsedDecision {
  /** «2026-08», o null si todavía no se cobró ninguna. */
  paidThrough: string | null;
}

export interface ContractResponse {
  id: number;
  property: PropertyResponse;
  tenant: TenantResponse;
  initialRentAmount: number;
  startDate: string;
  termMonths: number;
  dueDay: number;
  endDate: string;
  actualEndDate?: string;
  status: ContractStatus;
  incrementMethod: IncrementMethod;
  /** Obligatoria salvo con `NONE`, que la prohíbe. */
  incrementFrequencyMonths?: number;
  incrementIndexName?: string;
  incrementValue?: number;
  /** Ausente = ARS. El backend no la exige y las cuotas heredan la del contrato. */
  currency?: Currency;
  depositAmount?: number;
  /** `null` si y sólo si no hay `depositAmount`. */
  depositCurrency?: Currency | null;
  /** Hasta tres. Ausente en un contrato sin garantías. */
  guarantees?: GuaranteeResponse[];
  /** 0 a 100. */
  commissionPercent?: number;
  commissionPayer?: CommissionPayer;
  /** Cómo se cobra el atraso, con su unidad. Ausente = el contrato no define punitorios. */
  lateFeeMethod?: LateFeeMethod;
  /** Porcentaje o monto según el método: ver `LateFeeMethod`. */
  lateFeeValue?: number;
  lateFeeGraceDays?: number;
  autoRenewal?: boolean;
  terminationNoticeMonths?: number;
  earlyTerminationPenalty?: number;
  currentRent: number;
  /** Cuándo se aplica el próximo aumento. Lo calcula el backend (P0-3). */
  nextIncrementDate?: string;
  /** Sólo cuando es calculable: en un contrato por índice sin valor publicado no viene. */
  nextIncrementRent?: number;
  /**
   * Si el inquilino recibe aviso de ese aumento (ALQ-181). Hoy el backend siempre manda `false`: todavía
   * no existe el aviso de aumento al inquilino. Un backend anterior no lo manda: se lee como `false`.
   */
  nextIncrementNotifiesTenant?: boolean;
  /**
   * `true` cuando `nextIncrementRent` es una estimación (índice todavía sin publicar), no el importe
   * definitivo (ALQ-181). Ausente se lee como `false`.
   */
  nextIncrementRentEstimated?: boolean;
  documentFileName?: string;
  documentContentType?: string;
  documentSizeBytes?: number;
  /** Instante ISO-8601. */
  documentUploadedAt?: string;
  predecessorContractId?: number;
  successorContractId?: number;
  /**
   * Avisos por correo al inquilino (vencimientos, ajustes). Los contratos nuevos nacen
   * en false; los que ya existían quedaron en true. No viaja en el alta: se cambia con
   * `PUT /contracts/{id}/tenant-notifications`.
   */
  tenantNotificationsEnabled: boolean;
}

export interface ContractTerminateRequest {
  terminationDate: string;
}

export interface ContractListParams {
  propertyId?: number;
  tenantId?: number;
}

// --- Payments ---

// El commit bb50542 del backend movió el pago: dejó de colgar del contrato y
// pasó a colgar de la cuota, y sus estados no son los de la cuota. Tipos
// corregidos el 30/08/2026; los métodos de `backend-client.ts`, el 07/09/2026
// al construir Cobranzas — ya no queda deuda en este grupo.
export type PaymentStatus = "AWAITING_CONFIRMATION" | "CONFIRMED" | "REJECTED";

/** Quién cargó el pago. ONBOARDING: lo registró el alta de un contrato en curso, sin comprobante. */
export type PaymentOrigin = "TENANT" | "LANDLORD" | "ONBOARDING";

export interface PaymentResponse {
  id: number;
  invoiceId: number;
  status: PaymentStatus;
  submittedByTenant: boolean;
  origin?: PaymentOrigin;
  /** Falso en un pago de ONBOARDING: no hay archivo que bajar. */
  hasReceipt?: boolean;
  receiptFileName?: string;
  receiptContentType?: string;
  receiptSizeBytes?: number;
  /** Instante ISO-8601 en que se subió el comprobante (P0-4). */
  submittedAt?: string;
  /** Sólo en un pago REJECTED, y sólo si el propietario escribió un motivo. */
  rejectionReason?: string;
}

/** El motivo es opcional: `POST /payments/{id}/reject` acepta body vacío. */
export interface PaymentRejectionRequest {
  reason?: string;
}

// --- Invoices ---

export type InvoiceStatus = "PENDING" | "DUE" | "PAID";
export type AdjustmentKind = "DISCOUNT" | "SURCHARGE";
export type AdjustmentValueType = "FIXED_AMOUNT" | "PERCENTAGE";

export type LateFeeMethod =
  | "PERCENT_PER_DAY"
  | "PERCENT_PER_MONTH"
  | "PERCENT_PER_YEAR"
  | "FIXED_PER_DAY"
  | "FIXED_ONCE";

/**
 * NOT_STARTED: aún en los días de gracia. ACCRUING: corre cada día. FROZEN: hay un comprobante
 * enviado que congela el importe en su fecha. SETTLED: la cuota se pagó y el recargo quedó firme.
 */
export type LateFeeState = "NOT_STARTED" | "ACCRUING" | "FROZEN" | "SETTLED";

/** Lo calcula el backend al leer la cuota. El front sólo lo muestra: nunca lo recalcula. */
export interface LateFeeResponse {
  method: LateFeeMethod;
  value: number;
  /** Primer día con recargo, ya descontados los días de gracia. */
  accruesFrom: string;
  /** Fecha (Argentina) a la que está calculado `amount`. */
  asOf: string;
  daysLate: number;
  amount: number;
  /** Lo que sería `amount` mañana. Igual a `amount` cuando no corre más. */
  nextDayAmount: number;
  state: LateFeeState;
  /** El propietario fijó o perdonó el recargo a mano. */
  overridden: boolean;
}

export interface LateFeeOverrideRequest {
  /** De 0 al recargo contractual de hoy; con 0 se perdona. */
  amount: number;
}

export interface AdjustmentResponse {
  id: number;
  name: string;
  kind: AdjustmentKind;
  valueType: AdjustmentValueType;
  value: number;
}

export interface InvoiceResponse {
  id: number;
  contractId: number;
  /** La del contrato: una cuota no tiene moneda propia. Ausente = ARS. */
  currency?: Currency;
  period: string;
  dueDate: string;
  baseAmount: number;
  total: number;
  /** `total` más el recargo por atraso: lo que se adeuda hoy. */
  amountDue: number;
  /** Null si el contrato no define punitorios. */
  lateFee: LateFeeResponse | null;
  status: InvoiceStatus;
  confirmed: boolean;
  adjustments: AdjustmentResponse[];
  payments: PaymentResponse[];
}

/** Intervalo inclusivo de un contrato efectivo en la cadena del inquilino. */
export interface TenantCalendarCoverage {
  startDate: string;
  effectiveEndDate: string;
}

/**
 * La lectura unificada del portal: el backend decide si la cuota admite un
 * comprobante aun cuando pertenezca a un contrato predecesor ya reemplazado.
 */
export interface TenantCalendarInvoiceResponse extends InvoiceResponse {
  canSubmitPayment: boolean;
}

/** Importe proyectado, todavía no emitido ni confirmado como cuota. */
export interface TenantCalendarPreInvoiceResponse {
  contractId: number;
  /** La del contrato. Ausente = ARS. */
  currency?: Currency;
  period: string;
  amount: number;
}

export interface TenantCalendarResponse {
  /** Identidad mínima, derivada de la sesión del enlace para el encabezado. */
  tenant: NombreDeInquilino & { displayName?: string };
  coverage: TenantCalendarCoverage[];
  invoices: TenantCalendarInvoiceResponse[];
  preInvoices: TenantCalendarPreInvoiceResponse[];
}

export interface InvoiceAdjustmentRequest {
  name: string;
  kind: AdjustmentKind;
  valueType: AdjustmentValueType;
  value: number;
}

export interface SchemaChangeRequest {
  rentBaseline: number;
  dueDay: number;
  incrementMethod: IncrementMethod;
  /** Obligatoria salvo con `NONE`, que la prohíbe. */
  incrementFrequencyMonths?: number;
  incrementIndexName?: string;
  incrementValue?: number;
}

/**
 * Las condiciones nuevas más el mes desde el que rigen. `effectiveFrom` es el
 * primer día de un mes posterior al corriente («2026-10-01»); cualquier otro
 * día es un 400. Es el endpoint de contrato, no el de cuota.
 */
export interface ScheduledSchemaChangeRequest extends SchemaChangeRequest {
  effectiveFrom: string;
}

/**
 * `period` no se combina con `periodFrom`/`periodTo`: mandar ambos es un 400.
 * Las tres son fechas ISO completas («2026-08-01»), no «2026-08»: el backend
 * las parsea como `LocalDate`. Se usa el día 1 porque el período es el mes.
 */
export interface InvoiceListParams {
  contractId?: number;
  tenantId?: number;
  period?: string;
  periodFrom?: string;
  periodTo?: string;
  /** Repetible. Vacío es un 400. */
  status?: InvoiceStatus[];
}

// --- Pre-invoices ---

/**
 * La proyección de una cuota futura. Que no venga la del período es la forma en
 * que el backend dice «todavía no se puede saber»: para un contrato por índice
 * sin valor publicado, la fila no existe. No hay `amount: null` (P0-2).
 */
export interface PreInvoiceResponse {
  contractId: number;
  /** La del contrato. Ausente = ARS. */
  currency?: Currency;
  period: string;
  amount: number;
}

/** Mismas reglas de período que `InvoiceListParams`. */
export interface PreInvoiceListParams {
  contractId?: number;
  period?: string;
  periodFrom?: string;
  periodTo?: string;
}

// --- Reminder settings ---

/** Los días están acotados a 0–30 en el backend. */
export interface ReminderSettingsResponse {
  daysBeforeDue: number;
  dueDateReminderEnabled: boolean;
  daysAfterDue: number;
  enabled: boolean;
}

export type ReminderSettingsRequest = ReminderSettingsResponse;

// --- Tenant portal ---

export interface TenantSessionRequest {
  token: string;
}

// --- Address lookup (Pelias detrás del backend) ---

/** `reference` es opaca: sólo sirve para pedirle a `/address-lookup/resolve` el detalle. */
export interface AddressSuggestionResponse {
  reference: string;
  label: string;
}

export interface ResolvedAddressResponse {
  street: string | null;
  number: string | null;
  city: string | null;
  province: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
}

// --- Lectura de contratos desde el PDF (`/contract-imports`) ---

export type ContractImportStatus = "QUEUED" | "PROCESSING" | "READY" | "FAILED" | "ABANDONED" | "COMPLETED";

/**
 * La etapa que el trabajo ya alcanzó. `READING_PAGES` (el OCR local) y `FINDING_DATA` (el modelo)
 * corren en paralelo: el backend informa la que sigue activa, y `FINDING_DATA` primero si ambas.
 */
export type ContractImportStage = "OPENING" | "READING_PAGES" | "FINDING_DATA" | "CHECKING";

/** `UNCERTAIN`: se cortó después de enviar el pedido, y sólo el propietario decide reintentar. */
export type ContractImportFailureReason = "UNCERTAIN" | "EXTRACTION_FAILED" | (string & {});

export type ImportFieldStatus = "LITERAL" | "INFERRED" | "MISSING" | "UNSUPPORTED";

/** Dónde dice el contrato lo que se leyó. `start`/`end` son posiciones en el texto de la página, no en la imagen. */
export interface ImportEvidence {
  page: number;
  quote: string;
  verified: boolean;
  start?: number;
  end?: number;
}

/** Un dato leído, con su estado y de dónde salió. El texto viene de un archivo: es de poca confianza. */
export interface ImportField {
  value: unknown;
  status: ImportFieldStatus;
  evidence: ImportEvidence[];
  note: string | null;
  /** Códigos o frases técnicas en inglés: la pantalla las traduce, nunca las muestra tal cual. */
  validation: string[];
}

/** Una cláusula que la app no puede representar. `reason` es, por ejemplo, `MULTIPLE_TENANTS`. */
export interface ImportUnsupported {
  field: string;
  reason: string;
  evidence: ImportEvidence[];
}

/** Sugerencias, nunca cambios automáticos: la propiedad o el inquilino que el propietario ya tiene. */
export interface ImportMatches {
  property?: { id: number; by: "ADDRESS" };
  tenant?: { id: number; by: "TAX_ID" };
}

export interface ContractImportResponse {
  id: number;
  status: ContractImportStatus;
  stage: ContractImportStage | null;
  pagesDone: number | null;
  pagesTotal: number | null;
  fileName: string | null;
  pages: number | null;
  failureReason: ContractImportFailureReason | null;
  /** Sólo en `READY`, por clave del catálogo: `tenant.firstName`, `rent.initialAmount`… */
  fields: Record<string, ImportField> | null;
  unsupported: ImportUnsupported[] | null;
  matches: ImportMatches | null;
}

/** Qué hizo el propietario con cada dato antes de crear el contrato. */
export type ImportFieldAction = "UNTOUCHED" | "CONFIRMED" | "CORRECTED" | "FILLED";

export interface ContractImportCompletionRequest {
  contractId: number;
  /** Los valores finales, por clave del catálogo. */
  finalValues: Record<string, unknown>;
  fieldActions: Record<string, ImportFieldAction>;
}

/** `GET /contract-imports/quota`: cuántas lecturas le quedan al propietario. */
export interface ContractImportQuotaResponse {
  used: number;
  limit: number;
  available: boolean;
}

// --- Borradores de contrato ---

/** El PDF guardado junto a un borrador. */
export interface ContractDraftDocument {
  fileName: string;
  sizeBytes: number;
  pages: number;
  uploadedAt: string;
}

/**
 * Un borrador como se lista: todo menos el contenido. `version` es la que hay que devolver al
 * guardar; `expiresAt` es cuándo se descarta si nadie lo toca (90 días desde la última edición).
 */
export interface ContractDraftSummary {
  id: number;
  label: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  document: ContractDraftDocument | null;
}

/** El borrador completo. El `payload` es del front: el backend lo guarda sin leerlo. */
export interface ContractDraft extends ContractDraftSummary {
  payload: Record<string, unknown>;
}

export interface ContractDraftRequest {
  /** Cómo se lista: «Lavalle 950 · Pérez». Hasta 160 caracteres. */
  label: string;
  payload: Record<string, unknown>;
}

export interface ContractDraftUpdateRequest extends ContractDraftRequest {
  /** La versión que el cliente vio por última vez. */
  version: number;
}

// --- Borradores de propiedad ---

export interface PropertyDraftSummary {
  id: number;
  label: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface PropertyDraft extends PropertyDraftSummary {
  payload: Record<string, unknown>;
}

export interface PropertyDraftRequest {
  label: string;
  payload: Record<string, unknown>;
}

export interface PropertyDraftUpdateRequest extends PropertyDraftRequest {
  version: number;
}

// --- Reportes del propietario (ALQ-184) ---

export type FeedbackType = "BUG" | "SUGGESTION" | "OTHER";

/** `POST /feedback`: lo que escribe el propietario más el contexto que adjunta el front. */
export interface FeedbackRequest {
  type: FeedbackType;
  description: string;
  pageUrl?: string;
  userAgent?: string;
  errorMessage?: string;
  sentryEventId?: string;
}

// ── Métricas internas para founders (ALQ-250) ───────────────────────────────
// `GET /admin/metrics` (sin prefijo /api). Sólo lectura. Es un tablero interno: el front es
// defensivo y toda hoja puede venir `null` o ausente (se muestra «—»).

export type AdminMetricsRange = "7d" | "30d" | "90d" | "all";

type Metrica = number | null;

export interface AdminMoney {
  amount?: Metrica;
  currency?: string | null;
}

export interface AdminMetricsResponse {
  range: AdminMetricsRange;
  /** ISO UTC; `null` cuando `range` es `all`. */
  from?: string | null;
  to?: string | null;
  generatedAt?: string | null;
  users?: {
    total?: Metrica;
    newInPeriod?: Metrica;
    emailVerified?: Metrica;
    individuals?: Metrica;
    realEstateAgencies?: Metrica;
    activeInPeriod?: Metrica;
    businessActiveInPeriod?: Metrica;
    /** Un punto por día (`YYYY-MM-DD`, hora de Buenos Aires), ascendente y con los días sin actividad en 0. Un backend viejo puede no mandarlo. */
    dailyActiveUsers?: { date: string; count: number }[] | null;
  } | null;
  activation?: {
    usersWithProperty?: Metrica;
    usersWithActiveContract?: Metrica;
    properties?: { total?: Metrica; newInPeriod?: Metrica } | null;
    contracts?: { total?: Metrica; active?: Metrica; newInPeriod?: Metrica } | null;
    avgPropertiesPerActiveUser?: Metrica;
    avgContractsPerActiveUser?: Metrica;
    invoicesInPeriod?: Metrica;
    paymentsInPeriod?: Metrica;
  } | null;
  adoption?: {
    abl?: { propertiesWithPeriods?: Metrica; usersWithPeriods?: Metrica; periodsUpdatedInPeriod?: Metrica } | null;
    aiImports?: { importsInPeriod?: Metrica; usersInPeriod?: Metrica; completedInPeriod?: Metrica } | null;
    tenantPortal?: {
      contractsWithNotificationsEnabled?: Metrica;
      contractsWithAccessLinkSent?: Metrica;
      accessLinksSentInPeriod?: Metrica;
      notificationsSentInPeriod?: Metrica;
    } | null;
  } | null;
  subscriptions?: {
    byPlan?: Partial<Record<"BASIC" | "PRO" | "ULTRA", Metrica>> | null;
    byStatus?: Partial<Record<"ACTIVE" | "TRIALING" | "PAST_DUE" | "PENDING_PAYMENT", Metrica>> | null;
    estimatedMrr?: AdminMoney | null;
    realChargesInPeriod?: (AdminMoney & { count?: Metrica; declinedCount?: Metrica }) | null;
    trialConversion?: { started?: Metrica; converted?: Metrica; trialing?: Metrica; rate?: Metrica } | null;
    cancelAtPeriodEnd?: Metrica;
    pastDue?: Metrica;
  } | null;
  ai?: {
    usageInPeriod?: {
      calls?: Metrica;
      costUsd?: Metrica;
      avgCostPerCallUsd?: Metrica;
      distinctUsers?: Metrica;
      callsByStatus?: Partial<Record<"RESERVED" | "SETTLED", Metrica>> | null;
    } | null;
    budget?: {
      /** `LocalDate` del primer día del mes. */
      currentMonth?: string | null;
      monthlyBudgetUsd?: Metrica;
      spentUsd?: Metrica;
      reservedUsd?: Metrica;
      remainingUsd?: Metrica;
    } | null;
  } | null;
}
