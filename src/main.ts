import { CML, Lucid, Koios, type WalletApi } from "@lucid-evolution/lucid";
import { APP_CONFIG, type SupportedNetwork } from "./config";
import "./style.css";

type WalletInfo = {
  key: string;
  name: string;
  icon?: string;
};

type StatusKind = "idle" | "working" | "success" | "error";

interface CardanoWallet {
  enable: () => Promise<WalletApi>;
  icon?: string;
  name?: string;
  apiVersion?: string;
}

type KoiosTotalsResponse = Array<{
  treasury: string;
  epoch_no: number;
}>;

const ADA_IN_LOVELACE = 1_000_000n;

const state = {
  wallets: [] as WalletInfo[],
  selectedWalletKey: "",
  selectedNetwork: APP_CONFIG.defaultNetwork as SupportedNetwork,
  walletApi: null as WalletApi | null,
  walletName: "",
  walletAddress: "",
};

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("App root not found.");
}

app.innerHTML = `
  <main class="shell">
    <header class="masthead">
      <div class="brand">
        <span class="brand-badge"></span>
        ${APP_CONFIG.projectName} flow
      </div>
      <div class="network-pill">Static GitHub Pages build</div>
    </header>

    <section class="grid">
      <article class="hero">
        <p class="eyebrow">Conway treasury donation</p>
        <h1 class="title">Connect. Donate. Sign.</h1>
        <p class="lede">
          This page builds a real treasury donation transaction, not a normal payment to a recipient address. The wallet signs and submits it as usual.
        </p>

        <div class="facts">
          <div class="fact">
            <span class="fact-label">Donation type</span>
            <span class="fact-value">Conway treasury field</span>
          </div>
          <div class="fact">
            <span class="fact-label">Networks</span>
            <span class="fact-value">Mainnet or Preprod</span>
          </div>
          <div class="fact">
            <span class="fact-label">Hosting</span>
            <span class="fact-value">Static GitHub Pages</span>
          </div>
        </div>

        <div class="address-card">
          <span>How it works</span>
          <code>No treasury recipient address is entered. The tx body carries donation and currentTreasuryValue.</code>
        </div>
      </article>

      <aside class="panel">
        <h2>Donate ADA</h2>
        <p class="panel-copy">
          The page connects a CIP-30 wallet, queries the selected network, builds a treasury donation tx, then hands signing and submission to the wallet.
        </p>

        <div class="form-block">
          <div class="label-row">
            <label for="network-select">Network</label>
            <span class="hint">Select before connecting</span>
          </div>
          <select id="network-select" class="select"></select>
        </div>

        <div class="form-block">
          <div class="label-row">
            <label for="wallet-select">Wallet</label>
            <span class="hint" id="wallet-count"></span>
          </div>
          <select id="wallet-select" class="select"></select>
        </div>

        <div class="form-block">
          <button id="connect-button" class="secondary-button">Connect wallet</button>
        </div>

        <div class="wallet-line" id="wallet-line" hidden>
          <span>Connected wallet</span>
          <code id="wallet-summary"></code>
        </div>

        <div class="form-block">
          <div class="label-row">
            <label for="amount-input">Donation amount</label>
            <span class="hint">ADA only</span>
          </div>
          <input
            id="amount-input"
            class="field"
            type="number"
            min="1"
            step="0.1"
            value="${APP_CONFIG.donationAmountAda}"
          />
        </div>

        <div class="actions">
          <button id="donate-button" class="button" disabled>Donate to treasury</button>
        </div>

        <div id="status" class="status">
          <strong>Ready</strong>
          <div>Select a network, choose a wallet, and connect it.</div>
        </div>

        <p class="footnote">
          Treasury donation transactions must be submitted in the same epoch they are built.
        </p>
      </aside>
    </section>
  </main>
`;

