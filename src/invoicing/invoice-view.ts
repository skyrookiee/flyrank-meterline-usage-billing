import { renderUsd } from '../costing/cost-engine';
import type { PublishedPricing } from '../costing/plan-catalogue';
import { REPORT_CURRENCY, percentUsed, periodCode } from '../reporting/report-envelope';
import type {
  InvoiceBreakdown,
  InvoiceDimension,
  InvoiceLine,
  InvoiceParty,
  InvoicePricing,
  InvoiceTotals,
  InvoiceView,
} from './invoice-types';
import type { InvoiceLineRow, InvoiceRow } from './invoice-store';

   
                                         
  
                                                                                         
                                                                                         
          
   

                                                                      
export interface InvoiceNames {
  readonly billedName: string;
  readonly billedAddress: readonly string[];
  readonly billedEmail?: string;
                                       
  readonly billedTaxId?: string;
                                                       
  readonly sellerName: string;
                                                          
  readonly sellerAddress: readonly string[];
  readonly sellerEmail?: string;
                                     
  readonly sellerTaxId?: string;
                                                            
  readonly planName: string;
                                                                           
  readonly overagePriceNano: number | null;
                                                  
  readonly dueDays: number;
  readonly apiCallLimit: number;
  readonly aiTokenLimit: number;
}

export function invoiceView(
  invoice: InvoiceRow,
  lines: readonly InvoiceLineRow[],
  names: InvoiceNames,
  creditedNano: number,
): InvoiceView {
  const period = {
    start: invoice.periodStart.toISOString(),
    end: invoice.periodEnd.toISOString(),
    code: periodCode({ start: invoice.periodStart, end: invoice.periodEnd }),
  };

  const viewLines: InvoiceLine[] = lines.map((line) => ({
    eventId: line.eventId,
    kind: kindOf(line.kind),
    occurredAt: line.occurredAt.toISOString(),
    dimension: line.dimension,
    usageType: line.usageType,
    quantity: line.quantity,
    unitPriceNano: line.unitPriceNano,
    costNano: line.costNano,
    costUsd: renderUsd(line.costNano),
    overageNano: line.overageNano,
    pricingVersion: line.pricingVersion,
    description: line.description,
    ...(line.breakdown === null ? {} : { breakdown: lineBreakdown(line.breakdown) }),
  }));

  const apiCall = dimensionOf(lines, 'api_call', names.apiCallLimit);
  const aiToken = dimensionOf(lines, 'ai_token', names.aiTokenLimit);

  const totals: InvoiceTotals = {
    subtotalNano: invoice.subtotalNano,
    subtotalUsd: renderUsd(invoice.subtotalNano),
    overageNano: invoice.overageNano,
    overageUsd: renderUsd(invoice.overageNano),
    taxNano: invoice.taxNano,
    taxUsd: renderUsd(invoice.taxNano),
    totalNano: invoice.totalNano,
    totalUsd: renderUsd(invoice.totalNano),
    currency: invoice.currency,
  };

  const pricing: InvoicePricing = {
    version: invoice.pricingVersion,
    apiCallNano: 0,
    freshInputTokenNano: 0,
    cachedInputTokenNano: 0,
    outputTokenNano: 0,
    overageNano: names.overagePriceNano,
  };

  return {
    number: invoice.number,
    status: stateOf(invoice.status),
    period,
    issuedAt: invoice.issuedAt.toISOString(),
    dueAt: invoice.dueAt.toISOString(),
    billed: party(names.billedName, names.billedAddress, names.billedEmail, names.billedTaxId),
    seller: party(names.sellerName, names.sellerAddress, names.sellerEmail, names.sellerTaxId),
    plan: {
      code: invoice.planCode,
      name: names.planName,
      pricingVersion: invoice.pricingVersion,
    },
    dimensions: {
      apiCall: apiCall,
      aiToken: aiToken,
    },
    lines: viewLines,
    breakdown: invoiceBreakdown(viewLines),
    totals,
    credit: {
      creditedNano,
      creditedUsd: renderUsd(creditedNano),
      dueNano: Math.max(0, invoice.totalNano - creditedNano),
      dueUsd: renderUsd(Math.max(0, invoice.totalNano - creditedNano)),
    },
    pricing,
    verification: {
      lineCount: viewLines.length,
      lineSumNano: viewLines.reduce((total, line) => total + line.costNano, 0),
      lineSumUsd: renderUsd(viewLines.reduce((total, line) => total + line.costNano, 0)),
      totalNano: invoice.totalNano,
      ...(invoice.pdfSha256 === null ? {} : { sha256: invoice.pdfSha256 }),
    },
    note: noteOf(invoice),
  };
}

   
                                             
  
                                                                                          
                                                                                          
                                                                 
   
function noteOf(invoice: InvoiceRow): string {
  const period = periodCode({ start: invoice.periodStart, end: invoice.periodEnd });
  return (
    `Test-mode document for ${period} in ${invoice.currency}. ` +
    'No real money has moved. This is a usage statement, not a tax document.'
  );
}

   
                                      
  
                                                                                          
                                                                            
   
