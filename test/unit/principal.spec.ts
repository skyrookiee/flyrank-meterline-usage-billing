import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Request } from 'express';
import { attachPrincipal, principalOf, principalOfToken } from '../../src/identity/principal';

   
                                                    
  
                                                                                              
                                                                                              
                          
   

const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

const USER = '11111111-1111-4111-8111-111111111111';
const TENANT = '22222222-2222-4222-8222-222222222222';

describe('the principal', () => {
  it('carries the five fields of the verified token and nothing else', () => {
    const principal = principalOfToken({
      sub: USER,
      tid: TENANT,
      role: 'owner',
      iat: 1_700_000_000,
      exp: 1_700_086_400,
    });

    expect(Object.keys(principal).sort()).toEqual([
      'expiresAt',
      'issuedAt',
      'role',
      'tenantId',
      'userId',
    ]);
    expect(principal).toEqual({
      userId: USER,
      tenantId: TENANT,
      role: 'owner',
      issuedAt: 1_700_000_000,
      expiresAt: 1_700_086_400,
    });
  });

  it('is placed where the handling code reaches it', () => {
    const request = {} as Request;
    const principal = principalOfToken({
      sub: USER,
      tid: TENANT,
      role: 'member',
      iat: 1_700_000_000,
      exp: 1_700_086_400,
    });

    attachPrincipal(request, principal);

    expect(principalOf(request)).toBe(principal);
  });

  it('is refused when nobody placed one', () => {
    expect(() => principalOf({} as Request)).toThrow('The token did not verify.');
  });

  it('is placed by the guard and by nothing else', () => {
    const placing = sourceFiles(SOURCE_ROOT).filter(
      (file) =>
        nameOf(file) !== 'identity/principal.ts' &&
        /attachPrincipal\(/.test(readFileSync(file, 'utf8')),
    );

    expect(placing.map(nameOf)).toEqual(['identity/authentication.guard.ts']);
  });
});

function sourceFiles(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      found.push(...sourceFiles(path));
    } else if (entry.endsWith('.ts')) {
      found.push(path);
    }
  }
  return found;
}

function nameOf(file: string): string {
  return relative(SOURCE_ROOT, file).split(sep).join('/');
}
