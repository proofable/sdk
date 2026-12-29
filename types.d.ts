declare module '@proofable/sdk' {
  export interface Eip1193Provider {
    request(args: { method: string; params?: unknown[] | Record<string, unknown> }): Promise<unknown>;
  }

  export type WalletLike = Eip1193Provider | { address?: string } | { getAddress?: () => Promise<string> } | { signMessage?: (message: string) => Promise<string> };

  export class ProofableClient {
    constructor(config?: ProofableClientConfig);

    verifyFromApp(params: VerifyFromAppParams): Promise<VerificationResult>;

    verify(params: VerifyParams): Promise<VerificationResult>;
    
    getProof(qHash: string): Promise<StatusResult>;

    getPrivateProof(qHash: string, wallet?: WalletLike | GatePrivateAuth): Promise<StatusResult>;
    
    isHealthy(): Promise<boolean>;
    
    getVerifiers(): Promise<string[]>;

    getVerifierCatalog(): Promise<VerifierCatalog>;

    createWalletLinkData(params: {
      primaryWalletAddress: string;
      secondaryWalletAddress: string;
      wallet?: WalletLike;
      chain?: string;
      signedTimestamp?: number;
      relationshipType?: 'primary' | 'personal' | 'org' | 'affiliate' | 'agent' | 'linked';
      label?: string;
    }): Promise<WalletLinkData>;

    pollProofStatus(qHash: string, options?: PollOptions): Promise<StatusResult>;

    revokeOwnProof(qHash: string, wallet?: { address: string }): Promise<boolean>;

    getProofsByWallet(walletAddress: string, options?: GetProofsOptions): Promise<ProofsResult>;

    getPrivateProofsByWallet(walletAddress: string, options?: GetProofsOptions, wallet?: WalletLike): Promise<ProofsResult>;

    gateCheck(params: GateCheckApiParams): Promise<GateCheckApiResponse>;

    /**
     * Talk to a hosted agent: one chat turn run as the agent, under the delegation you signed for it.
     * With `agentWallet`, someone else's public agent runs in your own profile, with nothing of its owner's in the conversation.
     */
    agentChat(params: AgentChatParams): Promise<AgentChatFinal>;

    /** Who this client is signed in as; `authenticated` is false with no credential. */
    me(): Promise<ProofableMe>;

    /**
     * Let your app sponsor usage: your users' checks and their chats with your agents are billed to
     * your organization within a daily credit cap. One signed record on your account.
     */
    sponsorApp(params: SponsorAppParams): Promise<SponsorAppResult>;

    /** Your credits and spend: the balance, recent events, and spend by line and by UTC day. */
    getUsage(options?: UsageOptions): Promise<UsageResult | null>;

    createGatePrivateAuth(params: {
      address: string;
      wallet?: WalletLike;
      chain?: string;
      signatureMethod?: string;
    }): Promise<GatePrivateAuth>;

    checkGate(params: CheckGateParams): Promise<CheckGateResult>;

    /** Public gate snapshot (requirements, charge, schedule , never the secret reward value). */
    getGate(gateId: string): Promise<PublicGateSnapshot>;

    /** Post-verify reward delivery for hosted gate checkout (session or wallet-bound). */
    fulfillGate(params: FulfillGateParams): Promise<GateFulfillmentResponse>;

  }

  export type PrivacyLevel = 'public' | 'private';

  export interface ProofableClientConfig {
    apiUrl?: string;
    /**
     * The credential sent as a Bearer token: a profile access key on a server, or a person's
     * access token from `ProofableSignIn`. Not required for VerifyGate or gateCheck.
     */
    apiKey?: string;
    /** Public app attribution id (non-secret). */
    appId?: string;
    /** Advanced server/app sponsor wallet. Published gate checkout resolves billing from gateId. */
    billingWallet?: string;
    sponsorOrgWallet?: string;
    orgWallet?: string;
    /** Site origin for sponsor grants and server verifyFromApp (sets Origin on Node). */
    appOrigin?: string;
    /**
     * Optional. Not required for published gate checkout.
     * Server auth for unsigned verify uses appId + Origin (appOrigin), not this field.
     */
    appLinkQHash?: string;
    paymentSignature?: string;
    extraHeaders?: Record<string, string>;
    timeout?: number;
    /** Canonical EVM identity chain for DID/signing defaults (Base mainnet 8453). NOT the anchoring rail. */
    identityChainId?: number;
    enableLogging?: boolean;
  }

  export interface FetchSponsorGrantParams {
    apiUrl?: string;
    appId: string;
    orgWallet: string;
    verifierIds?: string[];
    targetChains?: number[];
    origin?: string;
    /** What the app sponsors: its users' checks (the default) or their chats with the owner's agents. */
    scope?: 'sponsored-verification' | 'agent-chat';
    expiresInSeconds?: number;
  }

  export interface FetchSponsorGrantResult {
    sponsorGrant: string;
    exp?: number;
    orgWallet: string;
    appId: string;
    maxCredits?: number;
  }

  export function fetchSponsorGrant(params: FetchSponsorGrantParams): Promise<FetchSponsorGrantResult>;

  export interface SponsorAppParams {
    /** Your app's id: letters, digits, ".", "_", ":" or "-". */
    appId: string;
    /** The https origin your app calls from. */
    origin: string;
    /** The most credits the app may spend in a UTC day. */
    creditsPerDay: number;
    /** What the app sponsors; both by default. */
    scopes?: Array<'sponsored-verification' | 'agent-chat'>;
  }

  export interface SponsorAppResult {
    qHash: string;
    appId: string;
    origin: string;
    creditsPerDay: number;
    scopes: string[];
  }

  /** The signed-in profile, as `client.me()` returns it. */
  export interface ProofableMe {
    authenticated: boolean;
    address?: string;
    primaryAccount?: string;
    handle?: string;
    profileSummary?: Record<string, unknown>;
    [key: string]: unknown;
  }

  export interface ProofableSignInOptions {
    /** Where Proofable sends the person back: an https URL on your site. */
    redirectUri: string;
    /** The client id `register()` gave you. Omit it and `start()` registers once per instance. */
    clientId?: string;
    scope?: string;
    issuer?: string;
    resource?: string;
    fetchImpl?: typeof fetch;
  }

  export interface ProofableSignInStart {
    /** Send the person here. */
    url: string;
    state: string;
    /** Keep it until the person is back, then pass it to `finish()`. */
    verifier: string;
    clientId: string;
  }

  export interface ProofableTokens {
    accessToken: string;
    refreshToken: string | null;
    tokenType: string;
    expiresIn: number | null;
    expiresAt: number | null;
    scope: string;
  }

  /**
   * Sign your app's users in with Proofable: the same sign-in every MCP host uses, for your
   * own web app. Then act as the person with `new ProofableClient({ apiKey: tokens.accessToken })`.
   */
  export class ProofableSignIn {
    constructor(options: ProofableSignInOptions);
    redirectUri: string;
    clientId: string | null;
    /** Register your callback once and keep the client id. */
    register(): Promise<string>;
    /** Where to send the person, with the values to keep until they are back. */
    start(options?: { state?: string }): Promise<ProofableSignInStart>;
    /** Exchange the callback's code for the person's tokens. */
    finish(input: { code: string; verifier: string; state?: string; expectedState?: string; iss?: string }): Promise<ProofableTokens>;
    /** New tokens from a refresh token; the old one is spent. */
    refresh(refreshToken: string): Promise<ProofableTokens>;
  }

  export const PROOFABLE_SIGN_IN_ISSUER: string;
  export const PROOFABLE_SIGN_IN_RESOURCE: string;
  export const PROOFABLE_SIGN_IN_SCOPE: string;

  export interface VerificationOptions {
    privacyLevel?: PrivacyLevel;
    enableIpfs?: boolean;
    storeOriginalContent?: boolean;
    targetChains?: number[];
    /** Anchor the receipt on the hub registry chain. Defaults to false (receipts persist offchain). */
    publishToHub?: boolean;
    publicDisplay?: boolean;
    meta?: Record<string, any>;
    verifierOptions?: Record<string, any>;
  }

  export interface VerifierCatalogMetadataEntry {
    category?: string;
    description?: string;
    accessLevel?: 'public' | 'pro' | 'custom' | 'admin' | string;
    flowType?: 'instant' | 'interactive' | 'external_lookup' | string;
    expiryType?: 'permanent' | 'point_in_time' | 'expiring' | string;
    allowsDelegatedSubject?: boolean;
    compatibleWith?: string[];
    conflictsWith?: string[];
    supportsDirectApi?: boolean;
    supportsHostedVerify?: boolean;
    dataSchema?: Record<string, any>;
    requiredFields?: string[];
    optionalFields?: string[];
  }

  export interface VerifierCatalog {
    data: string[];
    metadata: Record<string, VerifierCatalogMetadataEntry>;
    meta?: Record<string, any>;
  }
  
  export interface VerifyFromAppParams {
    user: {
      walletAddress?: string;
      address?: string;
      identity?: string;
    };
    verifier?: VerifierId;
    content?: string | Record<string, any>;
    data?: VerificationData;
    options?: VerifyOptions;
  }

  export interface VerifyParams {
    verifier?: VerifierId;
    content?: string;
    data?: VerificationData;
    options?: VerifyOptions;

    verifierIds?: VerifierId[];
    walletAddress?: string;
    signature?: string;
    signedTimestamp?: number;
    chainId?: number;
    chain?: string;
    signatureMethod?: string;
    delegationQHash?: string;
    wallet?: WalletLike;
  }
    
  export interface ProofResult {
    qHash: string;
    status: string;
    walletAddress?: string;
    proofUrl?: string;
    crossChain?: boolean;
  }

  export interface VerificationResult {
    qHash: string;
    status: VerificationStatus;
    success: boolean;
    data?: VerificationData;
  }
  
  export interface StatusResult {
    qHash?: string;
    proofUrl?: string | null;
    success: boolean;
    status: VerificationStatus;
    data: {
      qHash?: string;
      status: string;
      walletAddress: string;
      verifierIds?: string[];
      targetChains?: number[];
      verifiedVerifiers?: Array<{
        verifierId: string;
        verified: boolean;
        data: any;
        status: string;
        zkInfo?: {
          zkStatus: string;
        };
      }>;
      crosschain?: {
        status: string;
        hubTxHash?: string;
        initiated?: number;
        completed?: number;
        totalChains?: number;
        finalized?: number;
        relayResults?: Record<string, {
          success: boolean;
          transactionHash?: string;
          completedAt?: number;
          chainId: number;
          status: string;
          gasUsed?: string;
          blockNumber?: string;
          voucherId?: string;
        }>;
        createdVouchers?: string[];
      };
      hubTransaction?: {
        txHash: string;
        timestamp: number;
        chainId: number;
        status: string;
      };
      ipfs?: {
        cid: string;
        gateway: string;
        createdAt: number;
        size: number;
      };
      options?: {
        enableIpfs?: boolean;
        disclosePortableProof?: boolean;
        publicDisplay?: boolean;
        storeOriginalContent?: boolean;
        verifierOptions?: object;
        privacyLevel?: 'private' | 'public';
        meta?: object;
      };
      meta?: {
        privacyLevel: 'private' | 'public';
        publiclyAccessible: boolean;
      };
      createdAt?: number;
      completedAt?: number;
      lastUpdated?: number;
      portableProof?: Record<string, unknown>;
    };
  }
  
  export interface PollOptions {
    interval?: number;
    timeout?: number;
    onProgress?: (status: any) => void;
  }
  
  export interface ValidationResult {
    valid: boolean;
    error?: string;
    missing?: string[];
    warnings?: string[];
  }
  
  export type CoreVerifierId =
    | 'ownership-basic'
    | 'ownership-social'       // Hosted OAuth social ownership
    | 'ownership-pseudonym'    // Pseudonymous identity verification
    | 'ownership-org-oauth'    // Hosted OAuth organization ownership
    | 'nft-ownership'
    | 'token-holding'
    | 'ownership-dns-txt'
    | 'wallet-link'
    | 'contract-ownership'
    | 'wallet-risk'            // Wallet risk assessment
    | 'proof-of-human'         // Hosted ZK personhood verification
    | 'agent-identity'
    | 'agent-delegation'
    | 'ai-content-moderation'
    | string; // Allow custom verifier IDs

  export type VerifierId = CoreVerifierId;
  
  export type VerificationStatus =
    | 'processing_verifiers'
    | 'processing_zk_proofs'
    | 'verified'
    | 'verified_no_verifiers'
    | 'verified_crosschain_initiated'
    | 'verified_crosschain_propagating'
    | 'verified_crosschain_propagated'
    | 'partially_verified'
    | 'verified_propagation_failed'
    | 'rejected'
    | 'rejected_verifier_failure'
    | 'rejected_zk_initiation_failure'
    | 'error_processing_exception'
    | 'error_initialization'
    | 'error_storage_unavailable'
    | 'error_storage_query'
    | 'not_found';
  
  
  export function constructVerificationMessage(params: {
    walletAddress: string;
    signedTimestamp: number;
    data: any;
    verifierIds: VerifierId[];
    chainId?: number;
    chain?: string;
  }): string;

  export const PORTABLE_PROOF_SIGNER_HEADER: string;
  export function canonicalizePortableProofJson(value: unknown): string;

  export function computePortableProofQHash(envelope: Record<string, any>): string;

  export function verifyPortableProofEnvelope(
    envelope: Record<string, any>,
    options?: {
      provider?: unknown;
      now?: number;
      maxAgeMs?: number;
      maxFutureMs?: number;
      requireFresh?: boolean;
      expectedSigner?: string;
      expectedDid?: string;
      trustedSigners?: string | string[];
    }
  ): Promise<{
    valid: boolean;
    qHashValid: boolean;
    didValid?: boolean;
    signatureValid: boolean;
    signerAuthorized?: boolean;
    requiresChainState?: boolean;
    computedQHash?: string;
    signer?: string | null;
    fresh?: boolean;
    ageMs?: number;
    errors: string[];
  }>;

  export function appraiseAuthorityDecision(
    envelope: Record<string, any>,
    options?: {
      provider?: unknown;
      now?: number;
      maxAgeMs?: number;
      maxFutureMs?: number;
      requireFresh?: boolean;
      expectedSigner?: string;
      expectedDid?: string;
      trustedSigners?: string | string[];
      requireAuthorityEvidence?: boolean;
      requireToolDefinition?: boolean;
      supersessionRecords?: Record<string, any>[] | Map<string, Record<string, any>>;
    }
  ): Promise<{
    valid: boolean;
    qHashValid: boolean;
    didValid?: boolean;
    signatureValid: boolean;
    signerAuthorized?: boolean;
    requiresChainState?: boolean;
    computedQHash?: string | null;
    signer?: string | null;
    dispatchOutcome: string | null;
    reason: string | null;
    definitionCheck: {
      status: 'unchanged' | 'changed' | 'unavailable' | 'inconsistent';
      changed: boolean | null;
      approvedDigest: string | null;
      dispatchDigest: string | null;
    };
    appraisalTime: number;
    recordedEvidenceState: 'established' | 'stale' | 'unavailable' | 'insufficient' | null;
    effectiveEvidenceState: 'established' | 'stale' | 'unavailable' | 'insufficient';
    recordedLifecycleState: 'active' | 'revoked' | 'denied' | 'expired' | 'superseded' | 'unknown';
    effectiveLifecycleState: 'active' | 'revoked' | 'denied' | 'expired' | 'superseded' | 'unknown';
    staleReason: 'status_observation_expired' | 'grant_expired' | null;
    statusReadAtMs: number | null;
    maxStatusAgeMs: number | null;
    expiresAt: number | null;
    supersedes: string | null;
    findings: Array<{ check: string; state: string; result: string; detail?: string }>;
    appraisalVerdict: 'ALLOW' | 'REFUSE' | 'STALE' | 'NOT_EVALUABLE' | 'HOLD' | 'INVALID';
    targetEffect: 'none' | 'committed' | 'unknown';
    errors: string[];
  }>;

  export function verifyAuthorityBundle(
    envelopes: Record<string, any>[],
    options?: {
      provider?: unknown;
      now?: number;
      maxAgeMs?: number;
      maxFutureMs?: number;
      requireFresh?: boolean;
      expectedSigner?: string;
      expectedDid?: string;
      trustedSigners?: string | string[];
      trustedApprovers?: string | string[];
      allowUntrustedSigners?: boolean;
    }
  ): Promise<{
    valid: boolean;
    envelopeCount: number;
    decisionCount: number;
    receiptCount: number;
    linkedReceiptCount: number;
    results: Record<string, any>[];
    errors: string[];
  }>;
  
  export function validateWalletAddress(address: string): boolean;

  export function validateUniversalAddress(address: string, chain?: string): boolean;
  
  export function validateTimestamp(timestamp: number, maxAgeMs?: number): boolean;
  
  export function validateQHash(qHash: string): boolean;
  
  export function normalizeAddress(address: string): string;

  export function resolveDID(
    params: {
      walletAddress?: string;
      chainId?: number;
      chain?: string;
    },
    options?: {
      endpoint?: string;
      apiUrl?: string;
      credentials?: 'omit' | 'same-origin' | 'include';
      headers?: Record<string, string>;
    }
  ): Promise<{
    did: string;
    data: unknown;
    raw: unknown;
  }>;

  export function standardizeVerificationRequest(
    params: Record<string, any>,
    options?: {
      endpoint?: string;
      apiUrl?: string;
      credentials?: 'omit' | 'same-origin' | 'include';
      headers?: Record<string, string>;
    }
  ): Promise<any>;

  export function resolveZkPassportConfig(overrides?: Record<string, any>): {
    provider: string;
    scope: string;
    checkSanctions: boolean;
    requireFaceMatch: boolean;
    faceMatchMode: string;
    [key: string]: any;
  };

  export function toHexUtf8(message: string): string;

  export function signMessage(params: {
    provider?: any;
    message: string;
    walletAddress?: string;
    chain?: string;
  }): Promise<string>;

  export function validateVerifierPayload(verifierId: string, data: any): ValidationResult;

  export function buildVerificationRequest(params: {
    verifierIds: string[];
    data: any;
    walletAddress: string;
    chainId?: number;
    chain?: string;
    options?: any;
    signedTimestamp?: number;
  }): { message: string; request: { verifierIds: string[]; data: any; walletAddress: string; signedTimestamp: number; chainId?: number; chain?: string; options?: any } };
  
  export function isTerminalStatus(status: VerificationStatus): boolean;
  
  export function isSuccessStatus(status: VerificationStatus): boolean;
  
  export function isFailureStatus(status: VerificationStatus): boolean;
  
  export function formatVerificationStatus(status: VerificationStatus): {
    label: string;
    description: string;
    color: string;
    category: string;
  };
  
  export class StatusPoller {
    constructor(client: ProofableClient, qHash: string, options?: { interval?: number; maxAttempts?: number; exponentialBackoff?: boolean; maxInterval?: number });
    poll(): Promise<StatusResult>;
  }
  
  export function formatTimestamp(timestamp: number): string;
  
  export function isSupportedChain(chainId: number): boolean;
  
  export function delay(ms: number): Promise<void>;
  
  export function withRetry<T>(fn: () => Promise<T>, options?: {
    maxAttempts?: number;
    baseDelay?: number;
    maxDelay?: number;
    backoffFactor?: number;
  }): Promise<T>;
  

  export function toAgentDelegationMaxSpend(
    humanAmount: string | number,
    decimals: number
  ): string;
  
  export const DEFAULT_HOSTED_VERIFY_URL: string;

  export function getHostedCheckoutUrl(opts?: {
    gateId?: string;
    returnUrl?: string;
    verifiers?: string[];
    preset?: string;
    mode?: string;
    intent?: string;
    origin?: string;
    oauthProvider?: string;
    /** Advanced sponsor-grant attribution. Omit when gateId is present. */
    appId?: string;
    /** Advanced sponsor wallet. Omit when gateId is present. */
    billingWallet?: string;
    baseUrl?: string;
  }): string;

  export function getHostedAgentCreateUrl(opts: {
    agentId: string;
    agentWallet: string;
    controllerWallet?: string;
    /** Existing agent-identity receipt. When set, Hosted Verify requests delegation only. */
    identityQHash?: string;
    returnUrl?: string;
    agentLabel?: string;
    agentType?: 'ai' | 'bot' | 'service' | 'automation' | 'agent' | string;
    expiresAt?: number;
    maxSpend?: string;
    allowedPaymentTypes?: string[];
    allowedActions?: string[];
    deniedActions?: string[];
    runtimePolicy?: {
      allowedProviders?: string[];
      allowedModelClasses?: string[];
      requiresHumanApproval?: boolean;
      secretsExposedToReceipt?: boolean;
    };
    approvalPolicy?: {
      humanApprovalRequiredForNewClaims?: boolean;
      preApprovedContentOnly?: boolean;
    };
    baseUrl?: string;
  }): string;

  export type ProofablePublicGateCharge = {
    enabled: boolean;
    scheme: string;
    label: string;
    amountUsd: number;
    /** Payment methods offered to visitors: 'usdc' and/or 'stripe' (card). */
    methods: Array<'usdc' | 'stripe' | string>;
    /** True when the owner can receive card payouts (Stripe Connect ready). */
    cardPayoutReady?: boolean;
    appliesTo: string;
    /** 'verifyThenCharge' (default) or 'chargeThenVerify'. */
    executionOrder?: string;
    recipient?: string;
  };

  /** One gate requirement row on the wire (protocol shape used by published gates). */
  export interface GateMatchRowWire {
    path: string;
    op?: 'eq' | 'gte' | 'lte' | string;
    value: string;
  }

  export interface GateRequirementWire {
    verifierId: string;
    match?: GateMatchRowWire[];
    optional?: boolean;
    minCount?: number;
    maxAgeMs?: number;
  }

  /** Public snapshot returned by GET /api/v1/profile/gates/{gateId} , never includes the secret reward value. */
  export interface PublicGateSnapshot {
    schemaVersion: number;
    gateId: string;
    name?: string;
    status?: string;
    version?: number;
    requirements: GateRequirementWire[];
    policy?: {
      visibility?: string;
      gateFreshnessHours?: number;
    };
    monetization?: {
      charge?: ProofablePublicGateCharge | null;
    };
    checkout?: {
      mode?: string;
      flowPlan?: {
        batches?: number;
        hasInteractive?: boolean;
        hasBackground?: boolean;
      };
      description?: string;
      successReturnUrl?: string;
    };
    marketplaceTemplate?: {
      templateId: string;
      label?: string;
      tags?: string[];
    };
    schedule?: {
      startsAt?: string;
      endsAt?: string;
    };
    artifact?: {
      type: string;
      label?: string;
    };
    /** What the buyer fills in for an AI service listing. Send the values as `serviceParameters` on fulfill. */
    serviceInputs?: Array<{ name: string; label: string; required: boolean }>;
  }

  export interface FulfillGateParams {
    gateId: string;
    /** Verified proof id for this checkout. */
    qHash: string;
    /** Required when no session cookie binds the wallet. */
    walletAddress?: string;
    /** Stripe checkout session id for paid gates (card rail). */
    paymentCheckoutSessionId?: string;
    /** USDC payment transaction hash for paid gates (wallet rail). */
    paymentTxHash?: string;
    /** Buyer-approved listing access. Required when the gate snapshot includes requestedAccess. */
    accessGrant?: {
      resources?: Array<{ kind: string; id: string }>;
      connectionQHash?: string;
      connectedAccountId?: string;
      toolkitSlug?: string;
    };
    /** The buyer's values for an AI service listing's `serviceInputs`, each up to 512 characters. */
    serviceParameters?: Array<{ name: string; value: string }>;
  }

  export interface GateFulfillmentResult {
    delivery: 'access_granted' | 'redirect' | 'download' | 'reveal' | string;
    type?: string;
    value?: string;
    label?: string;
    message?: string;
  }

  export interface GateFulfillmentResponse {
    success: boolean;
    data?: {
      gateId: string;
      qHash: string;
      fulfillment: GateFulfillmentResult;
      successReturnUrl?: string;
      /** The run an AI service order started. Its answer appears on the receipt (`meta.marketplace.serviceJob.result`) when it finishes. */
      serviceJob?: {
        jobId: string;
        qHash?: string | null;
        status?: string | null;
        proofUrl?: string | null;
      };
    };
    error?: any;
  }

  export const PROOFABLE_CONSTANTS: {
    IDENTITY_CHAIN_ID: number;
    /** Optional on-chain anchoring rail (Base Sepolia today; no mainnet hub). */
    HUB_CHAIN_ID: number;
    TESTNET_CHAINS: number[];
    API_BASE_URL: string;
    API_VERSION: string;
    SIGNATURE_MAX_AGE_MS: number;
    REQUEST_TIMEOUT_MS: number;
    DEFAULT_VERIFIERS: VerifierId[];
  };
  
  
  export class SDKError extends Error {
    code: string;
    details: any;
  }
  
  export class ApiError extends SDKError {
    statusCode: number;
    response: any;
  }
  
  export class ValidationError extends SDKError {
    field?: string;
    value?: any;
  }
  
  export class NetworkError extends SDKError {
    originalError?: Error;
  }
  
  export class ConfigurationError extends SDKError {
    configKey?: string;
  }
  
  export class VerificationError extends SDKError {
    verifierId?: string;
  }
  
  export class AuthenticationError extends SDKError {}
  

  export interface GetProofsOptions {
    limit?: number;
    offset?: number;
    cursor?: string;
    chain?: string;
    signatureMethod?: string;
    q?: string;
    qHash?: string;
    verifierId?: string;
    verifierIds?: string;
    tags?: string;
    tagPrefix?: string;
    tagContains?: string;
    tagPrefixesAll?: string;
    status?: string;
    appId?: string;
    chainCoverage?: 'hub-only' | 'cross-chain';
    privacyLevel?: 'public' | 'private';
    includeHistory?: boolean;
    includeFacets?: string;
    visibility?: 'public';
    isPublicRead?: boolean;
  }

  export interface ProofsResult {
    success: boolean;
    proofs: any[];
    totalCount: number | null;
    hasMore: boolean;
    nextOffset?: number | null;
    /** Keyset continuation when the API returns cursor paging (preferred over deep offsets). */
    nextCursor?: string | null;
    facets?: {
      tags?: string[];
      truncated?: boolean;
    } | null;
  }

  export interface GateRequirement {
    verifierId: CoreVerifierId;
    maxAgeMs?: number;
    optional?: boolean;
    minCount?: number;
    /**
     * Either the protocol wire shape (array of { path, op, value } rows , what
     * published gates store) or a flat { path: value } map for client-side checks.
     */
    match?: GateMatchRowWire[] | Record<string, any>;
  }

  export interface CheckGateParams {
    walletAddress: string;
    requirements: GateRequirement[];
    proofs?: any[];
  }

  export interface CheckGateResult {
    satisfied: boolean;
    missing: GateRequirement[];
    existing: Record<string, any>;
    allProofs: any[];
  }

  export interface AgentChatMessage {
    role: 'user' | 'assistant';
    content: string;
  }

  export interface AgentChatParams {
    /** The conversation; the last message is from the user. */
    messages: AgentChatMessage[];
    /** Run as this agent; omit to run as yourself. */
    agentId?: string;
    /**
     * The agent's account: when two of your agents share an agentId, or to talk to someone
     * else's public agent, which then runs in your own profile, with nothing of its owner's in the conversation.
     */
    agentWallet?: string;
    /** Context from your app, passed to the agent as data. */
    systemPrompt?: string;
    /** 'default' (the default) or 'advanced'; with `provider`, that provider's model id. */
    model?: string;
    /** Run on your own model key instead of hosted inference. */
    provider?: string;
    providerSecretProofQHash?: string;
    responseMode?: 'agent' | 'plan';
    turnId?: string;
    /** Every streamed event as it arrives: turn.start, answer.delta, tool.start, tool.result, final, … */
    onEvent?: (type: string, data: Record<string, unknown>) => void;
    signal?: AbortSignal;
  }

  /** A record the agent read; anyone can open it at proofable.me/proof/<qHash>. */
  export interface AgentChatCitation {
    qHash: string;
    title: string | null;
    facet: string | null;
    visibility: 'public' | 'private' | null;
  }

  /** The turn's `final` event. */
  export interface AgentChatFinal {
    turnId: string;
    outcome: 'succeeded' | 'failed' | 'blocked' | 'canceled' | 'incomplete';
    answer: string;
    citations: AgentChatCitation[];
    agent?: { agentId: string; agentWallet: string; identityQHash: string | null; delegationQHash: string | null };
    credits?: { spent: number };
    usage: Record<string, number> | null;
    model: string | null;
    provider: string | null;
    toolActivity: Array<Record<string, unknown>> | null;
    error?: { code: string; message: string; retryable: boolean };
    [key: string]: unknown;
  }

  export interface UsageOptions {
    /** First UTC day of the period, YYYY-MM-DD. */
    from?: string;
    /** Last UTC day of the period, YYYY-MM-DD. */
    to?: string;
    appId?: string;
    limit?: number;
  }

  export interface UsageResult {
    orgWallet: string;
    profileId: string | null;
    credits: { remaining?: number; allowance?: number; [key: string]: unknown } | null;
    usage: {
      limit: number;
      from?: string;
      to?: string;
      events: Array<Record<string, unknown>>;
      summary: {
        count: number;
        requiredCredits: number;
        debitedCredits: number;
        byMode: Record<string, number>;
        byStatus: Record<string, number>;
        debitedByDay: Record<string, number>;
      };
    };
  }

  export interface GateCheckApiParams {
    address?: string;
    /** Subject account. Bare address, CAIP-10, or did:pkh. New integrations use `{ accountId }`. */
    subject?: { accountId: string; chain?: string } | { address: string; chain?: string } | string;
    /** Inline Gate Policy. Mutually exclusive with `gateId`. Uses POST /proofs/check. */
    gate?: GateRequirement[];
    /** Optional published listing handle retained for checkout compatibility. */
    gateId?: string;
    verifierIds?: string[] | string;
    requireAll?: boolean;
    minCount?: number;
    sinceDays?: number;
    since?: number;
    limit?: number;
    includePrivate?: boolean;
    includeQHashes?: boolean;
    wallet?: WalletLike;
    chain?: string;
    signatureMethod?: string;
    privateAuth?: GatePrivateAuth;

    referenceType?: string;
    referenceId?: string;
    tag?: string;
    tags?: string[] | string;
    contentType?: string;
    content?: string;
    contentHash?: string;

    contractAddress?: string;
    tokenId?: string;
    chainId?: number;
    domain?: string;
    minBalance?: string;

    provider?: string;
    handle?: string;
    namespace?: string;
    ownerAddress?: string;
    riskLevel?: string;
    sanctioned?: boolean;
    poisoned?: boolean;
    primaryWalletAddress?: string;
    secondaryWalletAddress?: string;
    verificationMethod?: string;
    /** Personhood ID for proof-of-human sybil resistance matching (0x-prefixed 64-hex-char SHA-256 digest) */
    neusPersonhoodId?: string;
  }

  export interface GatePrivateAuth {
    walletAddress: string;
    signature: string;
    signedTimestamp: number;
    chain?: string;
    signatureMethod?: string;
  }

  export interface GateCheckApiResponse {
    success: boolean;
    satisfied: boolean;
    policyHash: string | null;
    gateId: string | null;
    subject: string;
    requirements: GateRequirement[] | null;
    missing: string[];
    proofs: string[];
    existing: Record<string, any>;
    expiresAt: string | number | null;
    data?: {
      eligible: boolean;
      matchedCount?: number;
      matchedQHashes?: string[];
      matchedTags?: string[];
      projections?: Array<Record<string, any>> | null;
      criteria?: Record<string, any>;
      /**
        * Per-requirement evaluation returned for inline policies and persisted listings.
       * `allRequiredSatisfied === true` is the ONLY readiness signal for gate
       * checkout; `eligible`/`matchedCount` alone are not sufficient.
       */
      gate?: {
        gateId: string | null;
        policyHash?: string;
        allRequiredSatisfied: boolean;
        satisfiedVerifierIds: string[];
        missingVerifierIds: string[];
        /** verifierId to one or more qHashes for checkout reuse (requires includeQHashes=true). */
        reusedVerifierProofs?: Record<string, string | string[]>;
        /** Per-requirement rows (requires includeQHashes=true). */
        rows?: Array<{
          verifierId: string;
          satisfied: boolean;
          qHashes?: string[];
        }>;
      };
    };
    error?: any;
  }


  export interface ApiResponse<T = any> {
    success: boolean;
    data?: T;
    error?: any;
    status?: string;
    timestamp?: number;
  }


  export const HOUR: number;
  export const DAY: number;
  export const WEEK: number;
  export const MONTH: number;
  export const YEAR: number;

  export const GATE_NFT_HOLDER: GateRequirement[];
  export const GATE_TOKEN_HOLDER: GateRequirement[];
  export const GATE_CONTRACT_ADMIN: GateRequirement[];
  export const GATE_DOMAIN_OWNER: GateRequirement[];
  export const GATE_LINKED_WALLETS: GateRequirement[];
  export const GATE_AGENT_IDENTITY: GateRequirement[];
  export const GATE_AGENT_DELEGATION: GateRequirement[];
  export const GATE_CONTENT_MODERATION: GateRequirement[];
  export const GATE_WALLET_RISK: GateRequirement[];
  export const GATE_PSEUDONYM: GateRequirement[];

  export function createGate(
    requirements: Array<CoreVerifierId | GateRequirement>
  ): GateRequirement[];

  export function defineGate(
    requirements: Array<CoreVerifierId | GateRequirement | string>
  ): GateRequirement[];

  export function sanitizeGateRequirements(input: unknown): GateRequirement[];

  export function hashGatePolicy(requirements: unknown): string;

  export function resolveGateSubjectAccountId(raw: unknown): string;

  export function combineGates(
    ...gates: GateRequirement[][]
  ): GateRequirement[];

  
  type OwnershipBasicData = {
    owner: string;
    content?: string;
    contentHash?: string;
    contentType?: string;
    reference?: {
      type:
        | 'ipfs'
        | 'ipfs-hash'
        | 'url'
        | 'license-nft'
        | 'contract'
        | 'qhash'
        | 'ethereum-tx'
        | 'on-chain-tx'
        | 'tx'
        | 'file'
        | 'doc'
        | 'media'
        | 'username-claim'
        | 'job'
        | 'job-status'
        | 'other';
      id?: string;
      title?: string;
      description?: string;
      mime?: string;
      name?: string;
      size?: number;
    };
    provenance?: {
      declaredKind?: 'human' | 'ai' | 'mixed' | 'unknown';
      aiContext?: {
        generatorType?: 'local' | 'saas' | 'agent';
        provider?: string;
        model?: string;
        runId?: string;
      };
    };
    [key: string]: any;
  };

  type OwnershipPseudonymData = {
    pseudonymId: string;
    namespace?: string;
    displayName?: string;
    metadata?: Record<string, any>;
    [key: string]: any;
  };

  type OwnershipDnsTxtData = {
    domain: string;
    walletAddress?: string;
    [key: string]: any;
  };

  type ContractOwnershipData = {
    contractAddress: string;
    chainId: number;
    walletAddress?: string;
    method?: 'owner' | 'admin' | 'accessControl';
    [key: string]: any;
  };

  type NftOwnershipData = {
    ownerAddress?: string;
    contractAddress: string;
    tokenId: string;
    tokenType?: 'erc721' | 'erc1155';
    chainId?: number;
    chain?: string;
    blockNumber?: number;
    [key: string]: any;
  };

  type TokenHoldingData = {
    ownerAddress?: string;
    contractAddress: string;
    minBalance: string;
    chainId?: number;
    chain?: string;
    blockNumber?: number;
    [key: string]: any;
  };

  type WalletRiskData = {
    walletAddress: string;
    provider?: string;
    chainId?: number;
    chain?: string;
    [key: string]: any;
  };

  type WalletLinkData = {
    primaryWalletAddress?: string;
    secondaryWalletAddress?: string;
    primaryAccountId?: string;
    secondaryAccountId?: string;
    primaryChainRef?: string;
    secondaryChainRef?: string;
    signature: string;
    chain?: string;
    signatureMethod: string;
    signedTimestamp: number;
    relationshipType?: 'primary' | 'personal' | 'org' | 'affiliate' | 'agent' | 'linked';
    label?: string;
    [key: string]: any;
  };

  type AiContentModerationData = {
    content: string;
    contentType:
      | 'image/jpeg'
      | 'image/png'
      | 'image/webp'
      | 'image/gif'
      | 'text/plain'
      | 'text/markdown'
      | 'text/x-markdown'
      | 'application/json'
      | 'application/xml';
    provider?: 'google-vision' | 'google-perspective';
    [key: string]: any;
  };

  type AgentSkillRef = {
    id: string;
    label?: string;
    version?: string;
    provider?: string;
    kind?: 'native' | 'integration' | 'plugin' | 'mcp' | 'toolkit';
    configId?: string;
    enabled?: boolean;
  };

  type AgentIdentityData = {
    agentId: string;
    agentWallet: string;
    agentChainRef: string;
    agentAccountId?: string;
    agentLabel?: string;
    agentType?: 'ai' | 'bot' | 'service' | 'automation' | 'agent';
    avatar?: string;
    description?: string;
    defaultRuntime?: {
      provider?: string;
      model?: string;
      mode?: string;
      origin?: 'hermes' | 'openclaw' | 'opencode' | 'cursor' | 'claude' | 'codex' | 'hosted' | 'other';
    };
    capabilities?: Record<string, boolean>;
    instructions?: string;
    skills?: AgentSkillRef[];
    services?: Array<{
      name: string;
      endpoint: string;
      version?: string;
    }>;
  };

  type AgentDelegationData = {
    controllerWallet: string;
    controllerChainRef: string;
    agentWallet: string;
    agentChainRef: string;
    controllerAccountId?: string;
    agentAccountId?: string;
    agentId?: string;
    maxSpend?: string;
    allowedPaymentTypes?: string[];
    receiptDisclosure?: 'none' | 'summary' | 'full';
    expiresAt?: number;
    instructions?: string;
    skills?: AgentSkillRef[];
    model?: string;
    provider?: string;
    runtimePolicy?: {
      allowedProviders?: string[];
      allowedModelClasses?: string[];
      requiresHumanApproval?: boolean;
      secretsExposedToReceipt?: boolean;
    };
    allowedActions?: string[];
    deniedActions?: string[];
    /** Exact web origins the delegated app may act from, or "*" for server callers. */
    allowedOrigins?: string[];
    approvalPolicy?: {
      humanApprovalRequiredForNewClaims?: boolean;
      preApprovedContentOnly?: boolean;
    };
  };

  type CoreVerificationData =
    | OwnershipBasicData
    | OwnershipPseudonymData
    | OwnershipDnsTxtData
    | ContractOwnershipData
    | NftOwnershipData
    | TokenHoldingData
    | WalletRiskData
    | WalletLinkData
    | AiContentModerationData
    | AgentIdentityData
    | AgentDelegationData;

  type VerificationData =
    | CoreVerificationData
    | Record<string, CoreVerificationData>
    | Record<string, any>;

  
  
  interface VerifyOptions {
    targetChains?: number[];
    /** Anchor the receipt on the hub registry chain. Defaults to false (receipts persist offchain). */
    publishToHub?: boolean;
    enableIpfs?: boolean;
    privacyLevel?: 'private' | 'public';
    publicDisplay?: boolean;
    storeOriginalContent?: boolean;
    meta?: {
      title?: string;
      description?: string;
      displayName?: string;
      contentText?: string;
      contentType?: string;
      contentDescription?: string;
      license?: string;
      publicContentLicense?: string;
      publicContentDisclaimer?: string;
      legal?: string;
      source?: string;
      campaign?: string;
      tags?: string[];
      category?: string;
    };
    reference?: {
      type:
        | 'ipfs'
        | 'ipfs-hash'
        | 'url'
        | 'license-nft'
        | 'contract'
        | 'qhash'
        | 'ethereum-tx'
        | 'on-chain-tx'
        | 'tx'
        | 'file'
        | 'doc'
        | 'media'
        | 'username-claim'
        | 'job'
        | 'job-status'
        | 'other';
      id?: string;
      title?: string;
      description?: string;
      mime?: string;
      name?: string;
      size?: number;
    };
    verifierOptions?: Record<string, any>;
    identity?: { pseudonym?: string; socials?: Record<string, string> };
  }
  
  
}

