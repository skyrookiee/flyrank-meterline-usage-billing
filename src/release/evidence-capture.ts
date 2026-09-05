   
                                                               
  
                                                                                      
                                                                                     
                                                                                      
   

import { type Dirent } from 'node:fs';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { relative } from 'node:path';
import { sep } from 'node:path';
import { statSync } from 'node:fs';

export function readFiles(directory: string, extension = ''): { path: string; text: string }[] {
  const found: { path: string; text: string }[] = [];

  let entries: Dirent[];

  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
                                                                         
    return found;
  }

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') {
        continue;
      }
      found.push(...readFiles(path, extension));
      continue;
    }
    if (extension !== '' && !entry.name.endsWith(extension)) {
      continue;
    }
    found.push({
      path: relative(directory, path).split(sep).join('/'),
      text: readFileSync(path, 'utf8'),
    });
  }

  return found;
}

export function isDirectory(path: string): boolean {
  return statSync(path).isDirectory();
}

                                                                             
export interface EvidenceCounts {
  readonly requirements: number;
  readonly verified: number;
  readonly pending: number;
}

                                                
export function evidenceCounts(text: string): EvidenceCounts {
  const match = text.match(
    /^\|\s*\*\*Total\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|/m,
  );

  return {
    requirements: Number(match?.[1] ?? 0),
    verified: Number(match?.[2] ?? 0),
    pending: Number(match?.[3] ?? 0),
  };
}

                                                             
export function uncheckedTasks(text: string): number {
  return (text.match(/^- \[ \]/gm) ?? []).length;
}

   
                                                                   
  
                                                                                               
                                                                                               
                                                                    
  
                                                                                                
                                                                                              
                                                                      
   
export function staleEvidenceNotes(text: string): string[] {
  const stale = [];
  const patterns = [
    /arrives with CAP-\d+/,
    /does not exist yet/,
    /no [\w ]+ exists yet/,
    /stays open until/,
    /is Sprint \d+'s/,
    /are Sprint \d+'s/,
  ];

  for (const line of text.split(/\r?\n/)) {
    const note = noteOf(line);
    if (note === null) {
      continue;
    }
    for (const pattern of patterns) {
      if (pattern.test(note)) {
        stale.push(note);
        break;
      }
    }
  }

  return stale;
}

   
                                                                         
  
                                                                                              
                     
   
function noteOf(line: string): string | null {
  if (line.startsWith('**Not demonstrated here.**')) {
    return line;
  }

  if (!/^\|\s*`REQ-[A-Z]+-\d+`\s*\|/.test(line)) {
    return null;
  }

  const cells = line.split('|');
  return cells.length > 3 ? (cells[3] ?? '').trim() : null;
}
