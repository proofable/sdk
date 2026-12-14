/**
 * Post-quantum signature profile for CAIP-380 Portable Proof envelopes.
 *
 * FIPS 204 ML-DSA-65, registered in JOSE and COSE as the AKP key type with
 * COSE algorithm -49 (RFC 9964). Signing and verification run on Node's
 * built-in `node:crypto` (`ml-dsa-65`), so this module needs no third-party
 * cryptography and works offline.
 *
 * Node-only entry point: `@proofable/sdk/pqc`. It is deliberately not
 * re-exported from the package root so browser bundles never see `node:crypto`.
 *
 * The signature profile is additive. A post-quantum signature lives outside
 * the CAIP-380 canonical subset (`did`, `verifierIds`, `data`,
 * `signedTimestamp`, and exactly one chain field), so `computePortableProofQHash`
 * returns the same `qHash` byte for byte across EIP-191, Ed25519, and
 * ML-DSA-65 envelopes. Every existing record and identifier survives a
 * signature migration.
 */

import crypto from 'node:crypto';
import { SDKError } from './errors.js';
import { computePortableProofQHash, constructVerificationMessage } from './utils.js';

/** Profile identifier used in a Portable Proof envelope. */
export const ML_DSA_65_PROFILE = 'ml-dsa-65';
/** COSE algorithm identifier for ML-DSA-65 (RFC 9964). */
export const ML_DSA_65_COSE_ALG = -49;
/** JWK key type for AKP (algorithm key pair) keys (RFC 9964). */
export const ML_DSA_65_JWK_KTY = 'AKP';
/** JWK algorithm name for ML-DSA-65. */
export const ML_DSA_65_JWK_ALG = 'ML-DSA-65';
/** Node `node:crypto` algorithm name. */
export const ML_DSA_65_NODE_ALGORITHM = 'ml-dsa-65';
/** FIPS 204 ML-DSA-65 public key length in bytes. */
export const ML_DSA_65_PUBLIC_KEY_BYTES = 1952;
/** FIPS 204 ML-DSA-65 signature length in bytes. */
export const ML_DSA_65_SIGNATURE_BYTES = 3309;

/** Envelope field that carries post-quantum signatures. */
export const PQC_SIGNATURES_FIELD = 'pqSignatures';

// Re-exported so a verifier can recompute the anchor from this Node-only entry.
export { computePortableProofQHash };

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function encodeBase64Url(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

function decodeBase64Url(value, label) {
  if (typeof value !== 'string' || !BASE64URL_PATTERN.test(value)) {
    throw new SDKError(`${label} must be unpadded base64url`, 'INVALID_PQC_ENCODING');
  }
  return new Uint8Array(Buffer.from(value, 'base64url'));
}

function resolveWalletAddress(envelope) {
  if (typeof envelope.walletAddress === 'string' && envelope.walletAddress) {
    return envelope.walletAddress;
  }
  if (typeof envelope.did === 'string' && envelope.did.startsWith('did:pkh:')) {
    const address = envelope.did.slice(envelope.did.lastIndexOf(':') + 1);
    if (address) return address;
  }
  throw new SDKError(
    'portable proof envelope must carry walletAddress or a did:pkh identifier',
    'INVALID_PORTABLE_PROOF'
  );
}

/**
 * Build the exact bytes a portable proof signature covers.
 * Both the classical schemes and ML-DSA-65 sign this one message, so a
 * signature swap never changes what a verifier reconstructs.
 */
export function portableProofSigningMessage(envelope) {
  return constructVerificationMessage({ ...envelope, walletAddress: resolveWalletAddress(envelope) });
}

/** Generate an ML-DSA-65 key pair as Node KeyObjects. */
export function generateMlDsa65KeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync(ML_DSA_65_NODE_ALGORITHM);
  return { publicKey, privateKey };
}

/** Export an ML-DSA-65 public key as an RFC 9964 AKP JWK. */
export function exportMlDsa65PublicJwk(publicKey) {
  if (!publicKey || typeof publicKey.export !== 'function') {
    throw new SDKError('exportMlDsa65PublicJwk requires a Node public KeyObject', 'INVALID_PQC_KEY');
  }
  const jwk = publicKey.export({ format: 'jwk' });
  if (jwk.kty !== ML_DSA_65_JWK_KTY || jwk.alg !== ML_DSA_65_JWK_ALG || !jwk.pub) {
    throw new SDKError('key is not an ML-DSA-65 AKP public key', 'INVALID_PQC_KEY');
  }
  return { kty: jwk.kty, alg: jwk.alg, pub: jwk.pub };
}

