import type { ServiceConfiguration } from '../config/configuration';
import { renderUsd } from '../costing/cost-engine';
import type { PlanCatalogue } from '../costing/plan-catalogue';
import { planOf } from '../costing/plan-catalogue';
import type { ReadLayer } from '../database/read-layer';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import type { TenantStateReader } from '../identity/tenant-state';
import { pageSizeOf } from '../http/page-size';
import type { UsageLedger } from '../metering/usage-ledger';
import type { UsageEvent } from '../metering/usage-ledger-types';
import type { UsageAdjustments, UsageAdjustment } from '../metering/usage-adjustments';
import type { CreditNotes } from './credit-notes';
import { periodLimits } from '../quota/plan-changes';
import { findSubscription } from '../quota/subscription';
import type { AuditStore } from '../operations/audit-store';
import { periodCode } from '../reporting/report-envelope';
import { resolvePeriod, boundsOf } from '../reporting/usage-report-terms';
import { invoiceNumber, shortTenant } from './invoice-number';
import type { InvoiceStore } from './invoice-store';
import type { InvoiceRow } from './invoice-store';
import { invoicePricing, invoiceView } from './invoice-view';
import type { InvoiceNames } from './invoice-view';
import type { InvoicePricing, InvoiceQuery, InvoiceView as InvoiceDocument } from './invoice-types';

   
                       
  
                                                                                       
                                                                                           
                                                                                       
                                                                    
   
export class InvoiceService {
  constructor(
    private readonly store: InvoiceStore,
    private readonly reads: ReadLayer,
    private readonly ledger: UsageLedger,
    private readonly catalogue: PlanCatalogue,
    private readonly tenants: TenantStateReader,
    private readonly configuration: ServiceConfiguration,
    private readonly adjustments: Pick<UsageAdjustments, 'ofPeriod'>,
    private readonly credits: Pick<CreditNotes, 'totalFor'>,
    private readonly audit?: AuditStore,
  ) {}

     
                                                                                   
    
                                                                                       
                                                                                
                
     
  async finalize(tenantId: string, periodStart: Date): Promise<InvoiceDocument> {
    const existing = await this.store.findByPeriod(tenantId, periodStart);
    if (existing !== undefined) {
      return this.read(tenantId, existing.number);
    }

    const subscription = await findSubscription(this.reads, tenantId);
    if (subscription === undefined) {
      throw new ServiceError('NOT_FOUND', 'The subscription was not found.');
    }

    const catalogue = await this.catalogue.all();
    const plan = planOf(catalogue, subscription.planCode);

    const events = await this.ledger.eventsOf(tenantId, periodStart);
    const corrections = await this.adjustments.ofPeriod(tenantId, periodStart);
    const lines = [
      ...events.map((event) => lineOf(event)),
      ...correctionLines(corrections, events),
    ];

    const subtotalNano = lines.reduce((total, line) => total + line.costNano, 0);
    const overageNano = lines.reduce((total, line) => total + line.overageNano, 0);
    const taxNano = 0;

    const tenant = await this.tenants.read(tenantId);
    const numberOf = (sequence: number): string =>
      invoiceNumber({
        year: periodStart.getUTCFullYear(),
        month: periodStart.getUTCMonth() + 1,
        tenant: shortTenant(tenant.tenant.name),
        sequence,
      });

    const issuedAt = new Date();
    const dueAt = new Date(issuedAt.getTime() + this.configuration.invoiceDueDays * 86_400_000);

    const written = await this.store.write({
      tenantId,
      numberOf,
      periodStart,
      periodEnd: subscription.periodEnd,
      currency: this.configuration.invoiceCurrency,
      planCode: plan.code,
      pricingVersion: plan.prices.version,
      subtotalNano,
      overageNano,
      taxNano,
      totalNano: subtotalNano + overageNano + taxNano,
      issuedAt,
      dueAt,
      lines,
    });

    await this.audit?.record({
      tenantId,
      actorType: 'service',
      action: 'invoice.finalized',
      targetType: 'invoice',
      targetId: written.number,
      after: {
        periodStart: periodStart.toISOString(),
        periodEnd: subscription.periodEnd.toISOString(),
        totalNano: subtotalNano + overageNano + taxNano,
        lines: lines.length,
      },
    });

    return this.read(tenantId, written.number);
  }

                                            
  async read(tenantId: string, number: string): Promise<InvoiceDocument> {
    const invoice = await this.store.findByNumber(tenantId, number);
    if (invoice === undefined) {
      throw new ServiceError('NOT_FOUND', 'The invoice was not found.');
    }
    const lines = await this.store.lines(invoice.id);
    const names = await this.names(tenantId, invoice);

                                                                                      
                                                                                   
    const credited = await this.credits.totalFor(tenantId, invoice.id);
    const view = invoiceView(invoice, lines, names, credited);

    return { ...view, pricing: await this.pricingOf(invoice) };
  }

                                             
  async list(tenantId: string, query: InvoiceQuery): Promise<readonly InvoiceSummary[]> {
    const size = pageSizeOf(query.limit);

    return this.reads.listPage(
      tenantId,
      'invoices',
      SUMMARY_COLUMNS,
      {
        orderColumn: 'period_start',
        tieColumn: 'number',
        limit: size,
      },
      toSummary,
    );
  }

                                                                               
  async forPeriod(tenantId: string, period: unknown): Promise<InvoiceDocument | undefined> {
    const subscription = await findSubscription(this.reads, tenantId);
    if (subscription === undefined) {
      return undefined;
    }
    const resolution = resolvePeriod(period, boundsOf(subscription), []);
    if (resolution.kind !== 'resolved') {
      return undefined;
    }
    const invoice = await this.store.findByPeriod(tenantId, resolution.period.start);
    if (invoice === undefined) {
      return undefined;
    }
    return this.read(tenantId, invoice.number);
  }