const networkSelect = must<HTMLSelectElement>("#network-select");
const walletSelect = must<HTMLSelectElement>("#wallet-select");
const walletCount = must<HTMLElement>("#wallet-count");
const connectButton = must<HTMLButtonElement>("#connect-button");
const donateButton = must<HTMLButtonElement>("#donate-button");
const amountInput = must<HTMLInputElement>("#amount-input");
const statusBox = must<HTMLDivElement>("#status");
const walletLine = must<HTMLDivElement>("#wallet-line");
const walletSummary = must<HTMLElement>("#wallet-summary");

boot().catch((error) => {
  setStatus("error", "Initialization failed", getErrorMessage(error));
});

async function boot() {
  loadNetworks();
  loadWallets();
  bindEvents();
}

function bindEvents() {
  networkSelect.addEventListener("change", () => {
    state.selectedNetwork = networkSelect.value as SupportedNetwork;
    disconnectWalletState();
    setStatus("idle", "Network updated", `Selected ${state.selectedNetwork}. Connect the wallet again if needed.`);
  });

  walletSelect.addEventListener("change", () => {
    state.selectedWalletKey = walletSelect.value;
  });

  connectButton.addEventListener("click", async () => {
    await connectWallet();
  });

  donateButton.addEventListener("click", async () => {
    await donateToTreasury();
  });
}

function loadNetworks() {
  networkSelect.innerHTML = APP_CONFIG.supportedNetworks
    .map((network) => `<option value="${network}">${network}</option>`)
    .join("");
  networkSelect.value = state.selectedNetwork;
}

function loadWallets() {
  const walletEntries = Object.entries(window.cardano ?? {}).filter(([, wallet]) => {
    return typeof wallet?.enable === "function";
  });

  state.wallets = walletEntries.map(([key, wallet]) => ({
    key,
    name: wallet.name ?? prettifyWalletName(key),
    icon: wallet.icon,
  }));

  walletSelect.innerHTML = "";

  if (state.wallets.length === 0) {
    walletSelect.innerHTML = `<option value="">No Cardano wallet found</option>`;
    walletSelect.disabled = true;
    connectButton.disabled = true;
    walletCount.textContent = "Install Lace, Eternl, Nami, Typhon, Flint, NuFi, Vespr or similar";
    setStatus("error", "No wallet detected", "This page needs a browser wallet that exposes the CIP-30 API on window.cardano.");
    return;
  }

  walletSelect.innerHTML = state.wallets
    .map((wallet) => `<option value="${wallet.key}">${wallet.name}</option>`)
    .join("");

  state.selectedWalletKey = state.wallets[0]?.key ?? "";
  walletSelect.value = state.selectedWalletKey;
  walletCount.textContent = `${state.wallets.length} wallet${state.wallets.length === 1 ? "" : "s"} detected`;
}

async function connectWallet() {
  if (!state.selectedWalletKey) {
    setStatus("error", "Wallet not selected", "Choose a wallet first.");
    return;
  }

  const wallet = window.cardano?.[state.selectedWalletKey];

  if (!wallet) {
    setStatus("error", "Wallet unavailable", "The selected wallet could not be found in the browser anymore.");
    return;
  }

  setStatus("working", "Connecting wallet", "Waiting for the wallet extension to approve the connection.");
  connectButton.disabled = true;

  try {
    const walletApi = await wallet.enable();
    const networkId = await walletApi.getNetworkId();
    const expectedNetworkId = state.selectedNetwork === "Mainnet" ? 1 : 0;

    if (networkId !== expectedNetworkId) {
      throw new Error(
        `Wallet is on network id ${networkId}, but ${state.selectedNetwork} expects ${expectedNetworkId}. Switch the wallet network and try again.`,
      );
    }

    const lucid = await createLucid(state.selectedNetwork);
    lucid.selectWallet.fromAPI(walletApi);

    const address = await lucid.wallet().address();

    state.walletApi = walletApi;
    state.walletName = wallet.name ?? prettifyWalletName(state.selectedWalletKey);
    state.walletAddress = address;

    walletSummary.textContent = `${state.walletName} • ${shortenAddress(address)} • ${state.selectedNetwork}`;
    walletLine.hidden = false;
    donateButton.disabled = false;
    setStatus("success", "Wallet connected", `Using ${state.walletName} on ${state.selectedNetwork}.`);
  } catch (error) {
    disconnectWalletState();
    setStatus("error", "Connection failed", getErrorMessage(error));
  } finally {
    connectButton.disabled = false;
  }
}