declare module '@proofable/sdk/widgets' {
  export interface VerifyGateProps {
    /** Inline Gate Policy. Mutually exclusive with `gateId`. */
    gate?: Array<{ verifierId: string; match?: Array<{ path: string; op?: string; value?: string }>; optional?: boolean; minCount?: number; maxAgeMs?: number } | string>;
    subject?: { accountId?: string; address?: string } | string;
    /** Published gate checkout handle (optional persist + commerce path). */
    gateId?: string;
    requiredVerifiers?: string[];
    onVerified?: (result: {
      qHash: string;
      qHashes?: string[];
      address?: string;
      txHash?: string | null;
      verifierIds: string[];
      verifiedVerifiers?: any[];
      proofUrl?: string | null;
      existing?: boolean;
      eligible?: boolean;
      mode?: 'create' | 'access';
      data?: any;
      results?: Array<{
        verifierId: string;
        qHash: string;
        address?: string;
        txHash?: string | null;
        verifiedVerifiers?: any[];
        proofUrl?: string | null;
      }>;
      proofsByVerifierId?: Record<string, any>;
    }) => void;
    apiUrl?: string;
    appId?: string;
    paymentSignature?: string;
    extraHeaders?: Record<string, string>;
    hostedCheckoutUrl?: string;
    oauthProvider?: string;
    style?: Record<string, any>;
    children?: any;
    strategy?: 'reuse-or-create' | 'reuse' | 'fresh';
    checkExisting?: boolean;
    allowPrivateReuse?: boolean;
    showBrand?: boolean;
    disabled?: boolean;
    buttonText?: string;
    mode?: 'create' | 'access';
    qHash?: string | null;
    wallet?: WalletLike | any;
    chain?: string;
    signatureMethod?: string;
    onStateChange?: (state: string) => void;
    onError?: (error: Error) => void;
  }

