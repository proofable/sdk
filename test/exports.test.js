import { describe, it, expect } from 'vitest';
import * as Index from '../index.js';

describe('package exports', () => {
  it('re-exports client, errors, gate helpers, and utils', () => {
    expect(Index.ProofableClient).toBeTypeOf('function');
    expect(Index.ValidationError).toBeTypeOf('function');
    expect(Index.createGate).toBeTypeOf('function');
    expect(Index.defineGate).toBeTypeOf('function');
    expect(Index.hashGatePolicy).toBeTypeOf('function');
    expect(Index.getHostedCheckoutUrl).toBeTypeOf('function');
    expect(Index.getHostedAgentCreateUrl).toBeTypeOf('function');
    expect(Index.computePortableProofQHash).toBeTypeOf('function');
    expect(Index.verifyPortableProofEnvelope).toBeTypeOf('function');
    expect(Index.appraiseAuthorityDecision).toBeTypeOf('function');
    expect(Index.verifyAuthorityBundle).toBeTypeOf('function');
    expect(Index.ProofableSignIn).toBeTypeOf('function');
  });
});
