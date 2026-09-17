   
                                                       
  
                                                                                       
                                                                                        
                                                             
  
                                                                                    
                                                                                          
   

import { ERROR_CATALOGUE } from '../errors/catalogue';

export const OPENAPI_VERSION = '3.0.3';

interface PathItem {
                                                             
  readonly method?: 'get' | 'post' | 'delete';
  readonly summary: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly security: boolean;
  readonly parameters?: readonly {
    readonly name: string;
    readonly in: string;
    readonly required: boolean;
    readonly description: string;
  }[];
  readonly body?: { readonly required: boolean; readonly description: string };
  readonly responses: Readonly<Record<string, string>>;
}

export const PATHS: Readonly<Record<string, PathItem>> = {
  '/health': {
    summary: 'The liveness of the process',
    description:
      'It touches no dependency, so it cannot fail because something slow is wrong. A process that is alive must not be restarted for a dependency it cannot reach.',
    tags: ['operations'],
    security: false,
    responses: { '200': 'The process is alive.' },
  },
  '/health/ready': {
    summary: 'Whether the service can serve',
    description:
      'It asks the database the same question the container asks, and answers with the time it took. When the database cannot be reached the answer is 503 and says only that the database was unavailable.',
    tags: ['operations'],
    security: false,
    responses: { '200': 'The service can serve.', '503': 'A dependency could not be reached.' },
  },
  '/v1/auth/register': {
    method: 'post',
    summary: 'Creates a tenant, an owner and a Free subscription',
    description:
      'The three records are written in one transaction, so a registration that fails leaves none of them behind.',
    tags: ['identity'],
    security: false,
    body: { required: true, description: 'The address, the password and the name of the tenant.' },
    responses: {
      '201': 'The session, the user, the tenant and the subscription.',
      '409': 'The address is taken.',
    },
  },
  '/v1/auth/login': {
    method: 'post',
    summary: 'Exchanges a password for a token',
    description: 'A refused password and an unknown address answer the same way.',
    tags: ['identity'],
    security: false,
    body: { required: true, description: 'The address and the password.' },
    responses: { '200': 'The session.', '401': 'The password was not accepted.' },
  },
  '/v1/auth/me': {
    summary: 'The caller, their tenant and their subscription',
    description: 'The tenant comes from the token, never from a parameter.',
    tags: ['identity'],
    security: true,
    responses: { '200': 'The caller and their tenant.', '401': 'There is no usable credential.' },
  },
  '/v1/api-keys': {
    summary: 'The keys the tenant calls with',
    description:
      'A key is shown once, at the moment it is made, and the store keeps only its digest.',
    tags: ['identity'],
    security: true,
    responses: { '200': 'The keys, without their digests.', '201': 'The key, shown once.' },
  },
  '/v1/api-keys/{id}': {
    method: 'delete',
    summary: 'Revokes a key',
    description: 'A revoked key answers exactly as a key that never existed.',
    tags: ['identity'],
    security: true,
    parameters: [
      { name: 'id', in: 'path', required: true, description: 'The identifier of the key.' },
    ],
    responses: { '200': 'The key was revoked.', '404': 'There is no such key.' },
  },
  '/v1/meter': {
    method: 'post',
    summary: 'Bills one billable action',
    description:
      "The same key sent twice records exactly one event, and the second answer mirrors the first. The tenant's subscription row is held for the transaction, so two requests cannot both act on the same number.",
    tags: ['metering'],
    security: true,
    body: { required: false, description: 'The metadata of the action, if it carries any.' },
    responses: {
      '201': 'The event and the position of the tenant.',
      '400': 'The key is missing or unusable.',
      '402': 'The plan does not allow the request; the body names the plan that would.',
      '429': 'The allowance is spent; the body carries the seconds to wait.',
    },
  },
  '/v1/generate': {
    method: 'post',
    summary: 'Bills one AI request',
    description:
      'The counts the provider reports are priced by category: the cached input is cheaper, and the reasoning tokens are priced once, inside the output count.',
    tags: ['metering'],
    security: true,
    body: { required: true, description: 'The prompt.' },
    responses: {
      '201': 'The completion, the counts and the cost.',
      '402': 'The cost budget would not allow it.',
      '502': 'The provider could not answer.',
    },
  },
  '/v1/usage': {
    summary: 'The period usage, the allowances and the money',
    description:
      'The figures are exact integers of nano-USD, and the dollar strings are rounded once, at the end.',
    tags: ['reporting'],
    security: true,
    parameters: [
      {
        name: 'period',
        in: 'query',
        required: false,
        description: 'The period: absent, `current`, or the start of a period.',
      },
    ],
    responses: { '200': 'The report.', '404': 'The period is not one the tenant holds.' },
  },
  '/v1/usage/events': {
    summary: 'The caller own events, newest first',
    description: 'One bounded page at a time, with a cursor.',
    tags: ['reporting'],
    security: true,
    parameters: [
      { name: 'limit', in: 'query', required: false, description: 'How many rows the page holds.' },
      {
        name: 'cursor',
        in: 'query',
        required: false,
        description: 'The cursor of the page that follows.',
      },
    ],
    responses: { '200': 'One page of events.' },
  },
  '/v1/usage/events/{eventId}': {
    summary: 'One event',
    description:
      'Another tenant event answers 404, because a refusal that said it existed would disclose it.',
    tags: ['reporting'],
    security: true,
    parameters: [
      { name: 'eventId', in: 'path', required: true, description: 'The identifier of the event.' },
    ],
    responses: { '200': 'The event.', '404': 'There is no such event.' },
  },
  '/v1/usage/events/{eventId}/correct': {
    method: 'post',
    summary: 'Corrects one recorded event',
    description:
      'The event is never changed: the correction is a second record about it, and the figures of the period are the sum of the two. Only an owner may make one, because it moves money.',
    tags: ['metering'],
    security: true,
    parameters: [
      { name: 'eventId', in: 'path', required: true, description: 'The identifier of the event.' },
    ],
    body: {
      required: true,
      description: 'How much was wrong, and why.',
    },
    responses: {
      '201': 'The correction.',
      '400': 'The correction changes nothing, or it has no reason.',
      '403': 'The caller is not an owner.',
      '404': 'There is no such event.',
    },
  },
  '/v1/usage.html': {
    summary: 'The usage report, as a page',
    description:
      'The same figures as the JSON, drawn for a person: the allowances, the money, and the month by day.',
    tags: ['reporting'],
    security: true,
    parameters: [
      {
        name: 'period',
        in: 'query',
        required: false,
        description: 'The period: absent, `current`, or the start of a period.',
      },
    ],
    responses: { '200': 'The page.', '401': 'There is no usable credential.' },
  },
  '/v1/usage.pdf': {
    summary: 'The usage report, as a file',
    description:
      'The same figures as the page, drawn on A4 and served with a digest, so that a client which holds the document is not made to fetch it again.',
    tags: ['reporting'],
    security: true,
    parameters: [
      {
        name: 'period',
        in: 'query',
        required: false,
        description: 'The period: absent, `current`, or the start of a period.',
      },
    ],
    responses: {
      '200': 'The document.',
      '304': 'The client already holds this document.',
      '401': 'There is no usable credential.',
    },
  },
  '/v1/statements.html': {
    summary: 'The statement, as a page',
    description:
      'The lines, the corrections to them, and the money, in the order a customer checks them.',
    tags: ['reporting'],
    security: true,
    parameters: [
      {
        name: 'period',
        in: 'query',
        required: false,
        description: 'The period: absent, `current`, or the start of a period.',
      },
    ],
    responses: { '200': 'The page.', '401': 'There is no usable credential.' },
  },
  '/v1/statements.pdf': {
    summary: 'The statement, as a file',
    description:
      'The lines may run over several pages, and the table header is repeated on every one of them.',
    tags: ['reporting'],
    security: true,
    parameters: [
      {
        name: 'period',
        in: 'query',
        required: false,
        description: 'The period: absent, `current`, or the start of a period.',
      },
    ],
    responses: {
      '200': 'The document.',
      '304': 'The client already holds this document.',
      '401': 'There is no usable credential.',
    },
  },
  '/v1/statements.csv': {
    summary: 'The statement, as a spreadsheet',
    description:
      'The document a customer puts into their own accounting: the lines, the corrections and the totals.',
    tags: ['reporting'],
    security: true,
    parameters: [
      {
        name: 'period',
        in: 'query',
        required: false,
        description: 'The period: absent, `current`, or the start of a period.',
      },
    ],
    responses: {
      '200': 'The file.',
      '304': 'The client already holds this file.',
      '401': 'There is no usable credential.',
    },
  },
  '/v1/statements': {
    summary: 'The line-by-line bill for a period',
    description:
      'The lines are read a page at a time, and the totals are the sums of the whole period rather than of the page.',
    tags: ['reporting'],
    security: true,
    parameters: [
      { name: 'period', in: 'query', required: false, description: 'The period to bill.' },
      { name: 'dimension', in: 'query', required: false, description: 'One dimension only.' },
      {
        name: 'limit',
        in: 'query',
        required: false,
        description: 'How many lines the page holds.',
      },
      {
        name: 'cursor',
        in: 'query',
        required: false,
        description: 'The cursor of the page that follows.',
      },
    ],
    responses: {
      '200': 'One page of the statement.',
      '404': 'The period is not one the tenant holds.',
    },
  },
  '/v1/invoices': {
    summary: 'The months invoices',
    description: 'One invoice per period, finalized once.',
    tags: ['invoicing'],
    security: true,
    responses: { '200': 'One page of invoices.' },
  },
  '/v1/invoices/{number}': {
    summary: 'One invoice, as a document a program reads',
    description:
      'The same invoice is also readable as a page, as a PDF and as a spreadsheet, and all four carry the same figures.',
    tags: ['invoicing'],
    security: true,
    parameters: [
      { name: 'number', in: 'path', required: true, description: 'The number of the invoice.' },
    ],
    responses: { '200': 'The invoice.', '404': 'There is no such invoice.' },
  },
  '/v1/invoices/{number}.html': {
    summary: 'One invoice, as a page',
    description: 'The canonical document: accessible, printable, and without any script.',
    tags: ['invoicing'],
    security: true,
    parameters: [
      { name: 'number', in: 'path', required: true, description: 'The number of the invoice.' },
    ],
    responses: { '200': 'The page.', '404': 'There is no such invoice.' },
  },
  '/v1/invoices/{number}.pdf': {
    summary: 'One invoice, as a file',
    description:
      'The document is rendered from the same view as the page, so the bytes are the same for the same invoice, and the answer carries a digest.',
    tags: ['invoicing'],
    security: true,
    parameters: [
      { name: 'number', in: 'path', required: true, description: 'The number of the invoice.' },
    ],
    responses: {
      '200': 'The document.',
      '304': 'The client already holds this document.',
      '404': 'There is no such invoice.',
    },
  },
  '/v1/invoices/{number}.csv': {
    summary: 'One invoice, as a spreadsheet',
    description: 'One row per line, and the totals at the end.',
    tags: ['invoicing'],
    security: true,
    parameters: [
      { name: 'number', in: 'path', required: true, description: 'The number of the invoice.' },
    ],
    responses: { '200': 'The file.', '404': 'There is no such invoice.' },
  },
  '/v1/invoices/{period}/finalize': {
    method: 'post',
    summary: 'Freezes a month into an invoice',
    description:
      'The lines are a snapshot, so a later correction to the ledger is a correction to a later invoice and not to this one.',
    tags: ['invoicing'],
    security: true,
    parameters: [
      { name: 'period', in: 'path', required: true, description: 'The start of the period.' },
    ],
    responses: { '200': 'The invoice.', '400': 'The period is not the start of a period.' },
  },
  '/v1/plans': {
    summary: 'The published catalogue and the pinned prices',
    description:
      'The prices are the ones the cost engine prices with, so a customer can reproduce a bill by hand from this answer.',
    tags: ['catalogue'],
    security: false,
    responses: { '200': 'The catalogue.' },
  },
  '/v1/billing/checkout': {
    method: 'post',
    summary: 'Opens a checkout session',
    description:
      'The caller must name the checkout by a key. A retry answers with the session that was already opened, and a key that was used for a different request is refused.',
    tags: ['billing'],
    security: true,
    body: { required: true, description: 'The plan to buy.' },
    responses: {
      '201': 'The session and where to pay.',
      '400': 'The key is missing or the plan cannot be bought.',
    },
  },
  '/v1/billing/portal': {
    method: 'post',
    summary: 'Opens the provider own billing portal',
    description: 'The customer manages the card, the plan and the invoices there.',
    tags: ['billing'],
    security: true,
    responses: { '200': 'Where to go.', '400': 'The subscription has no provider identifier.' },
  },
  '/v1/billing/subscription': {
    summary: 'The mirror of the provider view of the subscription',
    description: 'It is a mirror: only a verified event changes it.',
    tags: ['billing'],
    security: true,
    responses: { '200': 'The subscription.', '404': 'There is no subscription.' },
  },
  '/v1/billing/subscription/cancel': {
    method: 'post',
    summary: 'Ends the subscription with its period',
    description:
      'The entitlement does not end at once: the customer has paid for the period, and the provider event says when it ends.',
    tags: ['billing'],
    security: true,
    responses: {
      '200': 'The cancellation.',
      '400': 'The provider has issued no identifier for the subscription.',
    },
  },
  '/v1/webhooks/stripe': {
    method: 'post',
    summary: 'The signed provider event',
    description:
      'The signature is checked over the raw bytes, the receipt is written before the effect runs, and an event that is older than the last one applied changes nothing.',
    tags: ['billing'],
    security: false,
    body: { required: true, description: 'The event the provider signed.' },
    responses: { '200': 'What was done with it.', '400': 'The signature could not be verified.' },
  },
  '/v1/audit': {
    summary: 'What was done, and who did it',
    description:
      "The tenant's own audit trail: the key that was made, the key that was revoked, the month that was billed. An owner reads it and nobody else.",
    tags: ['operations'],
    security: true,
    responses: {
      '200': 'The records, newest first.',
      '403': 'Only an owner may read the audit.',
    },
  },
  '/metrics': {
    summary: 'The metrics of the service',
    description:
      'The counters, the gauges and the durations in the format a scraper reads. It needs a credential like every other route, because the metrics of a billing service name its tenants and its money.',
    tags: ['operations'],
    security: true,
    responses: { '200': 'The exposition.' },
  },
  '/openapi.json': {
    summary: 'The contract of the service',
    description:
      'The document that says what the service answers and how. It is built from the routes the service serves, so that it cannot be wrong about them.',
    tags: ['operations'],
    security: false,
    responses: { '200': 'The contract.' },
  },
  '/v1/jobs': {
    summary: 'The runs the background jobs made',
    description: 'Newest first.',
    tags: ['operations'],
    security: true,
    responses: { '200': 'The runs.' },
  },
  '/v1/jobs/{name}/run': {
    method: 'post',
    summary: 'Starts one named job by hand',
    description: 'The run is recorded and the outcome is read from the run list.',
    tags: ['operations'],
    security: true,
    parameters: [{ name: 'name', in: 'path', required: true, description: 'The name of the job.' }],
    responses: { '202': 'The run that was started.', '400': 'There is no such job.' },
  },
  '/v1/admin/tenants/{tenantId}/suspend': {
    method: 'post',
    summary: 'Suspends a tenant',
    description:
      'A suspended tenant is not served, whatever its subscription says. The reason is required and is recorded in the audit.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
    ],
    body: { required: true, description: 'Why the tenant is suspended.' },
    responses: {
      '201': 'The state of the tenant.',
      '400': 'The reason is missing.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such tenant.',
    },
  },
  '/v1/admin/tenants/{tenantId}/resume': {
    method: 'post',
    summary: 'Resumes a tenant',
    description:
      'The subscription is not touched: a tenant whose subscription is not active is still refused, because that is the provider answer and not the platform one.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
    ],
    body: { required: true, description: 'Why the tenant is resumed.' },
    responses: {
      '201': 'The state of the tenant.',
      '400': 'The reason is missing.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such tenant.',
    },
  },
  '/v1/admin/tenants/{tenantId}/plan-override': {
    method: 'post',
    summary: 'Moves a tenant onto another plan',
    description:
      'The change is recorded as a plan change of the current period, so the period allowance is measured against the old plan before the change and the new plan after it.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
    ],
    body: { required: true, description: 'The plan to move the tenant onto, and why.' },
    responses: {
      '201': 'The state of the tenant.',
      '400': 'The plan is missing or is not one the service publishes.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such tenant.',
    },
  },
  '/v1/admin/tenants/{tenantId}/invoices/{number}/credit': {
    method: 'post',
    summary: 'Gives money back against an invoice',
    description:
      'The invoice is not changed: it was issued, and what was issued stays what was issued. The note is a document of its own, and the invoice carries what has been credited and what is still owed.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
      { name: 'number', in: 'path', required: true, description: 'The number of the invoice.' },
    ],
    body: { required: true, description: 'How much is given back, and why.' },
    responses: {
      '201': 'The credit note.',
      '400': 'The amount is missing, or is more than the invoice is worth.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such invoice.',
    },
  },
  '/v1/reconciliation': {
    summary: 'The discrepancies the reconciliation found',
    description: 'The reconciliation observes; it repairs nothing on its own.',
    tags: ['operations'],
    security: true,
    responses: { '200': 'The issues.' },
  },
  '/v1/reconciliation/{id}/acknowledge': {
    method: 'post',
    summary: 'Closes a discrepancy',
    description:
      'The reconciliation observes and names the differences it finds; this is how a person acts on one. The issue belongs to the calling tenant.',
    tags: ['operations'],
    security: true,
    parameters: [
      { name: 'id', in: 'path', required: true, description: 'The identifier of the issue.' },
    ],
    body: { required: true, description: 'Why the issue is closed.' },
    responses: {
      '200': 'The state of the issue.',
      '400': 'The reason is missing.',
      '404': 'There is no such issue.',
    },
  },
  '/v1/reconciliation/{id}/adopt-provider': {
    method: 'post',
    summary: 'Adopts the provider view of the subscription',
    description:
      'An explicit repair: the provider is asked what it holds and the mirror is made to agree with it. It deliberately bypasses the rule that only a verified event may change the mirror, because a person looked at the two and decided. The caller must name the repair by a key, and an issue that is already closed is not repaired twice.',
    tags: ['operations'],
    security: true,
    parameters: [
      { name: 'id', in: 'path', required: true, description: 'The identifier of the issue.' },
    ],
    body: { required: true, description: 'Why the provider view is adopted.' },
    responses: {
      '200': 'The state of the issue.',
      '400': 'The reason is missing, or the idempotency key is.',
      '404': 'There is no such issue, or the provider does not know the subscription.',
    },
  },
  '/v1/alerts': {
    summary: 'The alerts that were raised',
    description:
      'The quota notices, the reconciliation notices and the failures of the background jobs, newest first.',
    tags: ['operations'],
    security: true,
    responses: { '200': 'The alerts.' },
  },
};