  export function VerifyGate(props: VerifyGateProps): any;

  export interface ProofBadgeProps {
    qHash?: string;
    proofUrlPattern?: string;
    size?: 'sm' | 'md';
    uiLinkBase?: string;
    apiUrl?: string;
    proof?: any;
    showChains?: boolean;
    showLabel?: boolean;
    label?: string;
    logoUrl?: string;
    onClick?: (data: { qHash: string; status: string; chainCount?: number }) => void;
    className?: string;
  }

  export function ProofBadge(props: ProofBadgeProps): any;

  export interface SimpleProofBadgeProps {
    qHash?: string;
    proofUrlPattern?: string;
    uiLinkBase?: string;
    apiUrl?: string;
    size?: 'sm' | 'md';
    label?: string;
    logoUrl?: string;
    proof?: any;
    onClick?: (data: { qHash: string; status: string }) => void;
    className?: string;
  }

  export function SimpleProofBadge(props: SimpleProofBadgeProps): any;

  export interface ProofablePillLinkProps {
    qHash?: string;
    proofUrlPattern?: string;
    uiLinkBase?: string;
    label?: string;
    size?: 'sm' | 'md';
    logoUrl?: string;
    onClick?: (data: { qHash?: string }) => void;
    className?: string;
  }

  export function ProofablePillLink(props: ProofablePillLinkProps): any;

