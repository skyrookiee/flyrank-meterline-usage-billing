   
                                      
  
                                                                                         
                                                                                   
                                                                                      
  
                                                                                         
                                                                                         
                                           
   

   
                                       
  
                                                                                       
                                                                                         
                          
   
export const TOKENS = {
  ink: '#111827',
  muted: '#6b7280',
  rule: '#e5e7eb',
  panel: '#f9fafb',
  accent: '#1d4ed8',
  danger: '#b91c1c',
  success: '#047857',
} as const;

   
                                         
  
                                                                                  
                                                 
   
export const SURFACES = {
  page: '#f3f4f6',
  sheet: '#ffffff',
  row: '#f8fafc',
} as const;

export type TokenName = keyof typeof TOKENS;

export type SurfaceName = keyof typeof SURFACES;

   
                                    
  
                                                                                     
                                                                                      
   
export const STYLESHEET = `
:root {
${declarations()}
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--page);
  color: var(--ink);
  font: 14px/1.5 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
}
.sheet {
  max-width: 900px;
  margin: 32px auto;
  padding: 48px;
  background: var(--sheet);
  border: 1px solid var(--rule);
  border-radius: 4px;
}
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px;
  border-bottom: 2px solid var(--ink); padding-bottom: 16px; }
.mark { display: block; font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
.head p { margin: 0; }
.head-right { text-align: right; }
.kind { font-size: 22px; font-weight: 700; letter-spacing: 0.08em; }
.number { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--muted); }
.status { display: inline-block; margin-top: 6px; padding: 2px 8px; border-radius: 999px;
  font-size: 11px; font-weight: 700; letter-spacing: 0.06em; border: 1px solid var(--rule); }
.status-paid { color: var(--success); border-color: var(--success); }
.status-void { color: var(--danger); border-color: var(--danger); }
.parties { display: flex; gap: 48px; margin: 24px 0; }
.parties > div { flex: 1; }
h2 { margin: 0 0 6px; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase;
  color: var(--muted); }
.parties p { margin: 0; }
.strong { font-weight: 600; }
.meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; padding: 12px 16px;
  background: var(--panel); border: 1px solid var(--rule); border-radius: 4px; }
.meta span { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em;
  color: var(--muted); }
.meta strong { font-weight: 600; }
.summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 16px 0 24px; }
.card { padding: 12px 16px; border: 1px solid var(--rule); border-radius: 4px; }
.card-grand { border-color: var(--accent); border-width: 2px; }
.card-label { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em;
  color: var(--muted); }
.card-value { display: block; font-size: 18px; font-weight: 700; margin-top: 4px; }
.card-sub { display: block; font-size: 12px; color: var(--muted); }
.card-amount { display: block; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-top: 8px; }
.bar { display: block; height: 6px; margin-top: 8px; border-radius: 3px; background: var(--rule);
  overflow: hidden; }
.bar > span { display: block; height: 100%; background: var(--accent); }
.bar-full > span { background: var(--danger); }
table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
th, td { padding: 7px 8px; border-bottom: 1px solid var(--rule); text-align: left;
  font-size: 12px; vertical-align: top; }
th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted);
  border-bottom: 1px solid var(--ink); }
tbody tr:nth-child(even) { background: var(--row); }
tr.corrected td { color: var(--danger); }
tr.corrected td:nth-child(3) { color: var(--ink); }
.right { text-align: right; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
.totals { margin-left: auto; width: 320px; }
.totals dl { margin: 0; }
.totals div { display: flex; justify-content: space-between; padding: 6px 0;
  border-bottom: 1px solid var(--rule); }
.totals dt { color: var(--muted); }
.totals dd { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.totals .grand { border-bottom: none; border-top: 2px solid var(--ink); font-weight: 700; font-size: 15px; }
.totals .grand dt { color: var(--ink); }
.pricing, .verification { margin-top: 24px; padding-top: 12px; border-top: 1px solid var(--rule); }
.pricing p, .verification p { margin: 4px 0; font-size: 12px; color: var(--muted); }
.amount-due { margin-top: 24px; padding: 12px 16px; background: var(--panel);
  border: 1px solid var(--rule); border-radius: 4px; }
.amount-due h2 { margin-bottom: 4px; }
.amount-due p { margin: 4px 0; font-size: 13px; }
.amount-due .muted { font-size: 12px; color: var(--muted); }
.foot { margin-top: 32px; padding-top: 12px; border-top: 1px solid var(--rule); color: var(--muted);
  font-size: 11px; }
.foot p { margin: 2px 0; }
.days { display: flex; align-items: flex-end; gap: 2px; height: 96px; margin: 8px 0 4px; }
.days > span { flex: 1; background: var(--accent); min-height: 1px; }
.days-label { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
.table-wrap { width: 100%; overflow-x: auto; }
.skip {
  position: absolute; left: 12px; top: -48px; z-index: 2; padding: 8px 12px;
  background: var(--sheet); color: var(--ink); border: 1px solid var(--accent);
}
.skip:focus { top: 12px; }
.visually-hidden {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}
a:focus-visible, button:focus-visible, [tabindex]:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 2px;
}
@media (max-width: 720px) {
  .sheet { margin: 0; padding: 24px; border: 0; border-radius: 0; }
  .head { flex-direction: column; gap: 8px; }
  .head-right { text-align: left; }
  .parties { flex-direction: column; gap: 16px; }
  .meta, .summary { grid-template-columns: repeat(2, 1fr); }
  .totals { width: 100%; }
}
@media (max-width: 480px) {
  .sheet { padding: 16px; }
  .meta, .summary { grid-template-columns: 1fr; }
  .kind { font-size: 18px; }
  th, td { padding: 6px; }
}
@media print {
  body { background: var(--sheet); }
  .sheet { max-width: none; margin: 0; padding: 0; border: none; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  .card, .meta, .totals { page-break-inside: avoid; }
}
`;

function declarations(): string {
  const all: Record<string, string> = { ...TOKENS, ...SURFACES };
  return Object.entries(all)
    .map(([name, value]) => `  --${name}: ${value};`)
    .join('\n');
}