/** Import an RFC 9964 AKP JWK as a Node public KeyObject. */
export function importMlDsa65PublicJwk(jwk) {
  if (!isPlainObject(jwk)) {
    throw new SDKError('importMlDsa65PublicJwk requires a JWK object', 'INVALID_PQC_KEY');
  }
  if (jwk.kty !== ML_DSA_65_JWK_KTY) {
    throw new SDKError(`JWK kty must be ${ML_DSA_65_JWK_KTY}`, 'INVALID_PQC_KEY');
  }
  if (jwk.alg !== ML_DSA_65_JWK_ALG) {
    throw new SDKError(`JWK alg must be ${ML_DSA_65_JWK_ALG}`, 'INVALID_PQC_KEY');
  }
  const publicKeyBytes = decodeBase64Url(jwk.pub, 'JWK pub');
  if (publicKeyBytes.length !== ML_DSA_65_PUBLIC_KEY_BYTES) {
    throw new SDKError(
      `JWK pub must be ${ML_DSA_65_PUBLIC_KEY_BYTES} bytes for ML-DSA-65`,
      'INVALID_PQC_KEY'
    );
  }
  try {
    return crypto.createPublicKey({ key: { kty: jwk.kty, alg: jwk.alg, pub: jwk.pub }, format: 'jwk' });
  } catch (error) {
    throw new SDKError(`JWK pub is not a valid ML-DSA-65 public key: ${error.message}`, 'INVALID_PQC_KEY');
  }
}

/**
 * Key ID for an AKP public key: the base64url SHA-256 of the RFC 7638
 * thumbprint input over the required members `alg`, `kty`, and `pub`.
 */
export function mlDsa65KeyId(jwk) {
  if (!isPlainObject(jwk) || !jwk.pub) {
    throw new SDKError('mlDsa65KeyId requires an AKP public JWK', 'INVALID_PQC_KEY');
  }
  const thumbprintInput = JSON.stringify({ alg: jwk.alg, kty: jwk.kty, pub: jwk.pub });
  return crypto.createHash('sha256').update(thumbprintInput, 'utf8').digest('base64url');
}

/** Export a private key for test vectors and key escrow. Never ship it in an envelope. */
export function exportMlDsa65PrivateKey(privateKey) {
  if (!privateKey || typeof privateKey.export !== 'function' || privateKey.type !== 'private') {
    throw new SDKError('exportMlDsa65PrivateKey requires a Node private KeyObject', 'INVALID_PQC_KEY');
  }
  return encodeBase64Url(privateKey.export({ format: 'der', type: 'pkcs8' }));
}

/** Import a PKCS#8 ML-DSA-65 private key exported by `exportMlDsa65PrivateKey`. */
export function importMlDsa65PrivateKey(encoded) {
  const der = decodeBase64Url(encoded, 'PKCS#8 private key');
  try {
    const key = crypto.createPrivateKey({ key: Buffer.from(der), format: 'der', type: 'pkcs8' });
    if (key.asymmetricKeyType !== ML_DSA_65_NODE_ALGORITHM) {
      throw new SDKError('PKCS#8 key is not ML-DSA-65', 'INVALID_PQC_KEY');
    }
    return key;
  } catch (error) {
    if (error instanceof SDKError) throw error;
    throw new SDKError(`PKCS#8 key is not a valid ML-DSA-65 private key: ${error.message}`, 'INVALID_PQC_KEY');
  }
}

/**
 * Sign a portable proof envelope with ML-DSA-65.
 *
 * Returns a new envelope with `qHash` recomputed and one `pqSignatures` entry
 * carrying the profile, the COSE algorithm, the key ID, the public AKP JWK,
 * and the base64url signature over `portableProofSigningMessage`.
 *
 * @param {object} envelope CAIP-380 portable proof envelope
 * @param {crypto.KeyObject} privateKey ML-DSA-65 private key
 * @param {{ publicKey?: crypto.KeyObject }} [options]
 */
export function signPortableProofEnvelopeMlDsa65(envelope, privateKey, options = {}) {
  if (!isPlainObject(envelope)) {
    throw new SDKError('signPortableProofEnvelopeMlDsa65 requires an envelope object', 'INVALID_PORTABLE_PROOF');
  }
  if (!privateKey || privateKey.type !== 'private' || privateKey.asymmetricKeyType !== ML_DSA_65_NODE_ALGORITHM) {
    throw new SDKError('signPortableProofEnvelopeMlDsa65 requires an ML-DSA-65 private KeyObject', 'INVALID_PQC_KEY');
  }

  const publicKey = options.publicKey || crypto.createPublicKey(privateKey);
  const jwk = exportMlDsa65PublicJwk(publicKey);
  const kid = mlDsa65KeyId(jwk);
  const message = portableProofSigningMessage(envelope);
  const signature = crypto.sign(null, Buffer.from(message, 'utf8'), privateKey);
  if (signature.length !== ML_DSA_65_SIGNATURE_BYTES) {
    throw new SDKError('ML-DSA-65 produced an unexpected signature length', 'PQC_SIGNATURE_INVALID');
  }

  const pqSignature = {
    profile: ML_DSA_65_PROFILE,
    alg: ML_DSA_65_COSE_ALG,
    kid,
    publicKey: jwk,
    signature: encodeBase64Url(signature)
  };

  const existing = Array.isArray(envelope[PQC_SIGNATURES_FIELD]) ? envelope[PQC_SIGNATURES_FIELD] : [];
  const kept = existing.filter((entry) => !(
    isPlainObject(entry) && entry.profile === pqSignature.profile && entry.kid === pqSignature.kid
  ));

  return {
    ...envelope,
    qHash: computePortableProofQHash(envelope),
    [PQC_SIGNATURES_FIELD]: [...kept, pqSignature]
  };
}