async function donateToTreasury() {
  if (!state.walletApi) {
    setStatus("error", "Wallet not connected", "Connect a wallet before building the donation transaction.");
    return;
  }

  const amountAda = amountInput.value.trim();
  const donation = parseAdaToLovelace(amountAda);

  if (!donation || donation <= 0n) {
    setStatus("error", "Invalid amount", "Enter a positive ADA amount.");
    return;
  }

  setStatus("working", "Building donation", "Fetching the current treasury value, assembling the Conway donation tx, and waiting for the wallet signature.");
  donateButton.disabled = true;

  try {
    const lucid = await createLucid(state.selectedNetwork);
    lucid.selectWallet.fromAPI(state.walletApi);

    const currentTreasuryValue = await fetchCurrentTreasuryValue(state.selectedNetwork);
    const unsigned = await buildTreasuryDonationTx(lucid, donation, currentTreasuryValue);
    const signedTx = await unsigned.sign.withWallet().complete();
    const txHash = await signedTx.submit();

    setStatus(
      "success",
      "Donation submitted",
      `Transaction hash: ${txHash}`,
    );
  } catch (error) {
    setStatus("error", "Donation failed", getErrorMessage(error));
  } finally {
    donateButton.disabled = false;
  }
}

async function createLucid(network: SupportedNetwork) {
  const provider = getKoiosProvider(network);
  return await Lucid(new Koios(provider.url, provider.bearerToken || undefined), network);
}

async function buildTreasuryDonationTx(
  lucid: Awaited<ReturnType<typeof Lucid>>,
  donation: bigint,
  currentTreasuryValue: bigint,
) {
  const changeAddress = await lucid.wallet().address();
  const initialTx = await lucid
    .newTx()
    .pay.ToAddress(changeAddress, { lovelace: donation })
    .complete({ changeAddress });

  const transformedTx = convertSelfPaymentToTreasuryDonation(
    initialTx.toTransaction(),
    changeAddress,
    donation,
    currentTreasuryValue,
  );

  return lucid.fromTx(transformedTx.to_cbor_hex());
}

function convertSelfPaymentToTreasuryDonation(
  transaction: CML.Transaction,
  ownAddress: string,
  donation: bigint,
  currentTreasuryValue: bigint,
) {
  const originalBody = transaction.body();
  const newOutputs = CML.TransactionOutputList.new();
  let removedDummyOutput = false;

  for (let index = 0; index < originalBody.outputs().len(); index += 1) {
    const output = originalBody.outputs().get(index);
    const isDummyDonationOutput =
      output.address().to_bech32() === ownAddress &&
      output.amount().coin() === donation &&
      !output.amount().has_multiassets() &&
      !removedDummyOutput;

    if (isDummyDonationOutput) {
      removedDummyOutput = true;
      continue;
    }

    newOutputs.add(output);
  }

  if (!removedDummyOutput) {
    throw new Error("Could not locate the temporary self-payment output used to construct the treasury donation.");
  }

  const newBody = CML.TransactionBody.new(
    originalBody.inputs(),
    newOutputs,
    originalBody.fee(),
  );

  copyOptionalBodyFields(originalBody, newBody);
  newBody.set_current_treasury_value(currentTreasuryValue);
  newBody.set_donation(donation);

  return CML.Transaction.new(
    newBody,
    transaction.witness_set(),
    transaction.is_valid(),
    transaction.auxiliary_data(),
  );
}

