import { BrandLogo } from "./BrandLogo";
import { DEPLOYMENT } from "../web3";

interface HeroProps {
  account: string;
  busy: boolean;
  isConfigured: boolean;
  parcelCount: number;
  pendingTransfers: number;
  disputedCount: number;
  onConnect: () => void;
  onOpenRegistry: () => void;
  onOpenVerify: () => void;
}

export function HeroSection({
  account,
  busy,
  isConfigured,
  parcelCount,
  pendingTransfers,
  disputedCount,
  onConnect,
  onOpenRegistry,
  onOpenVerify,
}: HeroProps) {
  const registeredDisplay = account ? String(parcelCount) : "On-Chain";
  const transferDisplay = account ? String(pendingTransfers) : "2-Step";
  const disputeDisplay = account ? String(disputedCount) : "Frozen";

  return (
    <section id="home" className="hero">
      <div className="container">
        <h1 className="hero-title">
          REDEFINING{" "}
          <span className="hero-inline-badge" aria-hidden="true">
            <BrandLogo size={28} />
          </span>{" "}
          THE FUTURE OF
          <br />
          LAND TITLE REGISTRY
        </h1>
        <p className="hero-subtitle">
          TerraLedger records land parcels, ownership history, and deed references on a
          private 3-node Ethereum network sealed by Clique Proof-of-Authority.
        </p>

        <div className="hero-cta-row">
          {account ? (
            <button className="btn-pill-light" onClick={onOpenRegistry}>
              Open Registry Workspace →
            </button>
          ) : (
            <button
              className="btn-pill-light"
              onClick={onConnect}
              disabled={busy || !isConfigured}
            >
              {busy ? "Connecting…" : "Connect Wallet →"}
            </button>
          )}
          <button className="btn-pill-glass" onClick={onOpenVerify}>
            Verify a Title
          </button>
        </div>

        {/* Visual Topology Stage inspired by dark emerald circuit layout */}
        <div className="topology-stage">
          <div className="topology-glow" aria-hidden="true" />

          {/* Left Glass Telemetry Card */}
          <div className="glass-telemetry-card">
            <div className="telemetry-head">
              <span className="telemetry-title">Registry State</span>
              <span className="telemetry-arrow">↗</span>
            </div>
            <p className="telemetry-sub">
              Contract status: <span>{isConfigured ? "Deployed" : "Awaiting deploy"}</span>
            </p>
            <div className="telemetry-bars">
              <div className="t-bar-col">
                <span className="t-bar-val">{registeredDisplay}</span>
                <span className="t-bar-lbl">Parcels</span>
                <div className="t-bar-fill teal" />
                <span className="t-bar-foot">Title</span>
              </div>
              <div className="t-bar-col">
                <span className="t-bar-val">{transferDisplay}</span>
                <span className="t-bar-lbl">Transfers</span>
                <div className="t-bar-fill emerald" />
                <span className="t-bar-foot">Escrow</span>
              </div>
              <div className="t-bar-col">
                <span className="t-bar-val">{disputeDisplay}</span>
                <span className="t-bar-lbl">Disputes</span>
                <div className="t-bar-fill striped" />
                <span className="t-bar-foot">Guard</span>
              </div>
            </div>
          </div>

          {/* Center Circuit Hub */}
          <div className="circuit-hub">
            <svg className="circuit-svg" viewBox="0 0 420 250" fill="none" aria-hidden="true">
              {/* Left traces */}
              <path
                d="M72 44 H142 L170 92"
                stroke="rgba(52, 211, 153, 0.38)"
                strokeWidth="1.5"
              />
              <path
                d="M72 206 H142 L170 158"
                stroke="rgba(52, 211, 153, 0.38)"
                strokeWidth="1.5"
              />
              <path d="M12 125 H148" stroke="rgba(52, 211, 153, 0.22)" strokeWidth="1.2" />
              {/* Right traces */}
              <path
                d="M348 44 H278 L250 92"
                stroke="rgba(52, 211, 153, 0.38)"
                strokeWidth="1.5"
              />
              <path
                d="M348 206 H278 L250 158"
                stroke="rgba(52, 211, 153, 0.38)"
                strokeWidth="1.5"
              />
              <path d="M272 125 H408" stroke="rgba(52, 211, 153, 0.22)" strokeWidth="1.2" />
              {/* Circuit nodes */}
              <circle cx="142" cy="44" r="3" fill="#34d399" />
              <circle cx="142" cy="206" r="3" fill="#34d399" />
              <circle cx="278" cy="44" r="3" fill="#34d399" />
              <circle cx="278" cy="206" r="3" fill="#34d399" />
            </svg>

            <div className="satellite-node sat-tl">
              <div className="sat-ring">
                <div className="sat-hex">
                  <span className="mono" style={{ fontSize: "0.72rem", color: "#6ee7b7" }}>N1</span>
                </div>
              </div>
              <span className="sat-label">lr-node1</span>
            </div>

            <div className="satellite-node sat-tr">
              <div className="sat-ring">
                <div className="sat-hex">
                  <span className="mono" style={{ fontSize: "0.72rem", color: "#6ee7b7" }}>N2</span>
                </div>
              </div>
              <span className="sat-label">lr-node2</span>
            </div>

            <div className="satellite-node sat-bl">
              <div className="sat-ring">
                <div className="sat-hex">
                  <span className="mono" style={{ fontSize: "0.72rem", color: "#6ee7b7" }}>N3</span>
                </div>
              </div>
              <span className="sat-label">lr-node3</span>
            </div>

            <div className="satellite-node sat-br">
              <div className="sat-ring">
                <div className="sat-hex">
                  <span className="mono" style={{ fontSize: "0.7rem", color: "#2dd4bf" }}>CID</span>
                </div>
              </div>
              <span className="sat-label">IPFS Deed</span>
            </div>

            <div className="hex-node-ring">
              <div className="hex-node">
                <BrandLogo size={34} />
                <span className="hex-node-label">TerraLedger</span>
                <span className="hex-node-sub">LandRegistry.sol</span>
              </div>
            </div>
          </div>

          {/* Right Glass Telemetry Card */}
          <div className="glass-telemetry-card">
            <div className="telemetry-head">
              <span className="telemetry-title">Clique Consensus</span>
              <span className="telemetry-arrow">↗</span>
            </div>
            <div className="telemetry-big">
              Chain {DEPLOYMENT.chainId}
              <small>5s block</small>
            </div>
            <div className="telemetry-chart-wrap">
              <svg viewBox="0 0 230 72" width="100%" height="100%" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="tl-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(52, 211, 153, 0.35)" />
                    <stop offset="100%" stopColor="rgba(52, 211, 153, 0.0)" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 58 C 35 50, 58 26, 92 32 C 126 38, 145 48, 178 24 C 198 10, 215 16, 230 12 L230 72 L0 72 Z"
                  fill="url(#tl-area)"
                />
                <path
                  d="M0 58 C 35 50, 58 26, 92 32 C 126 38, 145 48, 178 24 C 198 10, 215 16, 230 12"
                  stroke="#34d399"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="178" cy="24" r="4" fill="#ecfdf5" stroke="#10b981" strokeWidth="2" />
              </svg>
            </div>
            <div className="telemetry-months">
              <span>Init</span>
              <span>Buyer</span>
              <span>Registrar</span>
              <span>Sealed</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ReadmeOverviewSections() {
  return (
    <>
      <section id="features" className="section-block">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="section-kicker">Smart Contract Capabilities</div>
              <h2 className="section-title">Built for verifiable property title</h2>
            </div>
            <p className="section-desc">
              Every parcel, transfer approval, dispute freeze, and deed reference is enforced by{" "}
              <span className="mono">LandRegistry.sol</span> on-chain.
            </p>
          </div>

          <div className="features-grid">
            <article className="feature-card">
              <div className="feature-icon">◈</div>
              <h3>Role-Based Registry</h3>
              <p>
                An <span className="mono">admin</span> manages authorized registrars. Registrars
                register parcels, verify transfers, and handle disputes while owners hold title.
              </p>
            </article>

            <article className="feature-card">
              <div className="feature-icon">⇄</div>
              <h3>Multi-Party Transfer Workflow</h3>
              <p>
                A sale completes only after the buyer accepts and a registrar verifies it, preventing
                unauthorized single-party title movement.
              </p>
            </article>

            <article className="feature-card">
              <div className="feature-icon">⛓</div>
              <h3>Immutable Chain of Title</h3>
              <p>
                Every parcel preserves its complete historical ownership sequence on-chain via{" "}
                <span className="mono">getOwnershipHistory</span>.
              </p>
            </article>

            <article className="feature-card">
              <div className="feature-icon">⚑</div>
              <h3>Dispute Handling</h3>
              <p>
                Registrars can call <span className="mono">flagDispute</span> to freeze a disputed
                parcel and block transfers until <span className="mono">resolveDispute</span> is
                executed.
              </p>
            </article>

            <article className="feature-card wide">
              <div className="feature-icon">📄</div>
              <h3>IPFS Deed References & Public Title Verification</h3>
              <p>
                Each parcel stores an IPFS CID or document hash updatable by the owner or registrar.
                Anyone can inspect parcel records, survey numbers, and ownership status with{" "}
                <span className="mono">verifyOwnership</span>.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section id="workflow" className="section-block">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="section-kicker">How a Transfer Works</div>
              <h2 className="section-title">Dual-consent settlement in three steps</h2>
            </div>
            <p className="section-desc">
              Either the seller or a registrar can abort an open request with{" "}
              <span className="mono">cancelTransfer</span> before finality.
            </p>
          </div>

          <div className="workflow-grid">
            <div className="step-card">
              <div className="step-num">STEP 01 · OWNER</div>
              <h3>Initiate Transfer</h3>
              <code>initiateTransfer(landId, buyer, price)</code>
              <p>
                The current owner starts a sale, moving the parcel status to{" "}
                <strong>PendingTransfer</strong>.
              </p>
            </div>
            <div className="step-card">
              <div className="step-num">STEP 02 · BUYER</div>
              <h3>Buyer Consent</h3>
              <code>approveTransferAsBuyer(requestId)</code>
              <p>
                The designated buyer reviews the terms and records cryptographic acceptance on-chain.
              </p>
            </div>
            <div className="step-card">
              <div className="step-num">STEP 03 · REGISTRAR</div>
              <h3>Seal & Append Title</h3>
              <code>approveTransferAsRegistrar(requestId)</code>
              <p>
                Once both approvals exist, ownership transfers to the buyer, status returns to{" "}
                <strong>Registered</strong>, and the chain of title updates.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="network" className="section-block">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="section-kicker">Private Ethereum Infrastructure</div>
              <h2 className="section-title">Multi-node Clique Proof-of-Authority</h2>
            </div>
            <p className="section-desc">
              No testnet, no cloud dependency — three independent Geth signers in Multipass VMs seal
              transactions locally.
            </p>
          </div>

          <div className="arch-panel">
            <div className="arch-nodes">
              <div className="arch-node-box">
                <strong>lr-node1</strong>
                <span>Geth + Clique Signer</span>
              </div>
              <div className="arch-node-box">
                <strong>lr-node2</strong>
                <span>Geth + Clique Signer</span>
              </div>
              <div className="arch-node-box">
                <strong>lr-node3</strong>
                <span>Geth + Clique Signer</span>
              </div>
            </div>

            <div className="arch-specs">
              <div className="spec-item">
                <label>Consensus</label>
                <span>Clique PoA (5s)</span>
              </div>
              <div className="spec-item">
                <label>Chain ID</label>
                <span>{DEPLOYMENT.chainId}</span>
              </div>
              <div className="spec-item">
                <label>Wallet Bridge</label>
                <span>MetaMask (EIP-1193)</span>
              </div>
              <div className="spec-item">
                <label>Geth Release</label>
                <span>v1.13.15</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