export function openApiDocument(baseUrl: string): Record<string, unknown> {
  const paths: Record<string, unknown> = {};

  for (const [path, item] of Object.entries(PATHS)) {
    const method = item.method ?? 'get';
    paths[path] = {
      [method]: {
        summary: item.summary,
        description: item.description,
        tags: [...item.tags],
        ...(item.parameters === undefined ? {} : { parameters: item.parameters }),
        ...(item.body === undefined
          ? {}
          : {
              requestBody: {
                required: item.body.required,
                description: item.body.description,
              },
            }),
        responses: responsesOf(item),
        ...(item.security ? { security: [{ bearerAuth: [] }] } : {}),
      },
    };
  }

  return {
    openapi: OPENAPI_VERSION,
    info: {
      title: 'Meterline',
      version: '1.0.0',
      description:
        'The usage metering and billing engine: idempotent metering, quota enforcement, exact token pricing, and Stripe subscription management.',
    },
    servers: [{ url: baseUrl }],
    tags: [
      { name: 'identity', description: 'Who is calling, and with what credential.' },
      { name: 'metering', description: 'Billing one action, exactly once.' },
      { name: 'reporting', description: 'What was used, what it cost, and what it says.' },
      { name: 'invoicing', description: 'The month, as a document.' },
      { name: 'billing', description: 'The subscription, and the provider that holds the truth.' },
      { name: 'catalogue', description: 'The published plans and the pinned prices.' },
      { name: 'operations', description: 'What the service did on its own.' },
    ],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'A session token for a person, or an API key for a machine.',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message', 'requestId'],
              properties: {
                code: { type: 'string', enum: Object.keys(ERROR_CATALOGUE) },
                message: { type: 'string' },
                requestId: { type: 'string' },
                details: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
      },
    },
  };
}

function responsesOf(item: PathItem): Record<string, unknown> {
  const responses: Record<string, unknown> = {};

  for (const [status, description] of Object.entries(item.responses)) {
    responses[status] = {
      description,
      ...(status.startsWith('4') || status.startsWith('5')
        ? { content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } }
        : {}),
    };
  }

  return responses;
}
