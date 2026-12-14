import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import bs58 from 'bs58';
import {
  ML_DSA_65_PROFILE,
  ML_DSA_65_COSE_ALG,
  ML_DSA_65_SIGNATURE_BYTES,
  PQC_SIGNATURES_FIELD,
  computePortableProofQHash,
  portableProofSigningMessage,
  generateMlDsa65KeyPair,
  exportMlDsa65PublicJwk,
  importMlDsa65PublicJwk,
  mlDsa65KeyId,
  exportMlDsa65PrivateKey,
  importMlDsa65PrivateKey,
  signPortableProofEnvelopeMlDsa65,
  verifyPortableProofEnvelopeMlDsa65,
  requireMlDsa65Profile
} from '../pqc.js';
import { verifyPortableProofEnvelope } from '../utils.js';

const EVM_ADDRESS = '0x2682f1afa9e879dcea444d8d93895c4bcbf55076';
const ED25519_CHAIN = 'solana:devnet';

function readFixture(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/caip-380/${name}`, import.meta.url), 'utf8'));
}

function evmEnvelope(overrides = {}) {
  return {
    did: `did:pkh:eip155:8453:${EVM_ADDRESS}`,
    walletAddress: EVM_ADDRESS,
    verifierIds: ['ownership-basic'],
    data: { owner: EVM_ADDRESS, reference: { type: 'other', id: 'pqc-vector-1' } },
    signedTimestamp: 1797000000000,
    chainId: 8453,
    signatureMethod: 'eip191',
    signature: `0x${'11'.repeat(65)}`,
    ...overrides
  };
}

function ed25519Envelope() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const rawPublicKey = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url');
  const walletAddress = bs58.encode(rawPublicKey);
  const envelope = {
    did: `did:pkh:solana:devnet:${walletAddress}`,
    walletAddress,
    verifierIds: ['ownership-basic'],
    data: { owner: walletAddress, reference: { type: 'other', id: 'pqc-vector-2' } },
    signedTimestamp: 1797000000000,
    chain: ED25519_CHAIN,
    signatureMethod: 'ed25519'
  };
  const message = portableProofSigningMessage(envelope);
  const signature = crypto.sign(null, Buffer.from(message, 'utf8'), privateKey);
  return {
    envelope: {
      ...envelope,
      qHash: computePortableProofQHash(envelope),
      signature: bs58.encode(signature)
    },
    privateKey,
    publicKey
  };
}

describe('CAIP-380 ML-DSA-65 signature profile', () => {
  let keys;
  let signed;

  beforeAll(() => {
    keys = generateMlDsa65KeyPair();
    signed = signPortableProofEnvelopeMlDsa65(evmEnvelope(), keys.privateKey);
  });

  it('signs and verifies a portable proof envelope offline', () => {
    const result = verifyPortableProofEnvelopeMlDsa65(signed);

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.profileMatched).toBe(true);
    expect(result.qHashValid).toBe(true);
    expect(result.keyIdValid).toBe(true);
    expect(result.signatureValid).toBe(true);
    expect(result.downgradeRejected).toBe(false);
    expect(result.computedQHash).toBe(signed.qHash);
    expect(result.kid).toBe(mlDsa65KeyId(exportMlDsa65PublicJwk(keys.publicKey)));
  });

  it('records the RFC 9964 AKP key and COSE algorithm on the envelope', () => {
    const [entry] = signed[PQC_SIGNATURES_FIELD];

    expect(entry.profile).toBe(ML_DSA_65_PROFILE);
    expect(entry.alg).toBe(ML_DSA_65_COSE_ALG);
    expect(entry.publicKey.kty).toBe('AKP');
    expect(entry.publicKey.alg).toBe('ML-DSA-65');
    expect(Buffer.from(entry.signature, 'base64url').length).toBe(ML_DSA_65_SIGNATURE_BYTES);
  });

  it('rejects a tampered payload', () => {
    const tampered = {
      ...signed,
      data: { ...signed.data, reference: { type: 'other', id: 'pqc-vector-1-tampered' } }
    };
    const result = verifyPortableProofEnvelopeMlDsa65(tampered);

    expect(result.valid).toBe(false);
    expect(result.qHashValid).toBe(false);
    expect(result.signatureValid).toBe(false);
    expect(result.downgradeRejected).toBe(false);
    expect(result.errors).toContain('qHash does not match the canonical envelope');
  });

  it('rejects a signature made by a different key', () => {
    const other = generateMlDsa65KeyPair();
    const swapped = {
      ...signed,
      [PQC_SIGNATURES_FIELD]: [
        { ...signed[PQC_SIGNATURES_FIELD][0], publicKey: exportMlDsa65PublicJwk(other.publicKey) }
      ]
    };
    const result = verifyPortableProofEnvelopeMlDsa65(swapped);

    expect(result.valid).toBe(false);
    expect(result.keyIdValid).toBe(false);
    expect(result.signatureValid).toBe(false);
    expect(result.errors).toContain('signature key ID does not match the public key thumbprint');

    const pinned = verifyPortableProofEnvelopeMlDsa65(signed, {
      expectedKid: mlDsa65KeyId(exportMlDsa65PublicJwk(other.publicKey))
    });
    expect(pinned.valid).toBe(false);
    expect(pinned.errors).toContain('public key does not match the expected key ID');
  });

  it('rejects a classical-only envelope when the verifier requires ML-DSA-65', () => {
    const classical = readFixture('minimal-1.json');
    const result = verifyPortableProofEnvelopeMlDsa65(classical);

    expect(result.valid).toBe(false);
    expect(result.profileMatched).toBe(false);
    expect(result.downgradeRejected).toBe(true);
    expect(result.qHashValid).toBe(true);
    expect(result.signatureValid).toBe(false);
    expect(() => requireMlDsa65Profile(classical)).toThrowError(/classical-only envelopes/);

    try {
      requireMlDsa65Profile(classical);
    } catch (error) {
      expect(error.code).toBe('PQC_PROFILE_REQUIRED');
    }
  });

  it('rejects an algorithm that does not match the declared profile', () => {
    const downgraded = {
      ...signed,
      [PQC_SIGNATURES_FIELD]: [{ ...signed[PQC_SIGNATURES_FIELD][0], alg: -48 }]
    };
    const result = verifyPortableProofEnvelopeMlDsa65(downgraded);

    expect(result.valid).toBe(false);
    expect(result.profileMatched).toBe(true);
    expect(result.errors).toContain('signature alg must be -49 for ml-dsa-65; found -48');

    try {
      requireMlDsa65Profile(downgraded);
    } catch (error) {
      expect(error.code).toBe('PQC_SIGNATURE_INVALID');
    }
  });

  it('rejects a signature block carrying the wrong profile name', () => {
    const renamed = {
      ...signed,
      [PQC_SIGNATURES_FIELD]: [{ ...signed[PQC_SIGNATURES_FIELD][0], profile: 'ml-dsa-44' }]
    };
    const result = verifyPortableProofEnvelopeMlDsa65(renamed);

    expect(result.valid).toBe(false);
    expect(result.downgradeRejected).toBe(true);
    expect(result.errors.join(' ')).toContain('found ml-dsa-44');
  });

  it('leaves the SHAKE-256 qHash byte-identical across EIP-191, Ed25519, and ML-DSA-65 envelopes', () => {
    const eip191 = readFixture('minimal-1.json');
    const eip191QHash = computePortableProofQHash(eip191);
    expect(eip191QHash).toBe(eip191.qHash);

    const eip191Twin = signPortableProofEnvelopeMlDsa65({ ...eip191, qHash: undefined }, keys.privateKey);
    expect(eip191Twin.qHash).toBe(eip191.qHash);
    expect(verifyPortableProofEnvelopeMlDsa65(eip191Twin).valid).toBe(true);

    const { envelope: ed25519 } = ed25519Envelope();
    const ed25519QHash = computePortableProofQHash(ed25519);
    const ed25519Twin = signPortableProofEnvelopeMlDsa65(ed25519, keys.privateKey);
    expect(ed25519Twin.qHash).toBe(ed25519QHash);
    expect(verifyPortableProofEnvelopeMlDsa65(ed25519Twin).valid).toBe(true);

    // Same canonical subset, different signature family: the anchor never moves.
    expect(eip191Twin.qHash).not.toBe(ed25519Twin.qHash);
    expect(computePortableProofQHash({ ...ed25519Twin, [PQC_SIGNATURES_FIELD]: [] })).toBe(ed25519QHash);
  });

  it('keeps classical verification working on an envelope that also carries ML-DSA-65', async () => {
    const { envelope } = ed25519Envelope();
    expect((await verifyPortableProofEnvelope(envelope)).valid).toBe(true);

    const hybrid = signPortableProofEnvelopeMlDsa65(envelope, keys.privateKey);
    const classicalResult = await verifyPortableProofEnvelope(hybrid);
    const pqcResult = verifyPortableProofEnvelopeMlDsa65(hybrid);

    expect(classicalResult.valid).toBe(true);
    expect(classicalResult.computedQHash).toBe(hybrid.qHash);
    expect(pqcResult.valid).toBe(true);
  });

  it('round-trips a private key for pinned test vectors', () => {
    const encoded = exportMlDsa65PrivateKey(keys.privateKey);
    const restored = importMlDsa65PrivateKey(encoded);
    const resigned = signPortableProofEnvelopeMlDsa65(evmEnvelope(), restored);

    expect(verifyPortableProofEnvelopeMlDsa65(resigned).valid).toBe(true);
    expect(mlDsa65KeyId(resigned[PQC_SIGNATURES_FIELD][0].publicKey))
      .toBe(mlDsa65KeyId(signed[PQC_SIGNATURES_FIELD][0].publicKey));
  });

  it('rejects an AKP key whose material is not an ML-DSA-65 public key', () => {
    expect(() => importMlDsa65PublicJwk({ kty: 'AKP', alg: 'ML-DSA-65', pub: 'AAAA' }))
      .toThrowError(/must be 1952 bytes/);
    expect(() => importMlDsa65PublicJwk({ kty: 'EC', alg: 'ML-DSA-65', pub: 'AAAA' }))
      .toThrowError(/kty must be AKP/);
    expect(() => importMlDsa65PublicJwk({ kty: 'AKP', alg: 'ML-DSA-44', pub: 'AAAA' }))
      .toThrowError(/alg must be ML-DSA-65/);
  });

  it('requires an ML-DSA-65 private key to sign', () => {
    const { privateKey } = crypto.generateKeyPairSync('ed25519');
    expect(() => signPortableProofEnvelopeMlDsa65(evmEnvelope(), privateKey))
      .toThrowError(/requires an ML-DSA-65 private KeyObject/);
  });

  it('stays out of the package root so browser bundles never load node:crypto', async () => {
    const index = await import('../index.js');
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

    expect(index.generateMlDsa65KeyPair).toBeUndefined();
    expect(index.verifyPortableProofEnvelopeMlDsa65).toBeUndefined();
    expect(pkg.exports['./pqc']).toEqual({
      types: './types.d.ts',
      import: './pqc.js',
      require: './cjs/pqc.cjs'
    });
    expect(pkg.files).toContain('pqc.js');
  });
});