  export interface VerifiedIconProps {
    qHash?: string;
    proofUrlPattern?: string;
    uiLinkBase?: string;
    size?: number;
    logoUrl?: string;
    tooltip?: string;
    onClick?: (data: { qHash?: string }) => void;
    className?: string;
  }

  export function VerifiedIcon(props: VerifiedIconProps): any;
}

declare module '@proofable/sdk/widgets/verify-gate' {
  export * from '@proofable/sdk/widgets';
}

declare module '@proofable/sdk/client' {
  export { ProofableClient } from '@proofable/sdk';
}

declare module '@proofable/sdk/utils' {
  export const PROOFABLE_CONSTANTS: { API_BASE_URL: string; [key: string]: unknown };
  export const DEFAULT_HOSTED_VERIFY_URL: string;
  export const PORTABLE_PROOF_SIGNER_HEADER: string;
  export function toHexUtf8(input: string): string;
  export function computeContentHash(input: string): string;
  export function deriveDid(address: string, chainIdOrChain?: number | string): string;
  export function resolveDID(params: { address?: string; chain?: number; endpoint?: string }, options?: Record<string, unknown>): Promise<{ did: string; data: unknown; raw: unknown }>;
  export function signMessage(params: { wallet?: unknown; message: string; account?: string }, options?: Record<string, unknown>): Promise<string>;
  export function standardizeVerificationRequest(params: Record<string, unknown>, options?: Record<string, unknown>): Promise<unknown>;
  export function resolveZkPassportConfig(params: Record<string, unknown>): unknown;
  export function validateVerifierPayload(verifierId: string, data: unknown): boolean;
  export function buildVerificationRequest(params: Record<string, unknown>): Record<string, unknown>;
  export function createVerificationData(params: Record<string, unknown>): { stableRefId: string; [key: string]: unknown };
  export function validateSignatureComponents(params: Record<string, unknown>): boolean;
  export function validateWalletAddress(address: string): boolean;
  export function validateUniversalAddress(address: string): boolean;
  export function validateTimestamp(ts: unknown): boolean;
  export function validateQHash(qHash: string): boolean;
  export function normalizeAddress(address: string): string;
  export function isTerminalStatus(status: string): boolean;
  export function isSuccessStatus(status: string): boolean;
  export function isFailureStatus(status: string): boolean;
  export function formatVerificationStatus(status: string): string;
  export function formatTimestamp(ts: unknown): string;
  export function isSupportedChain(chainId: number): boolean;
  export function constructVerificationMessage(params: Record<string, unknown>): string;
  export function canonicalizePortableProofJson(value: unknown): string;
  export function computePortableProofQHash(envelope: Record<string, unknown>): string;
  export function verifyPortableProofEnvelope(envelope: Record<string, unknown>, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  export function appraiseAuthorityDecision(envelope: Record<string, unknown>, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  export function verifyAuthorityBundle(envelopes: Record<string, unknown>[], options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  export function withRetry<T>(fn: () => Promise<T>, options?: { retries?: number; delayMs?: number; isRetryable?: (e: unknown) => boolean }): Promise<T>;
  export function delay(ms: number): Promise<void>;
  export function getHostedCheckoutUrl(params: Record<string, unknown>): string;
  export function getHostedAgentCreateUrl(params: Record<string, unknown>): string;
  export function toAgentDelegationMaxSpend(amount: string, decimals?: number): string;
  class StatusPoller {
    constructor(options?: Record<string, unknown>);
    poll(options: Record<string, unknown>): Promise<unknown>;
    stop(): void;
  }
  export { StatusPoller };
}

declare module '@proofable/sdk/errors' {
  export class SDKError extends Error {
    code: string;
    details?: unknown;
    constructor(message: string, code?: string, details?: unknown);
  }
  export class ApiError extends SDKError {
    statusCode: number;
    isPaymentRequired?: boolean;
    paymentRequired?: string | null;
    static fromResponse(response: { status?: number; statusCode?: number; headers?: { get?: (name: string) => string | null } | Record<string, string> }, payload?: unknown): ApiError;
  }
  export class ValidationError extends SDKError {}
  export class NetworkError extends SDKError {}
  export class ConfigurationError extends SDKError {}
  export class VerificationError extends SDKError {}
  export class AuthenticationError extends SDKError {}
}

declare module '@proofable/sdk/gates' {
  export const HOUR: number;
  export const DAY: number;
  export const WEEK: number;
  export const MONTH: number;
  export const YEAR: number;
  export const GATE_NFT_HOLDER: string;
  export const GATE_TOKEN_HOLDER: string;
  export const GATE_CONTRACT_ADMIN: string;
  export const GATE_DOMAIN_OWNER: string;
  export const GATE_LINKED_WALLETS: string;
  export const GATE_AGENT_IDENTITY: string;
  export const GATE_AGENT_DELEGATION: string;
  export const GATE_CONTENT_MODERATION: string;
  export const GATE_WALLET_RISK: string;
  export const GATE_PSEUDONYM: string;
  export function createGate(params: Record<string, unknown>): Record<string, unknown>;
  export function combineGates(...gates: Record<string, unknown>[]): Record<string, unknown>;
}

declare module '@proofable/sdk/runtime-mount' {
  export const RUNTIME_MOUNT_SCHEMA: string;

  export interface RuntimeMountBundle {
    schema: string;
    mountedAt: string;
    trust: {
      identityQHash: string;
      delegationQHash: string | null;
      identityProofUrl: string;
      delegationProofUrl: string | null;
    };
    authority: {
      mode: 'controller' | 'delegated' | 'unbound';
      controllerWallet: string | null;
    };
    identity: {
      agentId: string;
      agentWallet: string;
      agentLabel: string;
      agentType: string;
      description?: string;
      instructions?: string;
      capabilities: string[];
      skills: unknown[];
      services?: unknown[];
      defaultRuntime?: { provider?: string; model?: string; mode?: string; origin?: 'hermes' | 'openclaw' | 'opencode' | 'cursor' | 'claude' | 'codex' | 'hosted' | 'other' };
    };
    delegation: Record<string, unknown> | null;
    tools: unknown[];
    resources: unknown[];
    secretBindings: unknown[];
    memoryRefs?: unknown[];
    enforce: {
      deniedActions: string[];
      allowedActions?: string[];
      requiresHumanApproval?: boolean;
      approvalPolicy?: {
        humanApprovalRequiredForNewClaims?: boolean;
        preApprovedContentOnly?: boolean;
      };
    };
    contextPack: {
      identityCount: number;
      delegationCount: number;
      activeDelegations: number;
      capabilitiesSummary: string[];
      skillsSummary: string[];
    };
  }

  export interface RuntimeActionDecision {
    decision: 'allowed' | 'denied' | 'approval_required';
    allowed: boolean;
    action: string;
    code:
      | 'ACTION_ALLOWED'
      | 'ACTION_REQUIRED'
      | 'MOUNT_REQUIRED'
      | 'PERMISSION_REQUIRED'
      | 'PERMISSION_EXPIRED'
      | 'ACTION_DENIED'
      | 'ACTION_NOT_ALLOWED'
      | 'HUMAN_APPROVAL_REQUIRED';
    message: string;
  }

  export interface AgentIdentityRow {
    qHash?: string | null;
    agentId?: string | null;
    agentWallet?: string | null;
    agentLabel?: string | null;
    agentType?: string | null;
    description?: string | null;
    capabilities?: string[] | Record<string, boolean>;
    skills?: unknown[];
    instructions?: string | null;
    services?: unknown[];
    defaultRuntime?: { provider?: string; model?: string; mode?: string; origin?: 'hermes' | 'openclaw' | 'opencode' | 'cursor' | 'claude' | 'codex' | 'hosted' | 'other' } | null;
  }

  export interface AgentDelegationRow {
    qHash?: string | null;
    controllerWallet?: string | null;
    agentWallet?: string | null;
    agentId?: string | null;
    scope?: string | null;
    allowedActions?: unknown[];
    deniedActions?: unknown[];
    runtimePolicy?: {
      allowedProviders?: string[];
      allowedModelClasses?: string[];
      requiresHumanApproval?: boolean;
      secretsExposedToReceipt?: boolean;
    } | null;
    approvalPolicy?: {
      humanApprovalRequiredForNewClaims?: boolean;
      preApprovedContentOnly?: boolean;
    } | null;
    expiresAt?: number | null;
    isExpired?: boolean;
    maxSpend?: string | number | null;
    instructions?: string | null;
    skills?: unknown[];
    provider?: string | null;
    model?: string | null;
  }

  export interface AgentRoster {
    identities: AgentIdentityRow[];
    delegations: AgentDelegationRow[];
  }

  export function normalizeWallet(value: unknown): string;
  export function normalizeQHash(value: unknown): string;
  export function isDelegationExpired(expiresAt: number | null | undefined): boolean;
  export function pickIdentity(
    identities: AgentIdentityRow[],
    selector: { agentId?: string | null; agentWallet?: string | null; identityQHash?: string | null }
  ): AgentIdentityRow | null;
  export function pickActiveDelegation(
    delegations: AgentDelegationRow[],
    controllerWallet: string,
    agentWallet: string,
    agentId: string
  ): AgentDelegationRow | null;
  export function extractAgentContextFromProofs(proofs: unknown): AgentRoster;
  export function buildRuntimeBundle(input: {
    identity: AgentIdentityRow;
    delegation: AgentDelegationRow | null;
    identityQHash?: string | null;
    delegationQHash?: string | null;
    controllerWallet?: string | null;
    tools?: unknown[];
    resources?: unknown[];
    secretBindings?: unknown[];
  }): RuntimeMountBundle;
  export function buildRuntimeMountFromRoster(
    roster: AgentRoster,
    selector: { agentId?: string; agentWallet?: string; identityQHash?: string },
    controllerWallet: string,
    mountContext?: { tools?: unknown[]; resources?: unknown[]; secretBindings?: unknown[] }
  ): RuntimeMountBundle | { error: string; message: string };
  export function profileAgentToIdentitySeed(profileAgent: Record<string, unknown>): AgentIdentityRow;
  export function isRuntimeBundle(value: unknown): boolean;
  export function evaluateMountFileHealth(manifest: unknown): {
    mountFileValid: boolean;
    missingDelegation: boolean;
    delegationExpired: boolean;
    needsRefresh: boolean;
    reason: string | null;
  };
  export function evaluateRuntimeAction(
    bundle: RuntimeMountBundle | Record<string, unknown> | null | undefined,
    action: string,
    options?: { irreversible?: boolean }
  ): RuntimeActionDecision;
  export function resolveRuntimeBundleFromMcp(input: {
    callMcpTool: (args: { name: string; args?: Record<string, unknown>; accessKey?: string; sessionId?: string; signal?: AbortSignal }) => Promise<{ ok: boolean; payload?: unknown; error?: string }>;
    initializeMcp?: () => Promise<{ sessionId: string }>;
    accessKey: string;
    agentId?: string;
    agentWallet?: string;
    identityQHash?: string;
    signal?: AbortSignal;
  }): Promise<RuntimeMountBundle>;
}

declare module '@proofable/sdk/runtime-adapters' {
  export const MOUNT_MANIFEST_RELATIVE: string;
  export const RUNTIME_POINTER_SCHEMA: string;
  export const APPLY_HOSTS: readonly string[];
  export const APPLY_HOST_ALIASES: Readonly<Record<string, string>>;
  export const ACP_POINTER_DIRS: Readonly<Record<string, string>>;
  export function normalizeApplyHost(value: string | null | undefined): string | null;
  export function sanitizeAgentIdForFilename(agentId: string): string;
  export function bundleToCursorRules(bundle: Record<string, unknown>): string;
  export function bundleToClaudeMd(bundle: Record<string, unknown>): string;
  export function bundleToCodexJson(bundle: Record<string, unknown>): string;
  export function readMountManifest(cwd: string): Record<string, unknown> | null;
  export function writeMountManifest(bundle: Record<string, unknown>, cwd: string): string;
  export function applyRuntimeBundle(
    flavor: 'cursor' | 'claude' | 'codex' | 'hermes' | 'openclaw' | 'opencode' | 'vscode',
    bundle: Record<string, unknown>,
    cwd: string,
    options?: { dryRun?: boolean }
  ): { flavor: string; written: string[]; primary: string; manifestPath: string };
}

declare module '@proofable/sdk/mcp-hosts' {
  export const PROOFABLE_MCP_SERVER_NAME: string;
  export const PROOFABLE_MCP_URL: string;
  export const PROOFABLE_MCP_SETUP_DOCS_URL: string;
  export const MCP_INSTALL_CLIENTS: string[];
  export const MCP_INSTALL_SHORTCUT_HOSTS: string[];
  export const IDE_HOST_LABELS: Record<string, string>;
  export const IDE_HOST_BRAND_LOGOS: Record<string, string>;
  export const PROOFABLE_PKG: string;
  export const PROOFABLE_INSTALL_CLI: string;
  export const PROOFABLE_NPX: string;
  export const PROOFABLE_SETUP_CLI: string;
  export const PROOFABLE_SETUP_NPX: string;
  export const PROOFABLE_AUTH_CLI: string;
  export const PROOFABLE_DOCTOR_CLI: string;
  export const PROOFABLE_EXAMPLES_CLI: string;
  export const PROOFABLE_AUTH_NPX: string;
  export const PROOFABLE_DOCTOR_NPX: string;
  export const PROOFABLE_EXAMPLES_NPX: string;
  export const PROOFABLE_QUICKSTART_NPX: string;
  export const PROOFABLE_MOUNT_WORKFLOW: string;
  export function proofableMountApply(agentId: string, host?: 'cursor' | 'claude' | 'codex' | 'hermes' | 'openclaw' | 'opencode'): string;
  export function proofableMountApplyNpx(agentId: string, host?: 'cursor' | 'claude' | 'codex' | 'hermes' | 'openclaw' | 'opencode'): string;
  export function proofableCmd(subcommand: string): string;
  export function proofableNpx(subcommand: string): string;
  export function buildMcpHttpConfig(accessKey?: string | null): { type: 'http'; url: string; headers?: { Authorization: string } };
  export function buildCursorMcpConfig(accessKey?: string | null): { url: string; headers?: { Authorization: string } };
  export function buildVsCodeMcpConfig(accessKey?: string | null): { type: 'http'; url: string; headers?: { Authorization: string } };
  export function buildGenericMcpJsonConfig(accessKey?: string | null, options?: { envVar?: boolean }): string;
  export function buildGenericMcpJsonConfigUrlOnly(): string;
  export function buildAuthCommandForClient(client: 'claude' | 'codex' | 'cursor' | 'vscode'): string;
  export function buildSetupCommandForClient(client: 'claude' | 'codex' | 'cursor' | 'vscode', accessKey?: string | null): string;
  export function buildSetupCommandForHost(host: 'cursor' | 'claude' | 'codex', accessKey?: string | null): string;
  export function buildSetupNpxOneLiner(client?: 'claude' | 'codex' | 'cursor' | 'vscode'): string;
}

declare module '@proofable/sdk/cli-commands' {
  export const PROOFABLE_PKG: string;
  export const PROOFABLE_INSTALL_CLI: string;
  export const PROOFABLE_NPX: string;
  export const PROOFABLE_SETUP_CLI: string;
  export const PROOFABLE_AUTH_CLI: string;
  export const PROOFABLE_DOCTOR_CLI: string;
  export const PROOFABLE_EXAMPLES_CLI: string;
  export const PROOFABLE_SETUP_NPX: string;
  export const PROOFABLE_AUTH_NPX: string;
  export const PROOFABLE_DOCTOR_NPX: string;
  export const PROOFABLE_EXAMPLES_NPX: string;
  export const PROOFABLE_QUICKSTART_NPX: string;
  export const PROOFABLE_MOUNT_WORKFLOW: string;
  export function proofableMountApply(agentId: string, host?: 'cursor' | 'claude' | 'codex' | 'hermes' | 'openclaw' | 'opencode'): string;
  export function proofableMountApplyNpx(agentId: string, host?: 'cursor' | 'claude' | 'codex' | 'hermes' | 'openclaw' | 'opencode'): string;
  export function proofableCmd(subcommand: string): string;
  export function proofableNpx(subcommand: string): string;
}

declare module '@proofable/sdk/sponsor' {
  export function fetchSponsorGrant(params?: {
    apiUrl?: string;
    appId: string;
    orgWallet: string;
    verifierIds?: string[];
    targetChains?: number[];
    origin?: string;
    scope?: 'sponsored-verification' | 'agent-chat';
    expiresInSeconds?: number;
    fetchImpl?: typeof fetch;
  }): Promise<{
    sponsorGrant: string;
    exp?: number;
    orgWallet: string;
    appId: string;
    maxCredits?: number;
  }>;
}

declare module '@proofable/sdk/sign-in' {
  export { ProofableSignIn, ProofableSignInOptions, ProofableSignInStart, ProofableTokens, PROOFABLE_SIGN_IN_ISSUER, PROOFABLE_SIGN_IN_RESOURCE, PROOFABLE_SIGN_IN_SCOPE } from '@proofable/sdk';
}

declare module '@proofable/sdk/brand-mark' {
  export const PROOFABLE_MARK_CDN_ORIGIN: string;
  export function brandPackUrl(file: string): string;
  export const PROOFABLE_DEFAULT_MARK_URL: string;
  export const PROOFABLE_COMPANY_LOGO_URL: string;
  export const PROOFABLE_COMPANY_LOGO_DARK_URL: string;
  export const PROOFABLE_DEFAULT_OG_IMAGE_URL: string;
}

declare module '@proofable/sdk/pqc' {
  import type { KeyObject } from 'node:crypto';

  export const ML_DSA_65_PROFILE: 'ml-dsa-65';
  export const ML_DSA_65_COSE_ALG: -49;
  export const ML_DSA_65_JWK_KTY: 'AKP';
  export const ML_DSA_65_JWK_ALG: 'ML-DSA-65';
  export const ML_DSA_65_NODE_ALGORITHM: 'ml-dsa-65';
  export const ML_DSA_65_PUBLIC_KEY_BYTES: 1952;
  export const ML_DSA_65_SIGNATURE_BYTES: 3309;
  export const PQC_SIGNATURES_FIELD: 'pqSignatures';

  export interface MlDsa65PublicJwk {
    kty: 'AKP';
    alg: 'ML-DSA-65';
    pub: string;
  }

  export interface MlDsa65Signature {
    profile: string;
    alg: number;
    kid: string;
    publicKey: MlDsa65PublicJwk;
    signature: string;
  }

  export interface MlDsa65PortableProofEnvelope {
    [key: string]: unknown;
    pqSignatures?: MlDsa65Signature[];
  }

  export interface MlDsa65VerifyResult {
    valid: boolean;
    profile: string;
    profileMatched: boolean;
    qHashValid: boolean;
    keyIdValid: boolean;
    signatureValid: boolean;
    downgradeRejected: boolean;
    computedQHash: string | null;
    kid: string | null;
    errors: string[];
  }

  export interface MlDsa65VerifyOptions {
    requireProfile?: string;
    expectedKid?: string;
  }

  export function computePortableProofQHash(envelope: unknown): string;
  export function portableProofSigningMessage(envelope: unknown): string;
  export function generateMlDsa65KeyPair(): { publicKey: KeyObject; privateKey: KeyObject };
  export function exportMlDsa65PublicJwk(publicKey: KeyObject): MlDsa65PublicJwk;
  export function importMlDsa65PublicJwk(jwk: MlDsa65PublicJwk): KeyObject;
  export function mlDsa65KeyId(jwk: MlDsa65PublicJwk): string;
  export function exportMlDsa65PrivateKey(privateKey: KeyObject): string;
  export function importMlDsa65PrivateKey(encoded: string): KeyObject;
  export function signPortableProofEnvelopeMlDsa65<T extends MlDsa65PortableProofEnvelope>(
    envelope: T,
    privateKey: KeyObject,
    options?: { publicKey?: KeyObject }
  ): T & { qHash: string; pqSignatures: MlDsa65Signature[] };
  export function verifyPortableProofEnvelopeMlDsa65(
    envelope: unknown,
    options?: MlDsa65VerifyOptions
  ): MlDsa65VerifyResult;
  export function requireMlDsa65Profile(envelope: unknown, options?: MlDsa65VerifyOptions): MlDsa65VerifyResult;
}