/**
 * Verify the ML-DSA-65 signature on a portable proof envelope.
 *
 * A verifier that requires the ML-DSA-65 profile rejects a classical-only
 * envelope, a mismatched `alg`, a mismatched `kid`, and any tampered payload
 * or signature. `downgradeRejected` is true whenever the rejection came from
 * the profile requirement rather than from a broken signature.
 *
 * @param {object} envelope portable proof envelope
 * @param {{ requireProfile?: string, expectedKid?: string }} [options]
 */
export function verifyPortableProofEnvelopeMlDsa65(envelope, options = {}) {
  const requiredProfile = options.requireProfile === undefined ? ML_DSA_65_PROFILE : options.requireProfile;
  const errors = [];
  const result = {
    valid: false,
    profile: requiredProfile,
    profileMatched: false,
    qHashValid: false,
    keyIdValid: false,
    signatureValid: false,
    downgradeRejected: false,
    computedQHash: null,
    kid: null,
    errors
  };

  if (!isPlainObject(envelope)) {
    errors.push('portable proof envelope must be an object');
    return result;
  }

  try {
    result.computedQHash = computePortableProofQHash(envelope);
  } catch (error) {
    errors.push(error.message);
    return result;
  }
  result.qHashValid = typeof envelope.qHash === 'string' &&
    envelope.qHash.toLowerCase() === result.computedQHash.toLowerCase();
  if (!result.qHashValid) errors.push('qHash does not match the canonical envelope');

  const entries = Array.isArray(envelope[PQC_SIGNATURES_FIELD]) ? envelope[PQC_SIGNATURES_FIELD] : [];
  const candidates = entries.filter((entry) => isPlainObject(entry) && entry.profile === requiredProfile);

  if (candidates.length === 0) {
    result.downgradeRejected = true;
    const carried = entries
      .filter(isPlainObject)
      .map((entry) => entry.profile)
      .filter((profile) => typeof profile === 'string');
    errors.push(carried.length === 0
      ? `envelope carries no ${requiredProfile} signature; a verifier requiring ` +
        `${requiredProfile} rejects classical-only envelopes`
      : `envelope carries no ${requiredProfile} signature; found ${carried.join(', ')}`);
    return result;
  }

  const entry = candidates[candidates.length - 1];
  result.profileMatched = true;
  result.kid = typeof entry.kid === 'string' ? entry.kid : null;

  if (entry.alg !== ML_DSA_65_COSE_ALG) {
    errors.push(`signature alg must be ${ML_DSA_65_COSE_ALG} for ${requiredProfile}; found ${String(entry.alg)}`);
  }

  let publicKey = null;
  try {
    publicKey = importMlDsa65PublicJwk(entry.publicKey);
  } catch (error) {
    errors.push(error.message);
  }

  if (publicKey) {
    const derivedKid = mlDsa65KeyId(entry.publicKey);
    result.keyIdValid = result.kid === derivedKid;
    if (!result.keyIdValid) {
      errors.push('signature key ID does not match the public key thumbprint');
    }
    if (typeof options.expectedKid === 'string' && options.expectedKid !== derivedKid) {
      result.keyIdValid = false;
      errors.push('public key does not match the expected key ID');
    }
  }

  try {
    const message = portableProofSigningMessage(envelope);
    const signature = decodeBase64Url(entry.signature, 'signature');
    if (signature.length !== ML_DSA_65_SIGNATURE_BYTES) {
      errors.push(`signature must be ${ML_DSA_65_SIGNATURE_BYTES} bytes for ML-DSA-65`);
    } else if (publicKey) {
      result.signatureValid = crypto.verify(
        null,
        Buffer.from(message, 'utf8'),
        publicKey,
        Buffer.from(signature)
      );
      if (!result.signatureValid) errors.push('ML-DSA-65 signature is invalid');
    }
  } catch (error) {
    errors.push(error.message);
  }

  result.valid = result.qHashValid &&
    result.profileMatched &&
    result.keyIdValid &&
    result.signatureValid &&
    errors.length === 0;
  return result;
}

/**
 * Gate a verifier that requires the ML-DSA-65 profile.
 * Throws `PQC_PROFILE_REQUIRED` on a classical-only envelope and
 * `PQC_SIGNATURE_INVALID` on any other failure, so a caller cannot silently
 * fall back to a weaker signature family.
 */
export function requireMlDsa65Profile(envelope, options = {}) {
  const result = verifyPortableProofEnvelopeMlDsa65(envelope, options);
  if (result.valid) return result;
  if (result.downgradeRejected) {
    throw new SDKError(
      result.errors.join('; ') || 'envelope does not carry the required ML-DSA-65 profile',
      'PQC_PROFILE_REQUIRED'
    );
  }
  throw new SDKError(result.errors.join('; ') || 'ML-DSA-65 verification failed', 'PQC_SIGNATURE_INVALID');
}
