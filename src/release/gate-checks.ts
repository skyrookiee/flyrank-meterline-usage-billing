   
                                                   
  
                                                                                      
                                                                                     
                                                                                      
   

import type { RepositoryCheck } from './gate-list';

   
                                                   
  
                                                                                              
                                                                                              
   
export const REPOSITORY_CHECKS: readonly RepositoryCheck[] = [
  { name: 'Requirement coverage', command: 'read docs/03-requirements.md and test/' },
  { name: 'The secret scan', command: 'read src, db, scripts, docker and docs' },
  { name: 'Delivery hygiene', command: 'read docs/delivery-ledger.md and git log' },
  { name: 'The evidence capture', command: 'read EVIDENCE.md' },
  { name: 'The evidence blocks', command: 'read EVIDENCE.md and the requirement catalogue' },
  { name: 'The specification', command: 'read openspec/changes/add-meterline/tasks.md' },
  { name: 'The documentation', command: 'read README.md and BUILDLOG.md' },
  {
    name: 'The design document',
    command: 'read docs/DESIGN.md, the plan catalogue, the migrations and the controllers',
  },
  {
    name: "The project's counts",
    command: 'read the delivery ledger, the delivery plan, the manifest and the documents',
  },
  {
    name: 'The level counts',
    command: 'read the delivery ledger, the delivery plan and the readme',
  },
  { name: 'The stated counts', command: 'read the documents that state the counts' },
  {
    name: 'The traceability matrix',
    command: 'read the requirement catalogue, the identifier inventory and the increment tickets',
  },
  { name: 'The coverage summary', command: 'read the requirement catalogue' },
  {
    name: 'The delivery records',
    command: 'read the delivery ledger and the increment tickets',
  },
  {
    name: 'The delivery sequence',
    command: 'read the delivery plan and the delivery ledger',
  },
  {
    name: "The contract's public routes",
    command: "read the interface contract and the guard's public-route list",
  },
  {
    name: "The contract's routes",
    command: 'read the interface contract and the controllers',
  },
  {
    name: "The contract's error codes",
    command: 'read the interface contract and the error catalogue',
  },
  {
    name: 'The published port',
    command: 'read the compose file and the documents that state the port',
  },
  {
    name: 'The image name',
    command: 'read the compose file and the documents that state the image name',
  },
  {
    name: 'The canonical plan figures',
    command: 'read the seeded catalogue and the documents that state the figures',
  },
  {
    name: 'The scenario matrix',
    command: 'read the testing strategy and its identifier inventory',
  },
  {
    name: "The recorded event's outcomes",
    command: 'read the provider event receipt and the external integrations document',
  },
  {
    name: "The tickets' identifiers",
    command: 'read the increment tickets and the identifier inventory',
  },
  {
    name: "The tickets' contract",
    command: 'read the increment tickets and the increment contract',
  },
  {
    name: 'The commit messages',
    command: "read the application's commit messages",
  },
  {
    name: 'The sprint documents',
    command: 'read the sprint documents and the delivery ledger',
  },
  {
    name: "The tickets' commit messages",
    command: 'read the increment tickets and their commit messages',
  },
  {
    name: "The tickets' sections",
    command: 'read the increment tickets and the increment contract',
  },
  {
    name: "The increments' order",
    command: 'read the increment tickets and their levels',
  },
  {
    name: 'The estimates',
    command: 'read the increment tickets, the delivery plan and the sprint documents',
  },
  {
    name: 'The dependencies',
    command: 'read the increment tickets and the delivery plan',
  },
  {
    name: 'The exit conditions',
    command: 'read the sprint documents and their exit conditions',
  },
  {
    name: 'The documented commands',
    command: "read the documents and the application's package manifest",
  },
  {
    name: "The sprint documents' identifiers",
    command: 'read the sprint documents and the identifier inventory',
  },
  {
    name: "The evidence file's identifiers",
    command: 'read the evidence file and the identifier inventory',
  },
  {
    name: "The sprint documents' counts",
    command: 'read the sprint documents, the increment tickets and the identifier inventory',
  },
  {
    name: 'The documentation index',
    command: 'read the documentation index and the document set',
  },
  {
    name: 'The probe mapping',
    command: 'read the requirement catalogue and the validation document',
  },
  {
    name: "The documents' counts",
    command: 'read the current-state documents and the delivery ledger',
  },
  {
    name: "The validation document's probes",
    command: 'read the validation document and the suite',
  },
  {
    name: "The journeys' codes",
    command: 'read the user journeys and the error contract',
  },
  {
    name: "The contract's request fields",
    command: 'read the interface contract and the payloads the service declares',
  },
  {
    name: 'The demonstration account',
    command: 'read the testing strategy and the seed the operator runs',
  },
  {
    name: "The runbook's configuration",
    command: 'read the runbook and the configuration the service validates',
  },
  {
    name: "The model's tables",
    command: 'read the domain model and the migrations the service ships',
  },
  {
    name: "The runbook's readiness answers",
    command: 'read the runbook and the checks the service registers',
  },
  {
    name: "The contract's money fields",
    command: "read the interface contract's examples and the rule they keep",
  },
  {
    name: 'The submission pack',
    command: 'read the readme, the manifest and the build log the brief names',
  },
  {
    name: "The brief's requirement boxes",
    command: "read the brief's requirement map and the requirement catalogue",
  },
  {
    name: 'The published catalogue',
    command: 'read the seeded catalogue and the interface contract',
  },
  {
    name: 'The specifications',
    command: 'read the capability specifications and the requirement catalogue',
  },
  { name: "The gate's size", command: 'read the gate lists, the readme and the build log' },
];