function copyOptionalBodyFields(source: CML.TransactionBody, target: CML.TransactionBody) {
  const ttl = source.ttl();
  const certificates = source.certs();
  const withdrawals = source.withdrawals();
  const auxiliaryDataHash = source.auxiliary_data_hash();
  const validityStart = source.validity_interval_start();
  const mint = source.mint();
  const scriptDataHash = source.script_data_hash();
  const collateralInputs = source.collateral_inputs();
  const requiredSigners = source.required_signers();
  const networkId = source.network_id();
  const collateralReturn = source.collateral_return();
  const totalCollateral = source.total_collateral();
  const referenceInputs = source.reference_inputs();
  const votingProcedures = source.voting_procedures();
  const proposalProcedures = source.proposal_procedures();

  if (ttl !== undefined) {
    target.set_ttl(ttl);
  }

  if (certificates) {
    target.set_certs(certificates);
  }

  if (withdrawals) {
    target.set_withdrawals(withdrawals);
  }

  if (auxiliaryDataHash) {
    target.set_auxiliary_data_hash(auxiliaryDataHash);
  }

  if (validityStart !== undefined) {
    target.set_validity_interval_start(validityStart);
  }

  if (mint) {
    target.set_mint(mint);
  }

  if (scriptDataHash) {
    target.set_script_data_hash(scriptDataHash);
  }

  if (collateralInputs) {
    target.set_collateral_inputs(collateralInputs);
  }

  if (requiredSigners) {
    target.set_required_signers(requiredSigners);
  }

  if (networkId !== undefined) {
    target.set_network_id(networkId);
  }

  if (collateralReturn) {
    target.set_collateral_return(collateralReturn);
  }

  if (totalCollateral !== undefined) {
    target.set_total_collateral(totalCollateral);
  }

  if (referenceInputs) {
    target.set_reference_inputs(referenceInputs);
  }

  if (votingProcedures) {
    target.set_voting_procedures(votingProcedures);
  }

  if (proposalProcedures) {
    target.set_proposal_procedures(proposalProcedures);
  }
}

async function fetchCurrentTreasuryValue(network: SupportedNetwork) {
  const provider = getKoiosProvider(network);
  const response = await fetch(`${provider.url}/totals`, {
    headers: provider.bearerToken
      ? {
          Authorization: `Bearer ${provider.bearerToken}`,
        }
      : undefined,
  });

  if (!response.ok) {
    throw new Error(`Failed to query treasury totals from Koios: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as KoiosTotalsResponse;
  const latest = data[0];

  if (!latest?.treasury) {
    throw new Error("Koios totals response did not include the treasury value.");
  }

  return BigInt(latest.treasury);
}

function getKoiosProvider(network: SupportedNetwork) {
  return APP_CONFIG.koios[network];
}

function disconnectWalletState() {
  state.walletApi = null;
  state.walletName = "";
  state.walletAddress = "";
  walletLine.hidden = true;
  donateButton.disabled = true;
}

function parseAdaToLovelace(value: string): bigint | null {
  if (!/^\d+(\.\d+)?$/.test(value)) {
    return null;
  }

  const [whole, fractional = ""] = value.split(".");
  const paddedFraction = `${fractional}000000`.slice(0, 6);
  return BigInt(whole) * ADA_IN_LOVELACE + BigInt(paddedFraction);
}

function setStatus(kind: StatusKind, title: string, message: string) {
  statusBox.className = `status${kind === "idle" ? "" : ` ${kind === "working" ? "" : kind}`}`;
  statusBox.innerHTML = `
    <strong>${title}</strong>
    <div>${message}</div>
  `;
}

function shortenAddress(address: string) {
  if (address.length <= 20) {
    return address;
  }

  return `${address.slice(0, 12)}...${address.slice(-10)}`;
}

function prettifyWalletName(name: string) {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function must<T extends Element>(selector: string) {
  const element = document.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing element: ${selector}`);
  }

  return element;
}