  private async names(tenantId: string, invoice: InvoiceRow): Promise<InvoiceNames> {
    const tenant = await this.tenants.read(tenantId);
    const catalogue = await this.catalogue.all();
    const plan = catalogue.find((candidate) => candidate.code === invoice.planCode);
    const subscription = await findSubscription(this.reads, tenantId);
    const limits =
      subscription === undefined || plan === undefined
        ? undefined
        : await periodLimits(this.reads, tenantId, subscription, plan, catalogue);

    return {
      billedName: tenant.tenant.billingName ?? tenant.tenant.name,
      billedAddress: tenant.tenant.billingAddress ?? [],
      ...(tenant.tenant.billingEmail === undefined
        ? {}
        : { billedEmail: tenant.tenant.billingEmail }),
      ...(tenant.tenant.taxId === undefined ? {} : { billedTaxId: tenant.tenant.taxId }),
      sellerName: this.configuration.companyName,
      sellerAddress: this.configuration.companyAddress,
      ...(this.configuration.companyEmail === undefined
        ? {}
        : { sellerEmail: this.configuration.companyEmail }),
      ...(this.configuration.companyTaxId === undefined
        ? {}
        : { sellerTaxId: this.configuration.companyTaxId }),
      planName: plan?.name ?? invoice.planCode,
      overagePriceNano: plan?.overagePriceNano ?? null,
      dueDays: this.configuration.invoiceDueDays,
      apiCallLimit: limits?.apiCall ?? 0,
      aiTokenLimit: limits?.aiToken ?? 0,
    };
  }

  private async pricingOf(invoice: InvoiceRow): Promise<InvoicePricing> {
    const catalogue = await this.catalogue.all();
    const plan = catalogue.find((candidate) => candidate.code === invoice.planCode);
    const prices = plan?.prices;

    return invoicePricing(
      {
        version: prices?.version ?? invoice.pricingVersion,
        apiCallNano: prices?.apiCall ?? 0,
        freshInputTokenNano: prices?.freshInputToken ?? 0,
        cachedInputTokenNano: prices?.cachedInputToken ?? 0,
        outputTokenNano: prices?.outputToken ?? 0,
      },
      plan?.overagePriceNano ?? null,
    );
  }
}

export interface InvoiceSummary {
  readonly number: string;
  readonly period: { readonly start: string; readonly end: string; readonly code: string };
  readonly status: string;
  readonly currency: string;
  readonly totalNano: number;
  readonly totalUsd: string;
  readonly issuedAt: string;
  readonly dueAt: string;
  readonly lineCount: number;
}

