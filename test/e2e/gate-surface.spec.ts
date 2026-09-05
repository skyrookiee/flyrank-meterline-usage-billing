import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

   
                          
  
                                                                                             
                                                                                           
                                                                                             
                                                                                             
   

                                             
const MODULES = join(__dirname, '..', '..', 'src', 'release');

const DOOR = join(MODULES, 'release-gate.ts');

                                                                       
const INTERNAL = ['documents.ts', 'words.ts'];

function exportedBy(module: string): { readonly names: string[]; readonly types: string[] } {
  const text = readFileSync(join(MODULES, module), 'utf8');
  const names: string[] = [];
  const types: string[] = [];

  for (const match of text.matchAll(/^export (?:declare )?(function|const|class|enum) (\w+)/gm)) {
    names.push(match[2] ?? '');
  }
  for (const match of text.matchAll(/^export (interface|type) (\w+)/gm)) {
    types.push(match[2] ?? '');
  }

  return { names, types };
}

function reExportedByDoor(): Map<string, string> {
  const text = readFileSync(DOOR, 'utf8');
  const reExported = new Map<string, string>();

  for (const match of text.matchAll(/^export (?:type )?\{([^}]*)\} from '\.\/([\w-]+)';/gm)) {
    const module = match[2] ?? '';
    for (const part of (match[1] ?? '').split(',')) {
      const name = part.trim();
      if (name.length > 0) {
        reExported.set(name, module);
      }
    }
  }

  return reExported;
}

describe("the gate's public door", () => {
  it('E2E-REL-57 re-exports every name the check modules hold', () => {
    const door = reExportedByDoor();
    const missing: string[] = [];

    for (const module of readdirSync(MODULES).filter((name) => name.endsWith('.ts'))) {
      if (module === 'release-gate.ts' || INTERNAL.includes(module)) {
        continue;
      }
      const { names, types } = exportedBy(module);
      for (const name of [...names, ...types]) {
        if (!door.has(name)) {
          missing.push(`${name} (in ${module})`);
        }
      }
    }

    console.log('the names the door does not carry', missing);

    expect(missing).toEqual([]);
  });

  it('E2E-REL-57 re-exports only names a module holds', () => {
    const door = reExportedByDoor();
    const absent: string[] = [];

    for (const [name, module] of door) {
      const { names, types } = exportedBy(`${module}.ts`);
      if (!names.includes(name) && !types.includes(name)) {
        absent.push(`${name} (claimed to be in ${module})`);
      }
    }

    console.log('the names the door claims that no module holds', absent);

    expect(absent).toEqual([]);
  });

  it('E2E-REL-57 keeps the internal modules out of the door', () => {
    const door = reExportedByDoor();
    const internal: string[] = [];

    for (const module of INTERNAL) {
      const { names, types } = exportedBy(module);
      for (const name of [...names, ...types]) {
        if (door.has(name)) {
          internal.push(`${name} (in ${module})`);
        }
      }
    }

    console.log('the internal names the door carries', internal);

    expect(internal).toEqual([]);
  });

  it('E2E-REL-57 holds a door that is a door and not a module of its own', () => {
    const text = readFileSync(DOOR, 'utf8');

    expect(text).toContain('export {');
    expect(text).not.toMatch(/^export (?:function|const|class) /m);
  });
});
