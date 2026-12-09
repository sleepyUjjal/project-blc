import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Contract, JsonRpcSigner, formatEther, parseEther } from "ethers";
import {
  DEPLOYMENT,
  connectWallet,
  getRegistry,
  hasWallet,
  isConfigured,
  parseLand,
  parseTransfer,
  shortAddress,
  switchToRequiredChain,
  formatTimestamp,
} from "./web3";
import { LAND_STATUS, transferState, isActive } from "./types";
import type { Land, TransferRequest } from "./types";
import { BrandLogo } from "./components/BrandLogo";
import { HeroSection, ReadmeOverviewSections } from "./components/LandingSections";

type Tab = "lands" | "transfers" | "register" | "verify" | "admin";
type NavSection = "home" | "features" | "workflow" | "network" | "workspace";
type Notice = { kind: "ok" | "err" | "info"; text: string } | null;
type RunFn = (label: string, action: () => Promise<unknown>) => Promise<boolean>;

function errorText(error: any): string {
  return (
    error?.shortMessage ||
    error?.reason ||
    error?.info?.error?.message ||
    error?.message ||
    String(error)
  );
}

const STATUS_CLASS: Record<number, string> = {
  0: "badge ok",
  1: "badge warn",
  2: "badge bad",
};

export default function App() {
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [lands, setLands] = useState<Land[]>([]);
  const [transfers, setTransfers] = useState<TransferRequest[]>([]);
  const [isRegistrar, setIsRegistrar] = useState(false);
  const [admin, setAdmin] = useState("");
  const [tab, setTab] = useState<Tab>("lands");
  const [activeNav, setActiveNav] = useState<NavSection>("home");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [history, setHistory] = useState<string[]>([]);

  const signerRef = useRef<JsonRpcSigner | null>(null);
  const registryRef = useRef<Contract | null>(null);
  const accountRef = useRef("");
  const workspaceRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    accountRef.current = account;
  }, [account]);

  const scrollToWorkspace = useCallback((targetTab?: Tab) => {
    if (targetTab) setTab(targetTab);
    setActiveNav("workspace");
    requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const scrollToSection = useCallback((section: NavSection) => {
    setActiveNav(section);
    const el = document.getElementById(section);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const connect = useCallback(async () => {
    if (!isConfigured()) {
      setNotice({
        kind: "err",
        text: "Contract address is not configured. Deploy first, then reload.",
      });
      return;
    }
    if (!hasWallet()) {
      setNotice({ kind: "err", text: "No Ethereum wallet detected. Install MetaMask." });
      return;
    }
    setBusy(true);
    try {
      const { signer, account: acct, chainId: cid } = await connectWallet();
      signerRef.current = signer;
      registryRef.current = getRegistry(signer);
      setAccount(acct);
      setChainId(cid);
      setNotice(null);
    } catch (error) {
      setNotice({ kind: "err", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    const registry = registryRef.current;
    if (!registry) return;
    const count = Number(await registry.landCount());
    const landList: Land[] = [];
    for (let i = 1; i <= count; i++) {
      landList.push(parseLand(await registry.getLand(i)));
    }
    const requestCount = Number(await registry.requestCount());
    const transferList: TransferRequest[] = [];
    for (let i = 1; i <= requestCount; i++) {
      transferList.push(parseTransfer(await registry.transfers(i)));
    }
    const [registrarFlag, adminAddress] = await Promise.all([
      registry.isRegistrar(accountRef.current),
      registry.admin(),
    ]);
    setLands(landList);
    setTransfers(transferList);
    setIsRegistrar(Boolean(registrarFlag));
    setAdmin(String(adminAddress));
  }, []);

  const run = useCallback<RunFn>(
    async (label, action) => {
      setBusy(true);
      setNotice({ kind: "info", text: `${label}… confirm in your wallet.` });
      try {
        const tx: any = await action();
        if (tx && typeof tx.wait === "function") await tx.wait();
        setNotice({ kind: "ok", text: `${label} confirmed.` });
        await loadData();
        return true;
      } catch (error) {
        setNotice({ kind: "err", text: errorText(error) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [loadData]
  );

  useEffect(() => {
    if (!hasWallet()) return;
    (async () => {
      try {
        const accounts: string[] = await window.ethereum.request({ method: "eth_accounts" });
        if (accounts.length > 0) await connect();
      } catch {
        /* ignore */
      }
    })();
  }, [connect]);

  useEffect(() => {
    if (!hasWallet()) return;
    const onAccounts = (accounts: string[]) => {
      if (accounts.length === 0) {
        signerRef.current = null;
        registryRef.current = null;
        setAccount("");
        setLands([]);
        setTransfers([]);
      } else {
        connect();
      }
    };
    const onChain = () => connect();
    window.ethereum.on?.("accountsChanged", onAccounts);
    window.ethereum.on?.("chainChanged", onChain);
    return () => {
      window.ethereum.removeListener?.("accountsChanged", onAccounts);
      window.ethereum.removeListener?.("chainChanged", onChain);
    };
  }, [connect]);

  const wrongChain = Boolean(account) && chainId !== null && chainId !== DEPLOYMENT.chainId;

  useEffect(() => {
    if (!account || wrongChain || !registryRef.current) return;
    loadData().catch((error) => setNotice({ kind: "err", text: errorText(error) }));
  }, [account, chainId, wrongChain, loadData]);

  useEffect(() => {
    const registry = registryRef.current;
    if (!registry || selectedId === null) {
      setHistory([]);
      return;
    }
    registry
      .getOwnershipHistory(selectedId)
      .then((owners: any) => setHistory(owners.map(String)))
      .catch(() => setHistory([]));
  }, [selectedId, lands]);

  const registry = registryRef.current;
  const selectedLand = lands.find((land) => land.id === selectedId) ?? null;
  const myLands = lands.filter(
    (land) => land.owner.toLowerCase() === account.toLowerCase()
  );
  const activeTransfers = transfers.filter(isActive);
  const disputedLands = lands.filter((land) => land.status === 2);

  async function handleSwitch() {
    setBusy(true);
    try {
      await switchToRequiredChain();
      await connect();
    } catch (error) {
      setNotice({ kind: "err", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="container navbar-inner">
          <a
            href="#home"
            className="brand-link"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("home");
            }}
          >
            <BrandLogo size={30} />
            <span className="brand-name">
              TerraLedger
              <span className="brand-tag">PoA</span>
            </span>
          </a>

          <nav className="nav-pill" aria-label="Primary navigation">
            {(
              [
                ["home", "Home"],
                ["features", "Features"],
                ["workflow", "Transfers"],
                ["network", "Network"],
                ["workspace", "Registry DApp"],
              ] as [NavSection, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                className={`nav-pill-btn ${activeNav === key ? "active" : ""}`}
                onClick={() =>
                  key === "workspace" ? scrollToWorkspace() : scrollToSection(key)
                }
              >
                {activeNav === key && <span className="nav-dot" />}
                {label}
              </button>
            ))}
          </nav>

          <div className="nav-actions">
            <span className={`chain-pill ${wrongChain ? "bad" : "ok"}`}>
              <span className="status-dot" />
              chain {chainId ?? DEPLOYMENT.chainId}
            </span>
            {account ? (
              <button
                className="wallet-btn"
                title={account}
                onClick={() => scrollToWorkspace("lands")}
              >
                {shortAddress(account)}
                {isRegistrar ? " · registrar" : ""}
              </button>
            ) : (
              <button className="wallet-btn" onClick={connect} disabled={busy}>
                {busy ? "Connecting…" : "Connect Wallet"}
              </button>
            )}
          </div>
        </div>
      </header>

      <HeroSection
        account={account}
        busy={busy}
        isConfigured={isConfigured()}
        parcelCount={lands.length}
        pendingTransfers={activeTransfers.length}
        disputedCount={disputedLands.length}
        onConnect={connect}
        onOpenRegistry={() => scrollToWorkspace("lands")}
        onOpenVerify={() => scrollToWorkspace("verify")}
      />

      <section id="workspace" ref={workspaceRef} className="workspace-section">
        <div className="container">
          {!isConfigured() && (
            <div className="banner warn">
              No contract address found. Run <code>npm run network:up</code> or deploy
              with <code>npm run deploy:local</code>, then reload.
            </div>
          )}

          {notice && (
            <div className={`notice ${notice.kind}`} onClick={() => setNotice(null)}>
              {notice.text}
            </div>
          )}

          {!account ? (
            <section className="connect-panel">
              <h2>Registry Workspace</h2>
              <p>
                Connect MetaMask to the private Clique PoA network to register parcels,
                approve multi-party transfers, manage disputes, and verify titles on-chain.
              </p>
              <button
                className="btn primary"
                onClick={connect}
                disabled={busy || !isConfigured()}
              >
                {busy ? "Connecting…" : "Connect Wallet"}
              </button>
              <p className="muted small" style={{ marginTop: "14px", marginBottom: 0 }}>
                RPC {DEPLOYMENT.rpcUrl || "not configured"} · Chain ID {DEPLOYMENT.chainId}
              </p>
            </section>
          ) : wrongChain ? (
            <section className="connect-panel">
              <h2>Wrong network</h2>
              <p>
                Your wallet is on chain {chainId}. This registry lives on chain{" "}
                {DEPLOYMENT.chainId}.
              </p>
              <button className="btn primary" onClick={handleSwitch} disabled={busy}>
                Switch to chain {DEPLOYMENT.chainId}
              </button>
            </section>
          ) : (
            <main>
              <div className="section-head" style={{ marginBottom: "18px" }}>
                <div>
                  <div className="section-kicker">Live On-Chain Workspace</div>
                  <h2 className="section-title">Land Registry Console</h2>
                </div>
              </div>

              <section className="summary">
                <div className="stat">
                  <span className="stat-value">{lands.length}</span>
                  <span className="stat-label">Registered parcels</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{activeTransfers.length}</span>
                  <span className="stat-label">Pending transfers</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{myLands.length}</span>
                  <span className="stat-label">Parcels you own</span>
                </div>
                <div className="stat">
                  <span className="stat-value small-value">
                    {admin ? shortAddress(admin) : "—"}
                  </span>
                  <span className="stat-label">Admin</span>
                </div>
              </section>

              <nav className="tabs">
                {(
                  [
                    ["lands", "Parcels"],
                    ["transfers", "Transfers"],
                    ["register", "Register"],
                    ["verify", "Verify"],
                    ["admin", "Registrar"],
                  ] as [Tab, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    className={`tab ${tab === key ? "active" : ""}`}
                    onClick={() => setTab(key)}
                  >
                    {label}
                    {key === "register" && !isRegistrar && <span className="lock"> 🔒</span>}
                  </button>
                ))}
                <button className="btn ghost refresh" onClick={() => loadData()} disabled={busy}>
                  ↻ Refresh
                </button>
              </nav>

              {tab === "lands" && (
                <>
                  <section className="panel">
                    <h2>All parcels</h2>
                    {lands.length === 0 ? (
                      <p className="muted">No parcels registered yet.</p>
                    ) : (
                      <div className="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Survey</th>
                              <th>Location</th>
                              <th>Area</th>
                              <th>Owner</th>
                              <th>Status</th>
                              <th />
                            </tr>
                          </thead>
                          <tbody>
                            {lands.map((land) => (
                              <tr
                                key={land.id}
                                className={selectedId === land.id ? "selected" : ""}
                              >
                                <td>{land.id}</td>
                                <td className="mono">{land.surveyNumber}</td>
                                <td>{land.location}</td>
                                <td>{land.area.toString()}</td>
                                <td className="mono" title={land.owner}>
                                  {shortAddress(land.owner)}
                                  {land.owner.toLowerCase() === account.toLowerCase() && (
                                    <span className="you">you</span>
                                  )}
                                </td>
                                <td>
                                  <span className={STATUS_CLASS[land.status]}>
                                    {LAND_STATUS[land.status]}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    className="btn tiny"
                                    onClick={() =>
                                      setSelectedId(selectedId === land.id ? null : land.id)
                                    }
                                  >
                                    {selectedId === land.id ? "Close" : "Manage"}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {selectedLand && registry && (
                    <LandDetail
                      land={selectedLand}
                      registry={registry}
                      account={account}
                      isRegistrar={isRegistrar}
                      history={history}
                      run={run}
                      busy={busy}
                    />
                  )}
                </>
              )}

              {tab === "transfers" && (
                <section className="panel">
                  <h2>Transfer requests</h2>
                  {transfers.length === 0 ? (
                    <p className="muted">No transfer requests yet.</p>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Parcel</th>
                            <th>Seller</th>
                            <th>Buyer</th>
                            <th>Price</th>
                            <th>Buyer ✓</th>
                            <th>Registrar ✓</th>
                            <th>State</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {transfers.map((transfer) => {
                            const active = isActive(transfer);
                            const isBuyer =
                              transfer.buyer.toLowerCase() === account.toLowerCase();
                            const isSeller =
                              transfer.seller.toLowerCase() === account.toLowerCase();
                            const canBuyer = active && isBuyer && !transfer.buyerApproved;
                            const canRegistrar =
                              active &&
                              isRegistrar &&
                              transfer.buyerApproved &&
                              !transfer.registrarApproved;
                            const canCancel = active && (isSeller || isRegistrar);
                            return (
                              <tr key={transfer.id}>
                                <td>{transfer.id}</td>
                                <td>#{transfer.landId}</td>
                                <td className="mono" title={transfer.seller}>
                                  {shortAddress(transfer.seller)}
                                </td>
                                <td className="mono" title={transfer.buyer}>
                                  {shortAddress(transfer.buyer)}
                                </td>
                                <td>{formatEther(transfer.price)} ETH</td>
                                <td>{transfer.buyerApproved ? "✓" : "—"}</td>
                                <td>{transfer.registrarApproved ? "✓" : "—"}</td>
                                <td>
                                  <span
                                    className={`badge ${
                                      transfer.completed
                                        ? "ok"
                                        : transfer.cancelled
                                        ? "muted-badge"
                                        : "warn"
                                    }`}
                                  >
                                    {transferState(transfer)}
                                  </span>
                                </td>
                                <td className="actions">
                                  {canBuyer && (
                                    <button
                                      className="btn tiny primary"
                                      disabled={busy}
                                      onClick={() =>
                                        run("Approve as buyer", () =>
                                          registry!.approveTransferAsBuyer(transfer.id)
                                        )
                                      }
                                    >
                                      Approve (buyer)
                                    </button>
                                  )}
                                  {canRegistrar && (
                                    <button
                                      className="btn tiny primary"
                                      disabled={busy}
                                      onClick={() =>
                                        run("Approve as registrar", () =>
                                          registry!.approveTransferAsRegistrar(transfer.id)
                                        )
                                      }
                                    >
                                      Approve (registrar)
                                    </button>
                                  )}
                                  {canCancel && (
                                    <button
                                      className="btn tiny danger"
                                      disabled={busy}
                                      onClick={() =>
                                        run("Cancel transfer", () =>
                                          registry!.cancelTransfer(transfer.id)
                                        )
                                      }
                                    >
                                      Cancel
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {tab === "register" && registry && (
                <RegisterPanel
                  registry={registry}
                  account={account}
                  isRegistrar={isRegistrar}
                  run={run}
                  busy={busy}
                />
              )}

              {tab === "verify" && registry && (
                <VerifyPanel registry={registry} account={account} />
              )}

              {tab === "admin" && registry && (
                <section className="panel">
                  <h2>Registrar controls</h2>
                  <p className="muted">
                    Admin: <span className="mono">{admin || "—"}</span>
                    {admin.toLowerCase() === account.toLowerCase() && (
                      <span className="you">you</span>
                    )}
                  </p>
                  {admin.toLowerCase() === account.toLowerCase() ? (
                    <RegistrarForm registry={registry} run={run} busy={busy} />
                  ) : (
                    <p className="muted">
                      Only the contract admin can add or remove registrars.
                    </p>
                  )}
                </section>
              )}
            </main>
          )}
        </div>
      </section>

      <ReadmeOverviewSections />

      <footer className="footer">
        <div className="container footer-inner">
          <span>TerraLedger · LandRegistry.sol · Solidity 0.8.24</span>
          <span className="mono">
            {isConfigured() ? shortAddress(DEPLOYMENT.address) : "contract not deployed"}
          </span>
        </div>
      </footer>
    </div>
  );
}

function LandDetail({
  land,
  registry,
  account,
  isRegistrar,
  history,
  run,
  busy,
}: {
  land: Land;
  registry: Contract;
  account: string;
  isRegistrar: boolean;
  history: string[];
  run: RunFn;
  busy: boolean;
}) {
  const isOwner = land.owner.toLowerCase() === account.toLowerCase();
  const [buyer, setBuyer] = useState("");
  const [price, setPrice] = useState("");
  const [docHash, setDocHash] = useState(land.documentHash);
  const [reason, setReason] = useState("");

  const canTransfer = isOwner && land.status === 0;
  const canEditDoc = isOwner || isRegistrar;

  return (
    <section className="panel detail">
      <div className="detail-head">
        <h2>
          Parcel #{land.id} · <span className="mono">{land.surveyNumber}</span>
        </h2>
        <span className={STATUS_CLASS[land.status]}>{LAND_STATUS[land.status]}</span>
      </div>

      <div className="detail-grid">
        <div>
          <label>Location</label>
          <p>{land.location}</p>
        </div>
        <div>
          <label>Area</label>
          <p>{land.area.toString()} sq. units</p>
        </div>
        <div>
          <label>Owner</label>
          <p className="mono">{land.owner}</p>
        </div>
        <div>
          <label>Deed reference</label>
          <p className="mono break">{land.documentHash || "—"}</p>
        </div>
        <div>
          <label>Registered</label>
          <p>{formatTimestamp(land.registeredAt)}</p>
        </div>
        <div>
          <label>Last updated</label>
          <p>{formatTimestamp(land.updatedAt)}</p>
        </div>
      </div>

      <div className="history">
        <label>Chain of title</label>
        <ol>
          {history.map((owner, index) => (
            <li key={index} className="mono">
              {owner}
              {index === history.length - 1 && <span className="you">current</span>}
            </li>
          ))}
          {history.length === 0 && <li className="muted">No history recorded.</li>}
        </ol>
      </div>

      <div className="action-grid">
        {canTransfer && (
          <div className="action-card">
            <h3>Initiate transfer</h3>
            <p className="muted small">
              The buyer must accept, then a registrar seals the new title.
            </p>
            <input
              placeholder="Buyer address (0x…)"
              value={buyer}
              onChange={(event) => setBuyer(event.target.value)}
            />
            <input
              placeholder="Price in ETH (optional)"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              inputMode="decimal"
            />
            <button
              className="btn primary"
              disabled={busy || !buyer}
              onClick={async () => {
                let wei = 0n;
                try {
                  wei = price ? parseEther(price) : 0n;
                } catch {
                  return;
                }
                const ok = await run("Initiate transfer", () =>
                  registry.initiateTransfer(land.id, buyer.trim(), wei)
                );
                if (ok) {
                  setBuyer("");
                  setPrice("");
                }
              }}
            >
              Start transfer
            </button>
          </div>
        )}

        {canEditDoc && (
          <div className="action-card">
            <h3>Update deed reference</h3>
            <p className="muted small">Point to an updated IPFS CID or document hash.</p>
            <input
              placeholder="ipfs://…"
              value={docHash}
              onChange={(event) => setDocHash(event.target.value)}
            />
            <button
              className="btn"
              disabled={busy || !docHash}
              onClick={() => run("Update deed", () => registry.updateDocument(land.id, docHash))}
            >
              Save reference
            </button>
          </div>
        )}

        {isRegistrar && land.status !== 2 && (
          <div className="action-card">
            <h3>Flag dispute</h3>
            <p className="muted small">Freezes the parcel until the dispute is resolved.</p>
            <input
              placeholder="Reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <button
              className="btn danger"
              disabled={busy || !reason}
              onClick={() => run("Flag dispute", () => registry.flagDispute(land.id, reason))}
            >
              Flag dispute
            </button>
          </div>
        )}

        {isRegistrar && land.status === 2 && (
          <div className="action-card">
            <h3>Resolve dispute</h3>
            <p className="muted small">Returns the parcel to a transferable state.</p>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => run("Resolve dispute", () => registry.resolveDispute(land.id))}
            >
              Resolve dispute
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function RegisterPanel({
  registry,
  account,
  isRegistrar,
  run,
  busy,
}: {
  registry: Contract;
  account: string;
  isRegistrar: boolean;
  run: RunFn;
  busy: boolean;
}) {
  const [survey, setSurvey] = useState("");
  const [location, setLocation] = useState("");
  const [area, setArea] = useState("");
  const [owner, setOwner] = useState(account);
  const [docHash, setDocHash] = useState("");

  useEffect(() => {
    setOwner((current) => current || account);
  }, [account]);

  if (!isRegistrar) {
    return (
      <section className="panel">
        <h2>Register a parcel</h2>
        <p className="muted">
          Only a registrar can register parcels. Ask the admin to add your
          account as a registrar.
        </p>
      </section>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!survey || !location || !area || !owner) return;
    const ok = await run(`Register ${survey}`, () =>
      registry.registerLand(survey.trim(), location.trim(), BigInt(area), owner.trim(), docHash.trim())
    );
    if (ok) {
      setSurvey("");
      setLocation("");
      setArea("");
      setDocHash("");
    }
  }

  return (
    <section className="panel">
      <h2>Register a parcel</h2>
      <p className="muted">Issue a new title on-chain.</p>
      <form className="form-grid" onSubmit={submit}>
        <label>
          Survey number
          <input value={survey} onChange={(event) => setSurvey(event.target.value)} placeholder="SN-2001" />
        </label>
        <label>
          Location
          <input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Plot 9, Hill Road" />
        </label>
        <label>
          Area (sq. units)
          <input
            value={area}
            onChange={(event) => setArea(event.target.value.replace(/[^0-9]/g, ""))}
            placeholder="1200"
            inputMode="numeric"
          />
        </label>
        <label>
          Owner address
          <input value={owner} onChange={(event) => setOwner(event.target.value)} placeholder="0x…" />
        </label>
        <label className="span-2">
          Deed reference (IPFS CID / hash)
          <input value={docHash} onChange={(event) => setDocHash(event.target.value)} placeholder="ipfs://…" />
        </label>
        <div className="span-2">
          <button className="btn primary" disabled={busy || !survey || !location || !area || !owner}>
            Register parcel
          </button>
        </div>
      </form>
    </section>
  );
}

function VerifyPanel({ registry, account }: { registry: Contract; account: string }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Land | null>(null);
  const [owners, setOwners] = useState<string[]>([]);
  const [owned, setOwned] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  async function lookup(event: FormEvent) {
    event.preventDefault();
    setError("");
    setResult(null);
    setOwners([]);
    setOwned(null);
    try {
      let id: number;
      if (/^\d+$/.test(query.trim())) {
        id = Number(query.trim());
      } else {
        id = Number(await registry.landIdBySurveyNumber(query.trim()));
        if (!id) throw new Error("No parcel found for that survey number.");
      }
      const land = parseLand(await registry.getLand(id));
      const history = await registry.getOwnershipHistory(id);
      setResult(land);
      setOwners(history.map(String));
      if (account) setOwned(await registry.verifyOwnership(id, account));
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <section className="panel">
      <h2>Verify a title</h2>
      <p className="muted">Look up a parcel by id or survey number.</p>
      <form className="verify-form" onSubmit={lookup}>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Parcel id or survey number (SN-1001)"
        />
        <button className="btn primary" disabled={!query}>
          Verify
        </button>
      </form>

      {error && <p className="badge bad">{error}</p>}

      {result && (
        <div className="verify-result">
          <div className="detail-grid">
            <div>
              <label>Parcel</label>
              <p>
                #{result.id} · <span className="mono">{result.surveyNumber}</span>
              </p>
            </div>
            <div>
              <label>Location</label>
              <p>{result.location}</p>
            </div>
            <div>
              <label>Owner</label>
              <p className="mono">{result.owner}</p>
            </div>
            <div>
              <label>Status</label>
              <p>
                <span className={STATUS_CLASS[result.status]}>{LAND_STATUS[result.status]}</span>
              </p>
            </div>
            {owned !== null && (
              <div>
                <label>Your ownership</label>
                <p>
                  <span className={owned ? "badge ok" : "badge muted-badge"}>
                    {owned ? "You own this parcel" : "Not owned by you"}
                  </span>
                </p>
              </div>
            )}
          </div>
          <div className="history">
            <label>Chain of title</label>
            <ol>
              {owners.map((owner, index) => (
                <li key={index} className="mono">
                  {owner}
                  {index === owners.length - 1 && <span className="you">current</span>}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}

function RegistrarForm({
  registry,
  run,
  busy,
}: {
  registry: Contract;
  run: RunFn;
  busy: boolean;
}) {
  const [address, setAddress] = useState("");
  return (
    <div className="action-grid">
      <div className="action-card">
        <h3>Add registrar</h3>
        <input
          placeholder="0x…"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
        <button
          className="btn primary"
          disabled={busy || !address}
          onClick={async () => {
            const ok = await run("Add registrar", () => registry.addRegistrar(address.trim()));
            if (ok) setAddress("");
          }}
        >
          Add
        </button>
      </div>
      <div className="action-card">
        <h3>Remove registrar</h3>
        <p className="muted small">The admin account cannot be removed.</p>
        <button
          className="btn danger"
          disabled={busy || !address}
          onClick={async () => {
            const ok = await run("Remove registrar", () => registry.removeRegistrar(address.trim()));
            if (ok) setAddress("");
          }}
        >
          Remove
        </button>
      </div>
    </div>
  );
}