const SUMMARY_COLUMNS = [
  { name: 'number', kind: 'text' },
  { name: 'period_start', kind: 'timestamp' },
  { name: 'period_end', kind: 'timestamp' },
  { name: 'status', kind: 'text' },
  { name: 'currency', kind: 'text' },
  { name: 'total_nano', kind: 'amount' },
  { name: 'issued_at', kind: 'timestamp' },
  { name: 'due_at', kind: 'timestamp' },
  { name: 'line_count', kind: 'integer' },
] as const satisfies readonly ReadColumn[];

function toSummary(values: ReadValues<typeof SUMMARY_COLUMNS>): InvoiceSummary {
  return {
    number: values.number,
    period: {
      start: values.period_start.toISOString(),
      end: values.period_end.toISOString(),
      code: periodCode({ start: values.period_start, end: values.period_end }),
    },
    status: values.status,
    currency: values.currency,
    totalNano: values.total_nano,
    totalUsd: renderUsd(values.total_nano),
    issuedAt: values.issued_at.toISOString(),
    dueAt: values.due_at.toISOString(),
    lineCount: values.line_count,
  };
}

function lineOf(event: {
  readonly id: string;
  readonly usageDimension: string;
  readonly usageType: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly pricingVersion: string;
  readonly createdAt: Date;
  readonly usageDetail: Record<string, unknown> | null;
}): {
  eventId: string;
  kind: 'event' | 'adjustment';
  occurredAt: Date;
  dimension: string;
  usageType: string;
  quantity: number;
  unitPriceNano: number;
  costNano: number;
  overageNano: number;
  breakdown: Record<string, unknown> | null;
  description: string;
  pricingVersion: string;
} {
  return {
    eventId: event.id,
    kind: 'event',
    occurredAt: event.createdAt,
    dimension: event.usageDimension,
    usageType: event.usageType,
    quantity: event.quantity,
    unitPriceNano: unitPriceOf(event),
    costNano: event.costNano,
    overageNano: 0,
    breakdown: event.usageDetail,
    description: descriptionOf(event),
    pricingVersion: event.pricingVersion,
  };
}

   
                                              
  
                                                                                          
                                                                                   
                                                                                        
                                                                              
   
function correctionLines(
  corrections: readonly UsageAdjustment[],
  events: readonly UsageEvent[],
): readonly {
  eventId: string;
  kind: 'adjustment';
  occurredAt: Date;
  dimension: string;
  usageType: string;
  quantity: number;
  unitPriceNano: number;
  costNano: number;
  overageNano: number;
  breakdown: Record<string, unknown> | null;
  description: string;
  pricingVersion: string;
}[] {
  const byId = new Map(events.map((event) => [event.id, event]));

  return corrections.flatMap((correction) => {
    const event = byId.get(correction.eventId);
    if (event === undefined) {
      return [];
    }

    return [
      {
        eventId: correction.eventId,
        kind: 'adjustment' as const,
        occurredAt: correction.createdAt,
        dimension: correction.dimension,
        usageType: event.usageType,
        quantity: correction.quantityDelta,
        unitPriceNano: unitPriceOf({
          quantity: correction.quantityDelta,
          costNano: correction.costNanoDelta,
        }),
        costNano: correction.costNanoDelta,
        overageNano: 0,
        breakdown: null,
        description: `Correction · ${correction.reason}`,
        pricingVersion: event.pricingVersion,
      },
    ];
  });
}

function unitPriceOf(event: { readonly quantity: number; readonly costNano: number }): number {
  if (event.quantity <= 0) {
    return 0;
  }
  return Math.floor(event.costNano / event.quantity);
}

                                        
function descriptionOf(event: {
  readonly usageDimension: string;
  readonly usageDetail: Record<string, unknown> | null;
}): string {
  if (event.usageDimension !== 'ai_token') {
    return 'API call';
  }

  const detail = event.usageDetail ?? {};
  const input = numberOf(detail['inputTokens']);
  const cached = numberOf(detail['cachedInputTokens']);
  const output = numberOf(detail['outputTokens']);
  const reasoning = detail['reasoningTokens'];

  return `AI request · fresh ${input - cached} · cached ${cached} · output ${output}${
    typeof reasoning === 'number' ? ` (reasoning ${reasoning})` : ''
  }`;
}

function numberOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