export function invoicePricing(
  pricing: PublishedPricing,
  overageNano: number | null,
): InvoicePricing {
  return {
    version: pricing.version,
    apiCallNano: pricing.apiCallNano,
    freshInputTokenNano: pricing.freshInputTokenNano,
    cachedInputTokenNano: pricing.cachedInputTokenNano,
    outputTokenNano: pricing.outputTokenNano,
    overageNano,
  };
}

   
                                             
  
                                                                                         
                                                                         
   
export function invoiceBreakdown(lines: readonly InvoiceLine[]): InvoiceBreakdown | null {
  const withTokens = lines.filter((line) => line.breakdown !== undefined);
  if (withTokens.length === 0) {
    return null;
  }

  const freshInputTokens = sum(withTokens, (line) => line.breakdown?.freshInputTokens ?? 0);
  const cachedInputTokens = sum(withTokens, (line) => line.breakdown?.cachedInputTokens ?? 0);
  const outputTokens = sum(withTokens, (line) => line.breakdown?.outputTokens ?? 0);
  const freshInputNano = sum(withTokens, (line) => line.breakdown?.freshInputNano ?? 0);
  const cachedInputNano = sum(withTokens, (line) => line.breakdown?.cachedInputNano ?? 0);
  const outputNano = sum(withTokens, (line) => line.breakdown?.outputNano ?? 0);
  const totalNano = freshInputNano + cachedInputNano + outputNano;

  return {
    freshInputTokens,
    cachedInputTokens,
    outputTokens,
    freshInputNano,
    cachedInputNano,
    outputNano,
    freshInputUsd: renderUsd(freshInputNano),
    cachedInputUsd: renderUsd(cachedInputNano),
    outputUsd: renderUsd(outputNano),
    totalNano,
    totalUsd: renderUsd(totalNano),
  };
}

function sum(lines: readonly InvoiceLine[], pick: (line: InvoiceLine) => number): number {
  return lines.reduce((total, line) => total + pick(line), 0);
}

export function stateOf(status: string): InvoiceView['status'] {
  if (status === 'open' || status === 'paid' || status === 'void') {
    return status;
  }
  return 'draft';
}

   
                        
  
                                                                                          
                                                        
   
function kindOf(kind: string): 'event' | 'adjustment' {
  return kind === 'adjustment' ? 'adjustment' : 'event';
}

function party(
  name: string,
  address: readonly string[],
  email: string | undefined,
  taxId: string | undefined,
): InvoiceParty {
  return {
    name,
    address: [...address],
    ...(email === undefined || email === '' ? {} : { email }),
    ...(taxId === undefined || taxId === '' ? {} : { taxId }),
  };
}

function dimensionOf(
  lines: readonly InvoiceLineRow[],
  dimension: string,
  limit: number,
): InvoiceDimension {
  const held = lines.filter((line) => line.dimension === dimension);
  const used = held.reduce((total, line) => total + line.quantity, 0);
  const costNano = held.reduce((total, line) => total + line.costNano, 0);

  return {
    used,
    limit,
    percentUsed: percentUsed(used, limit),
    costNano,
    costUsd: renderUsd(costNano),
  };
}

function lineBreakdown(breakdown: Record<string, unknown>): NonNullable<InvoiceLine['breakdown']> {
  return {
    freshInputTokens: numberOf(breakdown['freshInputTokens']),
    cachedInputTokens: numberOf(breakdown['cachedInputTokens']),
    outputTokens: numberOf(breakdown['outputTokens']),
    reasoningTokens:
      breakdown['reasoningTokens'] === null || breakdown['reasoningTokens'] === undefined
        ? null
        : numberOf(breakdown['reasoningTokens']),
    freshInputNano: numberOf(breakdown['freshInputNano']),
    cachedInputNano: numberOf(breakdown['cachedInputNano']),
    outputNano: numberOf(breakdown['outputNano']),
    overageNano: numberOf(breakdown['overageNano']),
  };
}

function numberOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export const INVOICE_CURRENCY = REPORT_CURRENCY;
