   
                                                 
  
                                                                                              
                                                                                          
                                                                                               
                                                                                               
                               
  
                                                                                              
                                                                                            
         
  
                                                                                             
                                                                                           
                                                                              
  
                                         
  
                                           
   

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const applicationDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = resolve(applicationDirectory, '..');

const DOCUMENT = resolve(process.argv[2] ?? join(repositoryRoot, 'docs', 'DESIGN.md'));

const MIGRATIONS = join(applicationDirectory, 'db', 'migrations');

                                                                                
const SOURCE = join(applicationDirectory, 'src');

                              
const failures = [];

   
                                
  
                                                  
                                                      
   
function filesUnder(directory) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...filesUnder(path));
      continue;
    }
    if (entry.name.endsWith('.sql') || entry.name.endsWith('.ts')) {
      found.push(path);
    }
  }
  return found;
}

   
                                 
  
                                                                      
   
function schemaTables() {
  const names = [];
  for (const file of filesUnder(MIGRATIONS).sort()) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/CREATE TABLE ([a-z_]+)/g)) {
      names.push(match[1]);
    }
  }
  return names;
}

   
                                      
  
                                                                       
   
function serviceRoutes() {
  const routes = [];
  for (const file of filesUnder(SOURCE)) {
    const text = readFileSync(file, 'utf8');
    const controller = text.match(/@Controller\(\s*'([^']*)'/);
    const prefix = controller === null ? '' : controller[1];

    for (const match of text.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?\s*\)/g)) {
      const path = `/${[prefix, match[2] ?? ''].filter((part) => part !== '').join('/')}`.replace(
        /:([A-Za-z_]+)/g,
        '{$1}',
      );
      routes.push(path);
    }
  }
  return routes;
}

   
                                 
  
                                                                                                             
   
function seededPlans() {
  const plans = [];
  for (const file of filesUnder(MIGRATIONS).sort()) {
    const text = readFileSync(file, 'utf8');
    const pattern =
      /\(\s*'(free|pro)'\s*,\s*'[^']*'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*'v1'\s*\)/g;
    for (const match of text.matchAll(pattern)) {
      plans.push({
        code: match[1],
        apiCalls: Number(match[2]),
        tokens: Number(match[3]),
        budget: Number(match[4]),
        callPrice: Number(match[5]),
      });
    }
  }
  return plans;
}

const document = readFileSync(DOCUMENT, 'utf8');
const tables = schemaTables();
const routes = serviceRoutes();
const plans = seededPlans();

for (const plan of plans) {
  if (!document.includes(plan.code)) {
    failures.push(`The document does not name the ${plan.code} plan.`);
    continue;
  }
  if (
    !document.includes(plan.apiCalls.toLocaleString('en-US')) &&
    !document.includes(String(plan.apiCalls))
  ) {
    failures.push(`The document does not quote the ${plan.code} plan's API-call allowance.`);
  }
  if (
    !document.includes(plan.tokens.toLocaleString('en-US')) &&
    !document.includes(String(plan.tokens))
  ) {
    failures.push(`The document does not quote the ${plan.code} plan's AI-token allowance.`);
  }
  if (
    !document.includes(plan.budget.toLocaleString('en-US')) &&
    !document.includes(String(plan.budget))
  ) {
    failures.push(`The document does not quote the ${plan.code} plan's cost budget.`);
  }
  if (
    !document.includes(plan.callPrice.toLocaleString('en-US')) &&
    !document.includes(String(plan.callPrice))
  ) {
    failures.push(`The document does not quote the ${plan.code} plan's API-call price.`);
  }
}

for (const table of tables) {
  if (!document.includes(table)) {
    failures.push(`The document does not name the ${table} table.`);
  }
}

for (const route of routes) {
  if (!document.includes(route)) {
    failures.push(`The document does not name the ${route} route.`);
  }
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(failure);
  }
  process.exit(1);
}

console.log(
  `The design document agrees with the system: ${plans.length} plans, ${tables.length} tables and ${routes.length} routes.`,
);
