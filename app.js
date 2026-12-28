const STORAGE_KEY = "portfolio-manager:list";
const QUOTES_KEY = "portfolio-manager:quotes";
const VALUES_KEY = "portfolio-manager:values-hidden";
const CURRENCIES = ["BRL", "USD", "BTC"];
const FX_CODES = ["BRL", "BTC"];
const TYPE_LABEL = {
  "us-stock": "US stock",
  "us-reit": "REIT",
  "us-etf": "US ETF",
  "br-stock": "BR stock",
  "br-fii": "FII",
  "br-etf": "BR ETF",
  crypto: "Crypto",
};
const US_EXCHANGES = ["NASDAQ", "NYSE", "AMEX", "CBOE"];
const COLUMNS = ["name", "description", "close", "currency", "type", "exchange", "industry"];
const KNOWN_COINS = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  ADA: "cardano",
  XRP: "ripple",
  DOGE: "dogecoin",
};
const POLL_MS = 15000;
const ALLOCATION_IDS = ["us-stock", "us-etf", "us-reit", "br-stock", "br-etf", "br-fii", "crypto"];
const CLASS_BY_TYPE = {
  "us-stock": "us-stock",
  "us-etf": "us-etf",
  "us-reit": "us-reit",
  "br-stock": "br-stock",
  "br-etf": "br-etf",
  "br-fii": "br-fii",
  crypto: "crypto",
};
const CLASS_I18N = {
  "us-stock": "classUsStock",
  "us-etf": "classUsEtf",
  "us-reit": "classUsReit",
  "br-stock": "classBrStock",
  "br-etf": "classBrEtf",
  "br-fii": "classBrFii",
  crypto: "classCrypto",
};
const TYPE_I18N = {
  "us-stock": "typeUsStock",
  "us-reit": "typeUsReit",
  "us-etf": "typeUsEtf",
  "br-stock": "typeBrStock",
  "br-fii": "typeBrFii",
  "br-etf": "typeBrEtf",
  crypto: "typeCrypto",
};
const CLASS_COLOR = {
  "us-stock": "#0d4eb8",
  "us-etf": "#3d7ad6",
  "us-reit": "#1f7a4d",
  "br-stock": "#5b4d8a",
  "br-etf": "#8f7cc4",
  "br-fii": "#1f6f8a",
  crypto: "#c4b6e0",
};
const ASSET_COLORS = ["#0d4eb8", "#1f7a4d", "#5b4d8a", "#3d7ad6", "#2a9a8a", "#9ec0f0", "#8fbfa3", "#c4b6e0", "#1f6f8a", "#7a6bb5", "#4d8fbf", "#3d6b4f"];
const SETTINGS_PANELS = {
  language: "settingsPanelLanguage",
  currency: "settingsPanelCurrency",
  allocation: "settingsPanelAllocation",
  backup: "settingsPanelBackup",
};

const state = {
  list: null,
  draftCurrency: "BRL",
  quotes: new Map(),
  fx: { USD: 1 },
  updatedAt: null,
  brokenCache: false,
  storageError: false,
  searchAbort: null,
  valuesHidden: false,
  draftAllocation: defaultAllocation(),
  settingsPanel: "language",
  view: "list",
};

const dialog = document.querySelector("#search-dialog");
const searchInput = document.querySelector("#search-input");
const searchStatus = document.querySelector("#search-status");
const searchResults = document.querySelector("#search-results");
let pollTimer = 0;
let searchTimer = 0;
let searchMode = "hint";
let latestSearch = null;
let refreshSeq = 0;
let refreshController = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function typeLabel(type) {
  return t(TYPE_I18N[type] || "typeCrypto");
}

function classLabel(id) {
  return t(CLASS_I18N[id] || "classCrypto");
}

function widestTypeLabel() {
  return Object.keys(TYPE_LABEL).reduce((widest, type) => {
    const label = typeLabel(type);
    return label.length > widest.length ? label : widest;
  }, "");
}

function typeBadge(type) {
  const badge = el("span", `badge badge-${type}`);
  const sizer = el("span", "badge-sizer", widestTypeLabel());
  sizer.setAttribute("aria-hidden", "true");
  badge.append(el("span", "badge-label", typeLabel(type)), sizer);
  return badge;
}

function fold(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function currentCurrency() {
  return state.list ? state.list.currency : state.draftCurrency;
}

function defaultAllocation() {
  const next = {};
  ALLOCATION_IDS.forEach((id) => {
    next[id] = 0;
  });
  return next;
}

function allocationCents(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round(Math.min(100, Math.max(0, number)) * 100);
}

function canonicalAllocation(raw) {
  const next = defaultAllocation();
  if (!raw || typeof raw !== "object") return next;
  const source = { ...raw };
  if (source["us-reit"] == null && source.reit != null) source["us-reit"] = source.reit;
  const cents = ALLOCATION_IDS.map((id) => allocationCents(source[id]));
  let sum = cents.reduce((total, value) => total + value, 0);
  if (sum > 10000) {
    const scaled = cents.map((value) => Math.floor((value * 10000) / sum));
    let leftover = 10000 - scaled.reduce((total, value) => total + value, 0);
    const order = scaled.map((value, index) => index).sort((a, b) => scaled[b] - scaled[a]);
    let cursor = 0;
    while (leftover > 0) {
      scaled[order[cursor % order.length]] += 1;
      leftover -= 1;
      cursor += 1;
    }
    scaled.forEach((value, index) => {
      cents[index] = value;
    });
  }
  ALLOCATION_IDS.forEach((id, index) => {
    next[id] = cents[index] / 100;
  });
  return next;
}

function formatAllocation(value) {
  return `${value.toFixed(2)}%`;
}

function clampAllocationText(raw) {
  let text = String(raw).replace(/%/g, "").replace(/[^\d.,]/g, "");
  const sepIndex = text.search(/[.,]/);
  let intRaw = sepIndex === -1 ? text : text.slice(0, sepIndex);
  const sep = sepIndex === -1 ? "" : text[sepIndex];
  const decRaw = sepIndex === -1 ? "" : text.slice(sepIndex + 1).replace(/[.,]/g, "");
  intRaw = intRaw.replace(/^0+(?=\d)/, "");
  if (intRaw.length > 3) intRaw = intRaw.slice(0, 3);
  if (Number(intRaw) > 100) intRaw = "100";
  if (intRaw === "100") return "100";
  if (!sep) return intRaw;
  return `${intRaw || "0"}${sep}${decRaw.slice(0, 2)}`;
}

function readAllocationInput(raw) {
  const text = clampAllocationText(raw).replace(",", ".");
  if (!text || text === ".") return 0;
  const number = Number(text);
  return Number.isFinite(number) ? number : 0;
}

function currentAllocation() {
  return state.list ? state.list.allocation : state.draftAllocation;
}

function formatAmount(value) {
  if (!Number.isFinite(value) || value < 0) return "";
  return value.toFixed(8).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

function clampAmountText(raw) {
  const text = String(raw).replace(/[^\d.,]/g, "");
  const sep = text.search(/[.,]/);
  if (sep === -1) return text;
  const decimals = text.slice(sep + 1).replace(/[.,]/g, "").slice(0, 8);
  return `${text.slice(0, sep)}${text[sep]}${decimals}`;
}

function clampGradeText(raw) {
  let text = String(raw).replace(/[^\d.,]/g, "");
  const sepIndex = text.search(/[.,]/);
  let intRaw = sepIndex === -1 ? text : text.slice(0, sepIndex);
  const sep = sepIndex === -1 ? "" : text[sepIndex];
  const decRaw = sepIndex === -1 ? "" : text.slice(sepIndex + 1).replace(/[.,]/g, "");
  intRaw = intRaw.replace(/^0+(?=\d)/, "");
  if (intRaw.length > 2) intRaw = intRaw.slice(0, 2);
  if (intRaw.length === 2 && intRaw !== "10") intRaw = intRaw.slice(0, 1);
  if (intRaw === "10") return "10";
  if (!sep) return intRaw;
  return `${intRaw || "0"}${sep}${decRaw.slice(0, 2)}`;
}

function canonicalGrade(value) {
  if (value == null || value === "") return null;
  const source = typeof value === "number" ? String(value) : String(value);
  const text = clampGradeText(source);
  if (!text || text === "." || text === ",") return null;
  const normalized = text.replace(",", ".").replace(/\.$/, "");
  if (!normalized) return null;
  const number = Number(normalized);
  if (!Number.isFinite(number) || number < 0 || number > 10) return null;
  const [intRaw, decRaw = ""] = normalized.split(".");
  const intPart = intRaw.replace(/^0+(?=\d)/, "") || "0";
  if (intPart === "10") return "10";
  const decPart = decRaw.slice(0, 2).replace(/0+$/, "");
  return decPart ? `${intPart}.${decPart}` : intPart;
}

function canonicalAmount(value) {
  if (value == null || value === "") return null;
  const source = typeof value === "number" ? formatAmount(value) : String(value);
  const text = clampAmountText(source);
  if (!text || text === "." || text === ",") return null;
  const normalized = text.replace(",", ".").replace(/\.$/, "");
  if (!normalized) return null;
  const [intRaw, decRaw = ""] = normalized.split(".");
  if (!/^\d*$/.test(intRaw) || !/^\d*$/.test(decRaw)) return null;
  let intPart = intRaw.replace(/^0+(?=\d)/, "");
  if (!intPart) intPart = "0";
  const decPart = decRaw.slice(0, 8).replace(/0+$/, "");
  return decPart ? `${intPart}.${decPart}` : intPart;
}

function resolveExchange(asset) {
  if (!asset) return null;
  if (asset.type === "crypto") return "crypto";
  if (asset.exchange) return String(asset.exchange).trim().toUpperCase() || null;
  if (typeof asset.tv === "string" && asset.tv.includes(":")) {
    const prefix = asset.tv.split(":")[0].toUpperCase();
    if (prefix) return prefix === "BMFBOVESPA" ? "B3" : prefix;
  }
  if (String(asset.type || "").startsWith("br-")) return "B3";
  return null;
}

function isTickerName(symbol, value) {
  return typeof value === "string" && value.trim().toUpperCase() === String(symbol || "").trim().toUpperCase();
}

function cryptoTv(asset) {
  const ticker = String((asset && asset.symbol) || "").trim().toUpperCase();
  return ticker ? `CRYPTO:${ticker}` : null;
}

function normalizeAsset(asset, preserveNormalizedName = false) {
  const raw = String(asset.symbol || "").toUpperCase();
  const symbol = raw.replace(/\.SA$/, "").split("-")[0];
  const savedNormalizedName = typeof asset.normalizedName === "string" && asset.normalizedName.trim()
    ? (preserveNormalizedName ? asset.normalizedName : cleanOfficialName(asset.normalizedName))
    : null;
  const isBr = String(asset.type || "").startsWith("br-");
  const normalizedName = preserveNormalizedName
    ? savedNormalizedName
    : (savedNormalizedName && typeof asset.name === "string"
      ? (isBr ? formatOfficialName(shortName(asset.name)) : shortName(asset.name))
    : (typeof asset.name === "string" && asset.name.includes("&")
      ? formatOfficialName(shortName(asset.name))
      : savedNormalizedName));
  const rawName = asset.name || normalizedName || symbol;
  const name = normalizedName ? rawName : (formatOfficialName(rawName) || rawName);
  const originalName = typeof asset.originalName === "string"
    ? asset.originalName
    : (typeof asset.name === "string" ? asset.name : null);
  const next = {
    symbol,
    name,
    originalName,
    type: asset.type,
    currency: asset.currency || null,
    tv: typeof asset.tv === "string" ? asset.tv.toUpperCase() : null,
    coinId: asset.coinId || null,
    amount: canonicalAmount(asset.amount),
    grade: canonicalGrade(asset.grade),
    exchange: resolveExchange(asset),
    normalizedName: normalizedName || (asset.type === "crypto" && !isTickerName(symbol, name)
      ? (formatOfficialName(shortName(name)) || name)
      : null),
  };
  if (next.type === "crypto") {
    next.coinId = next.coinId || KNOWN_COINS[raw] || KNOWN_COINS[symbol] || null;
    next.currency = "USD";
    next.tv = cryptoTv(next);
    return next;
  }
  if (String(next.type).startsWith("br-")) next.tv = next.tv || `BMFBOVESPA:${symbol}`;
  return next;
}

function loadList() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    state.storageError = true;
    return null;
  }
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.assets)) {
      state.brokenCache = true;
      return null;
    }
    const currencyOk = CURRENCIES.includes(data.currency);
    if (!currencyOk) data.currency = "BRL";
    const savedAllocation = data.allocation;
    const migratedReit = !!(savedAllocation && typeof savedAllocation === "object" && savedAllocation["us-reit"] == null && savedAllocation.reit != null);
    data.allocation = canonicalAllocation(savedAllocation);
    let namesMigrated = false;
    data.assets = data.assets
      .filter((asset) => asset && asset.symbol && TYPE_LABEL[asset.type])
      .map((asset) => {
        const next = normalizeAsset(asset);
        if (next.normalizedName !== (asset.normalizedName || null)) namesMigrated = true;
        return next;
      });
    if (!currencyOk || migratedReit || namesMigrated) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        state.storageError = true;
      }
    }
    return data;
  } catch {
    state.brokenCache = true;
    return null;
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.list));
    return true;
  } catch {
    state.storageError = true;
    return false;
  }
}

function loadQuotes() {
  let raw;
  try {
    raw = localStorage.getItem(QUOTES_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return;
  }
  if (!data || data.version !== 1 || !Array.isArray(data.quotes)) return;
  const quotes = new Map();
  for (const entry of data.quotes) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const [key, quote] = entry;
    if (typeof key !== "string" || !key.includes(":") || !quote || !Number.isFinite(quote.price)) continue;
    const currency = typeof quote.currency === "string" && quote.currency ? quote.currency : null;
    quotes.set(key, { price: quote.price, currency });
  }
  state.quotes = quotes;
  state.fx = readFx(data.fx);
  if (typeof data.updatedAt === "string") {
    const date = new Date(data.updatedAt);
    if (!Number.isNaN(date.getTime())) state.updatedAt = date;
  }
  if (!state.list) return;
  const keep = new Set(state.list.assets.map((asset) => assetKey(asset)));
  for (const key of [...state.quotes.keys()]) {
    if (!keep.has(key)) state.quotes.delete(key);
  }
}

function readFx(source) {
  const fx = { USD: 1 };
  if (!source || typeof source !== "object") return fx;
  for (const code of FX_CODES) {
    const rate = Number(source[code]);
    if (Number.isFinite(rate) && rate > 0) fx[code] = rate;
  }
  return fx;
}

function saveQuotes() {
  const fx = readFx(state.fx);
  const payload = {
    version: 1,
    updatedAt: state.updatedAt instanceof Date && !Number.isNaN(state.updatedAt.getTime()) ? state.updatedAt.toISOString() : null,
    fx,
    quotes: [...state.quotes.entries()].filter((entry) => entry[1] && Number.isFinite(entry[1].price)),
  };
  try {
    localStorage.setItem(QUOTES_KEY, JSON.stringify(payload));
  } catch {
    state.storageError = true;
  }
}

const CURRENCY_SYMBOL = { BRL: "R$", USD: "$", BTC: "₿" };

function syncCurrency() {
  const selected = currentCurrency();
  const value = document.querySelector("#settingsCurrencyValue");
  if (value) value.textContent = CURRENCY_SYMBOL[selected] || selected;
  document.querySelectorAll(".currency-menu__option").forEach((option) => {
    const isSelected = option.dataset.currency === selected;
    option.disabled = false;
    option.classList.toggle("is-selected", isSelected);
    option.setAttribute("aria-checked", String(isSelected));
  });
}

function setCurrency(code) {
  if (!CURRENCIES.includes(code) || code === currentCurrency()) return;
  if (state.list) {
    state.list.currency = code;
    save();
  } else {
    state.draftCurrency = code;
  }
  syncCurrency();
  applyQuotes();
}

function syncAllocation() {
  const current = currentAllocation();
  const totalCents = ALLOCATION_IDS.reduce((sum, id) => sum + allocationCents(current[id]), 0);
  document.querySelectorAll(".allocation-menu__slider").forEach((slider) => {
    const value = current[slider.dataset.allocation];
    slider.max = "100";
    slider.value = value.toFixed(2);
    slider.style.setProperty("--fill", `${value}%`);
    slider.setAttribute("aria-valuemax", "100");
    slider.setAttribute("aria-valuenow", value.toFixed(2));
    slider.setAttribute("aria-valuetext", formatAllocation(value));
    const readout = slider.closest(".allocation-menu__option")?.querySelector(".allocation-menu__value");
    if (readout && document.activeElement !== readout) readout.value = formatAllocation(value);
  });
  const total = totalCents / 100;
  const fill = document.querySelector("#allocationTotalFill");
  const readout = document.querySelector("#allocationTotalValue");
  const meter = document.querySelector("#allocationTotalMeter");
  if (fill) fill.style.width = `${total}%`;
  if (readout) readout.textContent = formatAllocation(total);
  if (meter) {
    meter.setAttribute("aria-valuenow", total.toFixed(2));
    meter.setAttribute("aria-valuetext", formatAllocation(total));
  }
}

function setAllocation(id, raw) {
  if (!ALLOCATION_IDS.includes(id)) return;
  const target = currentAllocation();
  const others = ALLOCATION_IDS.reduce((sum, key) => (key === id ? sum : sum + allocationCents(target[key])), 0);
  const value = Math.min(allocationCents(raw), Math.max(0, 10000 - others)) / 100;
  const changed = target[id] !== value;
  target[id] = value;
  if (changed && state.list) save();
  syncAllocation();
  syncPriority();
}

function formatBitcoin(value) {
  const negative = value < 0;
  const text = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  }).format(Math.abs(value));
  return `${negative ? "-" : ""}₿${text}`;
}

function formatMoney(value, currency) {
  if (!Number.isFinite(value)) return "—";
  if (currency === "BTC") return formatBitcoin(value);
  const digits = value >= 1 ? 2 : value >= 0.01 ? 4 : 6;
  const locale = currency === "BRL" ? "pt-BR" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: Math.min(2, digits),
    maximumFractionDigits: digits,
  }).format(value);
}

function convert(price, from, to) {
  if (!Number.isFinite(price) || !from || !to) return null;
  if (from === to) return price;
  const fromPerUsd = state.fx[from];
  const toPerUsd = state.fx[to];
  if (!fromPerUsd || !toPerUsd) return null;
  return (price / fromPerUsd) * toPerUsd;
}

function amountNumber(asset) {
  const value = Number(asset.amount);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function pricedPosition(asset) {
  const quote = state.quotes.get(assetKey(asset));
  const amount = amountNumber(asset);
  if (!quote) return { status: "pending" };
  if (quote.error || !Number.isFinite(quote.price)) return { status: "missing" };
  const native = quote.currency || asset.currency;
  const display = currentCurrency();
  const converted = convert(quote.price, native, display);
  if (converted == null) {
    return {
      status: "missing",
      position: "—",
      price: formatMoney(quote.price, native || "USD"),
      native: t("rateUnavailable"),
    };
  }
  const value = converted * amount;
  return {
    status: "ready",
    value,
    position: formatMoney(value, display),
    price: formatMoney(converted, display),
    native: native && native !== display ? formatMoney(quote.price, native) : "",
  };
}

function priceView(asset) {
  const priced = pricedPosition(asset);
  if (priced.status === "pending") return { position: "…", price: "…", native: t("fetchingPrice") };
  if (priced.status === "missing" && !priced.position) return { position: "—", price: "—", native: t("priceUnavailable") };
  return priced;
}

function assetScore(asset) {
  if (asset.grade == null || asset.grade === "") return null;
  const number = Number(asset.grade);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return number;
}

function marketValue(asset) {
  const priced = pricedPosition(asset);
  if (priced.status !== "ready" || !Number.isFinite(priced.value) || priced.value < 0) return null;
  return priced.value;
}

function priorityForHoldings(holdings, targets) {
  const rows = holdings.map((row) => {
    const hasPrice = row.value != null && Number.isFinite(Number(row.value)) && Number(row.value) >= 0;
    const value = hasPrice ? Number(row.value) : null;
    let score = null;
    if (row.score != null && row.score !== "") {
      const number = Number(row.score);
      score = Number.isFinite(number) && number > 0 ? number : 0;
    }
    return {
      id: row.id,
      classId: row.classId || null,
      score,
      value,
    };
  });
  const pricedRows = rows.filter((row) => row.value != null);
  const portfolioValue = pricedRows.reduce((sum, row) => sum + row.value, 0);
  const grouped = new Map();
  pricedRows.forEach((row) => {
    if (!row.classId) return;
    if (!grouped.has(row.classId)) grouped.set(row.classId, []);
    grouped.get(row.classId).push(row);
  });
  const byId = new Map();
  grouped.forEach((members, classId) => {
    const targetPercent = Number(targets && targets[classId]);
    const targetFraction = Number.isFinite(targetPercent) && targetPercent > 0 ? targetPercent / 100 : 0;
    const classValue = members.reduce((sum, row) => sum + row.value, 0);
    const currentClass = portfolioValue > 0 ? classValue / portfolioValue : 0;
    const classRatio = targetFraction > 0 ? currentClass / targetFraction : null;
    const eligible = members.filter((row) => row.score > 0);
    const gradeSum = eligible.reduce((sum, row) => sum + row.score, 0);
    members.forEach((row) => {
      if (classRatio == null || !(row.score > 0) || gradeSum <= 0) {
        byId.set(row.id, null);
        return;
      }
      const targetWithin = row.score / gradeSum;
      const currentWithin = classValue > 0 ? row.value / classValue : 0;
      const assetRatio = currentWithin / targetWithin;
      const priority = Math.max(0, classRatio ** 0.7 * assetRatio ** 0.3);
      byId.set(row.id, { priority, classRatio, assetRatio });
    });
  });
  return rows.map((row) => row.value == null ? null : (byId.get(row.id) || null));
}

function formatDeficit(priority) {
  const rounded = Math.max(-100, (priority - 1) * 100).toFixed(1);
  if (rounded === "0.0" || rounded === "-0.0") return "0.0%";
  return rounded.startsWith("-") ? `${rounded}%` : `+${rounded}%`;
}

function holdingInputs() {
  return state.list.assets.map((asset) => ({
    id: assetKey(asset),
    classId: CLASS_BY_TYPE[asset.type] || null,
    score: assetScore(asset),
    value: marketValue(asset),
  }));
}

function rankHoldings() {
  const results = priorityForHoldings(holdingInputs(), currentAllocation());
  const ranked = state.list.assets.map((asset, index) => ({ asset, entry: results[index], index }));
  ranked.sort((left, right) => {
    const a = left.entry && Number.isFinite(left.entry.priority) ? (left.entry.priority - 1) * 100 : null;
    const b = right.entry && Number.isFinite(right.entry.priority) ? (right.entry.priority - 1) * 100 : null;
    if (a == null && b == null) return left.index - right.index;
    if (a == null) return 1;
    if (b == null) return -1;
    if (a !== b) return a - b;
    return left.index - right.index;
  });
  state.list.assets = ranked.map((item) => item.asset);
  return ranked;
}

function paintDeficit(asset, entry, best) {
  const box = document.querySelector(`[data-priority-for="${CSS.escape(assetKey(asset))}"]`);
  if (!box) return;
  const indexEl = box.querySelector(".priority__index");
  box.classList.remove("is-top", "is-under", "is-over", "is-met", "is-empty");
  if (!entry || !Number.isFinite(entry.priority)) {
    box.classList.add("is-empty");
    indexEl.textContent = "---";
    box.title = t("deficitEmpty");
    box.setAttribute("aria-label", t("deficitNone", { symbol: asset.symbol }));
    return;
  }
  const deficit = (entry.priority - 1) * 100;
  const text = formatDeficit(entry.priority);
  indexEl.textContent = text;
  const top = entry.priority === best;
  if (top) box.classList.add("is-top");
  if (text.startsWith("-")) box.classList.add("is-under");
  else if (text === "0.0%") box.classList.add("is-met");
  else box.classList.add("is-over");
  const amount = `${Math.abs(deficit).toFixed(1)}%`;
  const detail = deficit < 0 ? t("deficitBelow", { amount }) : deficit > 0 ? t("deficitAbove", { amount }) : t("deficitMet");
  box.title = top ? t("deficitTopTitle", { detail }) : t("deficitTitle", { detail });
  box.setAttribute("aria-label", top ? t("deficitTopLabel", { symbol: asset.symbol, detail }) : t("deficitLabel", { symbol: asset.symbol, detail }));
}

const DEFICIT_MOVE_MS = 960;
const DEFICIT_MOVE_SETTLE_MS = 1120;
const deficitMoveTimers = new WeakMap();
let deficitMoveSeq = 0;
let deficitSortPending = false;
let deficitPointerInList = false;

function settleDeficitRow(row) {
  const timer = deficitMoveTimers.get(row);
  if (timer) window.clearTimeout(timer);
  deficitMoveTimers.delete(row);
  row.style.transition = "";
  row.style.transform = "";
  row.classList.remove("is-moving");
}

function moveRows(list, orderedKeys, selector, keyOf) {
  const rows = new Map();
  list.querySelectorAll(selector).forEach((row) => {
    const key = keyOf(row);
    if (key) rows.set(key, row);
  });
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  rows.forEach((row) => {
    const timer = deficitMoveTimers.get(row);
    if (timer) window.clearTimeout(timer);
    deficitMoveTimers.delete(row);
    row.style.transition = "none";
    row.style.transform = "";
    row.classList.remove("is-moving");
  });
  const place = () => {
    orderedKeys.forEach((key) => {
      const row = rows.get(key);
      if (row) list.append(row);
    });
  };
  if (reduced) {
    place();
    return;
  }
  const before = new Map();
  rows.forEach((row) => before.set(row, row.getBoundingClientRect().top));
  place();
  const moving = [];
  rows.forEach((row) => {
    const dy = before.get(row) - row.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) return;
    row.classList.add("is-moving");
    row.style.transition = "none";
    row.style.transform = `translateY(${dy}px)`;
    moving.push(row);
  });
  if (!moving.length) return;
  const moveId = String(++deficitMoveSeq);
  list.getBoundingClientRect();
  moving.forEach((row) => {
    row.dataset.moveId = moveId;
    row.style.transition = `transform ${DEFICIT_MOVE_MS}ms cubic-bezier(0.22, 0.8, 0.32, 1)`;
    row.style.transform = "translateY(0)";
    const done = (event) => {
      if (event.propertyName !== "transform" || row.dataset.moveId !== moveId) return;
      row.removeEventListener("transitionend", done);
      settleDeficitRow(row);
    };
    row.addEventListener("transitionend", done);
    deficitMoveTimers.set(row, window.setTimeout(() => {
      if (row.dataset.moveId === moveId) settleDeficitRow(row);
    }, DEFICIT_MOVE_SETTLE_MS));
  });
}

function moveDeficitRows(list, ranked) {
  moveRows(
    list,
    ranked.map((item) => assetKey(item.asset)),
    ":scope > .asset",
    (row) => row.querySelector("[data-priority-for]")?.getAttribute("data-priority-for")
  );
}

function syncPriority(options) {
  if (!state.list) return;
  paintAllocationDeviation();
  if (state.view === "dashboard") {
    paintDashboard(options);
    return;
  }
  const force = !!(options && options.force);
  const sort = force || ((!options || options.sort !== false) && !deficitSortPending);
  if (!sort) {
    const results = priorityForHoldings(holdingInputs(), currentAllocation());
    let best = Infinity;
    results.forEach((entry) => {
      if (entry && entry.priority < best) best = entry.priority;
    });
    state.list.assets.forEach((asset, index) => paintDeficit(asset, results[index], best));
    return;
  }
  deficitSortPending = false;
  const before = state.list.assets.map((asset) => assetKey(asset));
  const ranked = rankHoldings();
  let best = Infinity;
  ranked.forEach((item) => {
    if (item.entry && item.entry.priority < best) best = item.entry.priority;
  });
  ranked.forEach((item) => paintDeficit(item.asset, item.entry, best));
  const list = document.querySelector(".assets");
  const changed = ranked.some((item, index) => assetKey(item.asset) !== before[index]);
  if (list && changed) moveDeficitRows(list, ranked);
}

function totalView() {
  const display = currentCurrency();
  if (state.list.assets.length === 0) return { text: formatMoney(0, display), value: 0 };
  let sum = 0;
  let ready = 0;
  let pending = false;
  for (const asset of state.list.assets) {
    const priced = pricedPosition(asset);
    if (priced.status === "pending") pending = true;
    if (priced.status !== "ready") continue;
    sum += priced.value;
    ready += 1;
  }
  if (ready === 0 && pending) return { text: "…", value: null };
  if (ready === 0) return { text: "—", value: null };
  return { text: formatMoney(sum, display), value: sum };
}

function portfolioAllocationDeviation() {
  if (!state.list) return { status: "incomplete" };
  const allocation = currentAllocation();
  const cents = ALLOCATION_IDS.map((id) => allocationCents(allocation[id]));
  if (cents.reduce((sum, value) => sum + value, 0) !== 10000) return { status: "incomplete" };

  const rows = state.list.assets.map((asset) => {
    const grade = Number(asset.grade);
    const score = Number.isFinite(grade) && grade > 0 ? grade : 0;
    const amount = amountNumber(asset);
    let value = 0;
    let priced = true;
    if (amount > 0) {
      const quote = pricedPosition(asset);
      if (quote.status !== "ready" || !Number.isFinite(quote.value) || quote.value < 0) priced = false;
      else value = quote.value;
    }
    return {
      classId: CLASS_BY_TYPE[asset.type] || null,
      score,
      value: value > 0 ? value : 0,
      priced,
    };
  });

  const byClass = new Map();
  rows.forEach((row) => {
    if (!row.classId || !(row.score > 0)) return;
    if (!byClass.has(row.classId)) byClass.set(row.classId, []);
    byClass.get(row.classId).push(row);
  });
  for (let index = 0; index < ALLOCATION_IDS.length; index += 1) {
    if (cents[index] <= 0) continue;
    const members = byClass.get(ALLOCATION_IDS[index]);
    if (!members || !members.length) return { status: "ungraded" };
  }
  if (rows.some((row) => !row.priced)) return { status: "unpriced" };
  const portfolioValue = rows.reduce((sum, row) => sum + row.value, 0);
  if (!(portfolioValue > 0)) return { status: "unpriced" };

  let distance = 0;
  byClass.forEach((members, classId) => {
    const classTarget = allocationCents(allocation[classId]) / 10000;
    if (!(classTarget > 0)) return;
    const gradeSum = members.reduce((sum, row) => sum + row.score, 0);
    if (!(gradeSum > 0)) return;
    members.forEach((row) => {
      const target = classTarget * (row.score / gradeSum);
      const actual = row.value / portfolioValue;
      distance += Math.abs(actual - target);
    });
  });
  return { status: "ready", value: distance / 2 };
}

function formatPad(value) {
  const rounded = (value * 100).toFixed(1);
  if (rounded === "0.0" || rounded === "-0.0") return "0%";
  return `${rounded}%`;
}

function padReason(status) {
  if (status === "ungraded") return t("padUngraded");
  if (status === "unpriced") return t("padUnpriced");
  return t("padIncomplete");
}

function paintAllocationDeviation() {
  const valueEl = document.querySelector("#pad-value");
  const fill = document.querySelector(".worth__meter-fill");
  if (!valueEl) return;
  const result = portfolioAllocationDeviation();
  if (result.status !== "ready") {
    valueEl.textContent = "—";
    valueEl.removeAttribute("data-pad");
    valueEl.title = padReason(result.status);
    valueEl.setAttribute("aria-label", t("padUnavailable", { reason: valueEl.title }));
    if (fill) fill.style.width = "0%";
    return;
  }
  const label = formatPad(result.value);
  valueEl.textContent = label;
  valueEl.dataset.pad = String(result.value);
  const detail = label === "0%" ? t("padMatch") : t("padAway", { label });
  valueEl.title = `${detail} ${t("padNotReturn")}`;
  valueEl.setAttribute("aria-label", t("padSummary", { label, detail: valueEl.title }));
  if (fill) fill.style.width = `${Math.max(0, Math.min(100, result.value * 100))}%`;
}

function worthIcon(pathD, extra) {
  const svg = svgEl("svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = svgEl("path");
  path.setAttribute("d", pathD);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.8");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  if (extra) svg.append(extra);
  return svg;
}

function formatUpdatedAt(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return t("lastUpdatedEmpty");
  const pad = (value) => String(value).padStart(2, "0");
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  const hour = pad(date.getHours());
  const minute = pad(date.getMinutes());
  const second = pad(date.getSeconds());
  return t("lastUpdated", { time: `${day}/${month}/${year} ${hour}:${minute}:${second}` });
}

const TOTAL_REEL_MIDDLE = 10;
const TOTAL_DIGIT_MIN_MS = 950;
const TOTAL_DIGIT_PER_STEP_MS = 110;
const TOTAL_DIGIT_MAX_MS = 1700;
const TOTAL_DIGIT_STAGGER_MS = 45;
const TOTAL_TICK_MS = TOTAL_DIGIT_MAX_MS + TOTAL_DIGIT_STAGGER_MS * 6;
const totalTickTimers = new WeakMap();
const totalDigitTimers = new WeakMap();

function flashTotal(el, direction) {
  el.classList.remove("tick-up", "tick-down");
  if (direction === 0) return;
  void el.offsetWidth;
  el.classList.add(direction > 0 ? "tick-up" : "tick-down");
  const previous = totalTickTimers.get(el);
  if (previous) clearTimeout(previous);
  const timer = setTimeout(() => {
    el.classList.remove("tick-up", "tick-down");
    totalTickTimers.delete(el);
  }, TOTAL_TICK_MS + 80);
  totalTickTimers.set(el, timer);
}

function totalOdometer(el) {
  let root = el.querySelector(":scope > .total-odometer");
  if (root) return root;
  el.textContent = "";
  root = document.createElement("span");
  root.className = "total-odometer";
  el.append(root);
  return root;
}

function totalDigit() {
  const digit = document.createElement("span");
  digit.className = "total-odometer__digit";
  digit.setAttribute("aria-hidden", "true");
  const reel = document.createElement("span");
  reel.className = "total-odometer__reel";
  for (let copy = 0; copy < 3; copy += 1) {
    for (let value = 0; value <= 9; value += 1) {
      const num = document.createElement("span");
      num.className = "total-odometer__num";
      num.textContent = String(value);
      reel.append(num);
    }
  }
  digit.append(reel);
  return digit;
}

function totalStride(reel) {
  const sample = reel.querySelector(".total-odometer__num");
  const height = sample ? Number.parseFloat(getComputedStyle(sample).height) : NaN;
  return Number.isFinite(height) && height > 0 ? height : 20;
}

function snapTotalReel(reel, index, stride = totalStride(reel)) {
  reel.style.transition = "none";
  reel.style.transform = `translate3d(0, ${-index * stride}px, 0)`;
  void reel.offsetWidth;
  reel.style.transition = "";
}

function setTotalDigit(digitEl, nextDigit, { instant = false, direction = 0, delayMs = 0 } = {}) {
  const reel = digitEl.querySelector(".total-odometer__reel");
  if (!reel) return;
  const digit = Number(nextDigit);
  if (!Number.isFinite(digit)) return;
  const previous = digitEl.dataset.digit === undefined ? NaN : Number(digitEl.dataset.digit);
  const middle = TOTAL_REEL_MIDDLE + digit;
  const pending = totalDigitTimers.get(digitEl);
  if (pending) {
    clearTimeout(pending);
    totalDigitTimers.delete(digitEl);
  }
  if (instant || direction === 0 || !Number.isFinite(previous) || previous === digit) {
    snapTotalReel(reel, middle);
    digitEl.dataset.digit = String(digit);
    return;
  }
  const steps = direction > 0 ? (digit - previous + 10) % 10 : (previous - digit + 10) % 10;
  if (steps === 0) {
    snapTotalReel(reel, middle);
    digitEl.dataset.digit = String(digit);
    return;
  }
  const stride = totalStride(reel);
  const start = TOTAL_REEL_MIDDLE + previous;
  const end = direction > 0 ? start + steps : start - steps;
  const durationMs = Math.min(TOTAL_DIGIT_MAX_MS, TOTAL_DIGIT_MIN_MS + (steps - 1) * TOTAL_DIGIT_PER_STEP_MS);
  snapTotalReel(reel, start, stride);
  reel.style.transition = `transform ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms`;
  reel.style.transform = `translate3d(0, ${-end * stride}px, 0)`;
  digitEl.dataset.digit = String(digit);
  const token = `${digit}:${end}:${durationMs}:${delayMs}`;
  digitEl.dataset.animToken = token;
  const timer = setTimeout(() => {
    totalDigitTimers.delete(digitEl);
    if (digitEl.dataset.animToken !== token || digitEl.dataset.digit !== String(digit)) return;
    snapTotalReel(reel, middle);
  }, durationMs + delayMs + 40);
  totalDigitTimers.set(digitEl, timer);
}

function paintTotalSymbol(symbol, char) {
  symbol.textContent = char;
  if (/\s/u.test(char)) symbol.dataset.gap = "1";
  else delete symbol.dataset.gap;
}

function renderTotalOdometer(el, text, { instant = false, direction = 0 } = {}) {
  const root = totalOdometer(el);
  const chars = Array.from(text);
  while (root.children.length > chars.length) root.lastElementChild.remove();
  const digitIndexes = [];
  chars.forEach((char, index) => {
    if (char >= "0" && char <= "9") digitIndexes.push(index);
  });
  chars.forEach((char, index) => {
    const isDigit = char >= "0" && char <= "9";
    let node = root.children[index] || null;
    if (isDigit) {
      if (!node || !node.classList.contains("total-odometer__digit")) {
        const digit = totalDigit();
        if (node) root.replaceChild(digit, node);
        else root.append(digit);
        setTotalDigit(digit, char, { instant: true });
        return;
      }
      const same = node.dataset.digit === char;
      const fromRight = digitIndexes.length - 1 - digitIndexes.indexOf(index);
      setTotalDigit(node, char, {
        instant: instant || node.dataset.digit === undefined || same,
        direction: instant || same ? 0 : direction,
        delayMs: instant || same ? 0 : fromRight * TOTAL_DIGIT_STAGGER_MS,
      });
      return;
    }
    if (!node || !node.classList.contains("total-odometer__symbol")) {
      const symbol = document.createElement("span");
      symbol.className = "total-odometer__symbol";
      symbol.setAttribute("aria-hidden", "true");
      paintTotalSymbol(symbol, char);
      if (node) root.replaceChild(symbol, node);
      else root.append(symbol);
      return;
    }
    paintTotalSymbol(node, char);
  });
  el.setAttribute("aria-label", state.valuesHidden ? t("totalHidden") : text);
}

function paintTotal(el, view) {
  const display = currentCurrency();
  const nextText = view.text;
  const nextNum = Number.isFinite(view.value) ? view.value : NaN;
  const prevNum = el.dataset.totalValue === undefined || el.dataset.totalValue === "" ? NaN : Number(el.dataset.totalValue);
  const prevText = el.dataset.displayText;
  const sameValue = Number.isFinite(prevNum) && Number.isFinite(nextNum) && prevNum === nextNum;
  let direction = 0;
  if (Number.isFinite(prevNum) && Number.isFinite(nextNum)) direction = Math.sign(nextNum - prevNum);
  const instant = prevText === undefined
    || el.dataset.currency !== display
    || window.matchMedia("(prefers-reduced-motion: reduce)").matches
    || !Number.isFinite(nextNum)
    || !Number.isFinite(prevNum)
    || sameValue
    || direction === 0;
  if (prevText !== nextText) {
    renderTotalOdometer(el, nextText, { instant, direction: instant ? 0 : direction });
    if (!instant && direction !== 0) flashTotal(el, direction);
  }
  el.dataset.displayText = nextText;
  el.dataset.currency = display;
  if (Number.isFinite(nextNum)) el.dataset.totalValue = String(nextNum);
  else delete el.dataset.totalValue;
}

function applyQuotes(options) {
  if (!state.list) return;
  const updated = document.querySelector("#updated-at");
  if (updated) updated.textContent = formatUpdatedAt(state.updatedAt);
  const note = document.querySelector("#price-note");
  if (note) paintTotal(note, totalView());
  paintAllocationDeviation();
  if (state.view === "dashboard") {
    paintDashboard(options);
    return;
  }
  for (const asset of state.list.assets) {
    const key = CSS.escape(assetKey(asset));
    const position = document.querySelector(`[data-position-for="${key}"]`);
    const price = document.querySelector(`[data-price-for="${key}"]`);
    const sub = document.querySelector(`[data-native-for="${key}"]`);
    if (!position || !price) continue;
    const view = priceView(asset);
    if (position.textContent !== view.position) {
      position.textContent = view.position;
      position.classList.remove("tick");
      void position.offsetWidth;
      position.classList.add("tick");
    }
    price.textContent = view.price;
    if (sub) sub.textContent = view.native;
  }
  syncPriority(options);
}

function trashIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M7 7l1 12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1l1-12M10 11v6M14 11v6");
  svg.append(path);
  return svg;
}

function shortName(name) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (!words.length) return "";
  const last = words.length - 1;
  words[last] = (words[last].match(/^[\p{L}\p{N}&]+/u) || [""])[0];
  return words.filter(Boolean).join(" ");
}

function displayName(asset) {
  if (asset && asset.normalizedName) return asset.normalizedName;
  return formatOfficialName(shortName(asset ? asset.name : "")) || "";
}

function moveHoldingField(field, shift) {
  const list = field.closest(".assets");
  if (!list) return;
  const selector = field.classList.contains("grade") ? ".grade" : ".amount";
  const fields = [...list.querySelectorAll(`.asset ${selector}`)];
  const index = fields.indexOf(field);
  if (index < 0 || fields.length === 0) return;
  const next = fields[(index + (shift ? -1 : 1) + fields.length) % fields.length];
  next.focus();
}

function bindHoldingKeys(field) {
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      field.blur();
      syncPriority({ force: true });
      return;
    }
    if (event.key !== "Tab") return;
    event.preventDefault();
    moveHoldingField(field, event.shiftKey);
  });
}

function assetRow(asset) {
  const view = priceView(asset);
  const row = el("li", "asset");
  row.dataset.assetKey = assetKey(asset);
  const identity = el("div", "identity");
  identity.append(typeBadge(asset.type));
  const who = el("div", "who");
  const fullName = String(asset.name || "");
  const visibleName = displayName(asset);
  const name = el("p", "name", visibleName);
  if (visibleName !== fullName.trim()) name.title = fullName;
  who.append(name, el("p", "symbol", asset.symbol));
  identity.append(who);
  const quote = el("div", "quote");
  const price = el("p", "price", view.price);
  price.title = t("price");
  price.setAttribute("data-price-for", assetKey(asset));
  const sub = el("p", "native", view.native);
  sub.setAttribute("data-native-for", assetKey(asset));
  quote.append(price, sub);
  const actions = el("div", "row-actions");
  const amountField = el("div", "amount-field");
  const amount = document.createElement("input");
  amount.className = "amount";
  amount.type = "text";
  amount.inputMode = "decimal";
  amount.autocomplete = "off";
  amount.spellcheck = false;
  amount.placeholder = "0";
  amount.setAttribute("aria-label", t("amountOf", { symbol: asset.symbol }));
  amount.value = asset.amount == null ? "" : String(asset.amount);
  amount.addEventListener("input", () => {
    const clean = clampAmountText(amount.value);
    if (clean !== amount.value) {
      const end = amount.selectionStart === amount.value.length;
      const caret = amount.selectionStart;
      amount.value = clean;
      const pos = end ? clean.length : Math.min(caret ?? clean.length, clean.length);
      amount.setSelectionRange(pos, pos);
    }
    const trailing = /[.,]$/.test(clean);
    asset.amount = canonicalAmount(trailing ? clean.slice(0, -1) : clean);
    deficitSortPending = true;
    save();
    applyQuotes({ sort: false });
  });
  amount.addEventListener("blur", () => {
    amount.value = asset.amount == null ? "" : String(asset.amount);
  });
  bindHoldingKeys(amount);
  const amountMask = el("span", "amount-mask", "•••");
  amountMask.setAttribute("aria-hidden", "true");
  amountField.append(amount, amountMask);
  const grade = document.createElement("input");
  grade.className = "grade";
  grade.type = "text";
  grade.inputMode = "decimal";
  grade.autocomplete = "off";
  grade.spellcheck = false;
  grade.placeholder = "0";
  grade.title = t("gradeHint");
  grade.setAttribute("aria-label", t("gradeOf", { symbol: asset.symbol }));
  grade.value = asset.grade == null ? "" : String(asset.grade);
  grade.addEventListener("input", () => {
    const clean = clampGradeText(grade.value);
    if (clean !== grade.value) {
      const end = grade.selectionStart === grade.value.length;
      const caret = grade.selectionStart;
      grade.value = clean;
      const pos = end ? clean.length : Math.min(caret ?? clean.length, clean.length);
      grade.setSelectionRange(pos, pos);
    }
    const trailing = /[.,]$/.test(clean);
    asset.grade = canonicalGrade(trailing ? clean.slice(0, -1) : clean);
    deficitSortPending = true;
    save();
    syncPriority({ sort: false });
  });
  grade.addEventListener("blur", () => {
    grade.value = asset.grade == null ? "" : String(asset.grade);
  });
  bindHoldingKeys(grade);
  const remove = el("button", "remove");
  remove.type = "button";
  remove.setAttribute("aria-label", t("removeOf", { symbol: asset.symbol }));
  remove.title = t("remove");
  remove.append(trashIcon());
  remove.addEventListener("click", () => removeAsset(asset));
  const priority = el("div", "priority is-empty");
  priority.setAttribute("data-priority-for", assetKey(asset));
  priority.append(el("p", "priority__index", "---"));
  actions.append(amountField, grade, priority, remove);
  const holding = el("div", "holding");
  const position = el("p", "position", view.position);
  position.title = t("position");
  position.setAttribute("data-position-for", assetKey(asset));
  holding.append(position, actions);
  row.append(identity, quote, holding);
  return row;
}

function renderGate() {
  const main = document.querySelector("#app");
  const gate = el("section", "gate");
  if (state.brokenCache) {
    gate.append(el("p", "gate-note", t("brokenCache")));
  }
  const button = el("button", "add-main", t("addAsset"));
  button.type = "button";
  button.addEventListener("click", createList);
  gate.append(button);
  main.replaceChildren(gate);
  document.querySelector("#nav-add").hidden = true;
}

function totalCard() {
  const head = el("div", "board-head worth");
  const block = el("div", "worth__value-block");
  const mark = el("div", "worth__mark");
  mark.append(worthIcon("M4 8.5V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.5M4 8.5h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9zM16 13.5h.01"));
  const copy = el("div", "worth__value-copy");
  copy.append(el("p", "worth__label", t("totalValue")));
  const note = el("p", "total worth__value");
  note.id = "price-note";
  copy.append(note);
  block.append(mark, copy);

  const pad = el("div", "worth__pad");
  pad.append(el("p", "worth__label", t("padLabel")));
  const row = el("div", "worth__pad-row");
  const value = el("p", "worth__pad-value", "—");
  value.id = "pad-value";
  const info = el("button", "worth__info");
  info.type = "button";
  info.title = t("padInfo");
  info.setAttribute("aria-label", t("padInfo"));
  info.append(worthIcon("M12 16v-4M12 8h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"));
  row.append(value, info);
  const meter = el("div", "worth__meter");
  meter.setAttribute("aria-hidden", "true");
  meter.append(el("span", "worth__meter-fill"));
  pad.append(row, meter);

  head.append(block, el("div", "worth__rule"), pad);
  return head;
}

function assetsIcon() {
  const svg = svgEl("svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  ["M12 3.5 20 8 12 12.5 4 8 12 3.5z", "M4 12 12 16.5 20 12", "M4 16 12 20.5 20 16"].forEach((d) => {
    const path = svgEl("path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.7");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("stroke-linecap", "round");
    svg.append(path);
  });
  return svg;
}

function assetsBanner() {
  const banner = el("div", "assets-banner");
  const title = el("div", "assets-banner__title");
  const mark = el("span", "assets-banner__mark");
  mark.append(assetsIcon());
  title.append(mark, el("h2", "assets-banner__heading", t("yourAssets")));
  banner.append(title, el("p", "asset-count", t("assetCount", { count: state.list.assets.length })));
  return banner;
}

function assetsColumns() {
  const row = el("div", "assets-columns");
  ["colAsset", "colPrice", "colTotal", "colQuantity", "colGrade", "colDeficit"].forEach((key) => {
    row.append(el("span", null, t(key)));
  });
  row.append(el("span"));
  return row;
}

function renderList() {
  deficitSortPending = false;
  const main = document.querySelector("#app");
  const board = el("section", "board");
  const head = totalCard();
  const panel = el("div", "panel");
  if (state.list.assets.length === 0) {
    const empty = el("div", "empty");
    const add = el("button", "add-main add-inline", t("addAsset"));
    add.type = "button";
    add.addEventListener("click", openSearch);
    empty.append(el("p", null, t("emptyList")), add);
    panel.append(empty);
  } else {
    rankHoldings();
    const list = el("ul", "assets");
    state.list.assets.forEach((asset) => list.append(assetRow(asset)));
    const table = el("div", "assets-table");
    table.append(assetsColumns(), list);
    panel.append(table);
  }
  panel.prepend(assetsBanner());
  board.append(head, panel);
  main.replaceChildren(board);
  document.querySelector("#nav-add").hidden = false;
  applyQuotes();
}

function svgEl(tag) {
  return document.createElementNS("http://www.w3.org/2000/svg", tag);
}

function classAllocationRows() {
  const allocation = currentAllocation();
  const values = new Map();
  let total = 0;
  state.list.assets.forEach((asset) => {
    const classId = CLASS_BY_TYPE[asset.type];
    if (!classId) return;
    const value = marketValue(asset);
    if (!(value > 0)) return;
    values.set(classId, (values.get(classId) || 0) + value);
    total += value;
  });
  return ALLOCATION_IDS.map((id, order) => {
    const value = values.get(id) || 0;
    const currentPct = total > 0 ? (value / total) * 100 : 0;
    const targetPct = Number(allocation[id]) || 0;
    return {
      key: id,
      id,
      order,
      label: classLabel(id),
      color: CLASS_COLOR[id],
      currentPct,
      targetPct,
    };
  })
    .filter((row) => row.currentPct > 0 || row.targetPct > 0)
    .sort((a, b) => b.currentPct - a.currentPct || a.order - b.order);
}

function assetChartLabel(asset) {
  const name = displayName(asset);
  const symbol = String(asset.symbol || "").toUpperCase();
  if (!name || name.toUpperCase() === symbol) return symbol;
  return `${name} (${symbol})`;
}

function assetAllocationRows() {
  const allocation = currentAllocation();
  const gradeSumByClass = new Map();
  let total = 0;
  const entries = state.list.assets.map((asset, order) => {
    const classId = CLASS_BY_TYPE[asset.type] || null;
    const value = marketValue(asset);
    const score = assetScore(asset);
    if (value > 0) total += value;
    if (classId && score > 0) {
      gradeSumByClass.set(classId, (gradeSumByClass.get(classId) || 0) + score);
    }
    return { asset, order, classId, value, score };
  });
  return entries
    .map(({ asset, order, classId, value, score }) => {
      const currentPct = total > 0 ? (value / total) * 100 : 0;
      const classTarget = classId ? Number(allocation[classId]) || 0 : 0;
      const gradeSum = classId ? gradeSumByClass.get(classId) || 0 : 0;
      const targetPct = classTarget > 0 && score > 0 && gradeSum > 0
        ? classTarget * (score / gradeSum)
        : 0;
      return {
        key: assetKey(asset),
        order,
        label: assetChartLabel(asset),
        color: ASSET_COLORS[order % ASSET_COLORS.length],
        currentPct,
        targetPct,
      };
    })
    .filter((row) => row.currentPct > 0 || row.targetPct > 0)
    .sort((a, b) => b.currentPct - a.currentPct || a.order - b.order);
}

function rebalanceBadgeIcon(kind) {
  const svg = svgEl("svg");
  svg.setAttribute("class", "rebalance-badge__icon");
  svg.setAttribute("aria-hidden", "true");
  if (kind === "balanced") {
    svg.setAttribute("viewBox", "0 0 16 16");
    const path = svgEl("path");
    path.setAttribute("d", "M3.5 8.5 6.5 11.5 12.5 4.5");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.9");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);
    return svg;
  }
  svg.setAttribute("viewBox", "0 0 12 12");
  const polygon = svgEl("polygon");
  polygon.setAttribute("points", kind === "over" ? "6,2.5 10.5,9.5 1.5,9.5" : "6,9.5 10.5,2.5 1.5,2.5");
  polygon.setAttribute("fill", "currentColor");
  svg.append(polygon);
  return svg;
}

function buildRebalanceRow(row) {
  const item = el("li", "rebalance-row");
  fillRebalanceRow(item, row);
  return item;
}

function fillRebalanceRow(item, row) {
  item.dataset.key = row.key;
  item.replaceChildren();
  const main = el("div", "rebalance-row__main");

  const top = el("div", "rebalance-row__top");
  const name = el("div", "rebalance-row__name");
  const dot = el("span", "rebalance-row__dot");
  dot.style.background = row.color;
  name.append(dot, el("span", "rebalance-row__label", row.label));

  const currentText = `${row.currentPct.toFixed(1)}%`;
  const targetText = `${row.targetPct.toFixed(1)}%`;
  const figures = el("div", "rebalance-row__figures");
  figures.append(
    el("span", "rebalance-row__current", currentText),
    el("span", "rebalance-row__arrow", "→"),
    el("span", "rebalance-row__target", targetText)
  );
  top.append(name, figures);

  const track = el("div", "rebalance-track");
  const clampedCurrent = Math.max(0, Math.min(100, row.currentPct));
  const clampedTarget = Math.max(0, Math.min(100, row.targetPct));
  if (clampedCurrent > 0) {
    const fill = el("div", "rebalance-fill");
    fill.style.width = `${clampedCurrent.toFixed(2)}%`;
    fill.style.background = row.color;
    if (clampedCurrent < 0.8) fill.style.minWidth = "6px";
    track.append(fill);
  }
  const marker = el("span", "rebalance-target-line");
  marker.style.left = `clamp(1px, ${clampedTarget.toFixed(2)}%, calc(100% - 1px))`;
  marker.setAttribute("aria-hidden", "true");
  track.append(marker);

  main.append(top, track);

  const hasTarget = row.targetPct > 0;
  const deficitPct = hasTarget
    ? ((row.currentPct / row.targetPct) - 1) * 100
    : (row.currentPct > 0 ? row.currentPct : 0);
  const absDeficit = Math.abs(deficitPct);
  const isBalanced = hasTarget ? absDeficit <= 5 + 1e-9 : row.currentPct <= 0;
  const diffText = `${absDeficit.toFixed(1)}%`;
  let badgeKind = "balanced";
  let badgeText = t("dashBalanced");
  let detailKey = "dashClassBalanced";
  if (!isBalanced) {
    badgeKind = deficitPct > 0 ? "over" : "under";
    badgeText = diffText;
    detailKey = deficitPct > 0 ? "dashClassAbove" : "dashClassBelow";
  }
  const detail = t(detailKey, {
    label: row.label,
    current: currentText,
    target: targetText,
    diff: diffText,
  });

  const badge = el("div", `rebalance-badge is-${badgeKind}`);
  badge.title = detail;
  badge.setAttribute("aria-label", detail);
  badge.append(rebalanceBadgeIcon(badgeKind), el("span", null, badgeText));

  item.append(main, badge);
}

function dashboardShouldReorder(options) {
  const force = !!(options && options.force);
  return force || ((!options || options.sort !== false) && !deficitSortPending);
}

function paintRebalanceCard(kind, rows, emptyText, reorder) {
  const body = document.querySelector(`.rebalance-card[data-chart="${kind}"] .rebalance-card__body`);
  if (!body) return;
  if (!rows.length) {
    body.replaceChildren(el("p", "chart-empty", emptyText));
    return;
  }
  let list = body.querySelector(".rebalance-list");
  if (!list) {
    list = el("ul", "rebalance-list");
    rows.forEach((row) => list.append(buildRebalanceRow(row)));
    body.replaceChildren(list);
    return;
  }
  const current = [...list.querySelectorAll(":scope > .rebalance-row")];
  const byKey = new Map(current.map((item) => [item.dataset.key, item]));
  const nextKeys = new Set(rows.map((row) => row.key));
  current.forEach((item) => {
    if (!nextKeys.has(item.dataset.key)) item.remove();
  });
  rows.forEach((row) => {
    const item = byKey.get(row.key);
    if (item) fillRebalanceRow(item, row);
    else list.append(buildRebalanceRow(row));
  });
  if (!reorder) return;
  const before = [...list.querySelectorAll(":scope > .rebalance-row")].map((item) => item.dataset.key);
  const order = rows.map((row) => row.key);
  const changed = order.length !== before.length || order.some((key, index) => key !== before[index]);
  if (changed) {
    moveRows(list, order, ":scope > .rebalance-row", (row) => row.dataset.key);
  }
}

function paintDashboard(options) {
  if (!state.list || state.view !== "dashboard") return;
  const reorder = dashboardShouldReorder(options);
  paintRebalanceCard("classes", classAllocationRows(), t("chartClassEmpty"), reorder);
  paintRebalanceCard("assets", assetAllocationRows(), t("chartAssetEmpty"), reorder);
}

function rebalanceCard(kind, title) {
  const card = el("article", "rebalance-card");
  card.dataset.chart = kind;
  card.append(el("h2", "rebalance-card__title", title), el("div", "rebalance-card__body"));
  return card;
}

function renderDashboard() {
  const main = document.querySelector("#app");
  const board = el("section", "board dashboard");
  board.append(
    totalCard(),
    rebalanceCard("classes", t("dashClasses")),
    rebalanceCard("assets", t("dashAssets"))
  );
  main.replaceChildren(board);
  document.querySelector("#nav-add").hidden = false;
  applyQuotes();
}

function syncViewBar() {
  const bar = document.querySelector("#view-bar");
  const portfolio = document.querySelector("#view-portfolio");
  const dashboard = document.querySelector("#view-dashboard");
  bar.hidden = !state.list;
  const onDashboard = state.view === "dashboard" && !!state.list;
  portfolio.setAttribute("aria-selected", String(!onDashboard));
  dashboard.setAttribute("aria-selected", String(onDashboard));
}

function setView(view) {
  if (!state.list) return;
  const next = view === "dashboard" ? "dashboard" : "list";
  if (state.view === next) return;
  state.view = next;
  render();
}

function render() {
  if (!state.list) state.view = "list";
  syncViewBar();
  if (!state.list) renderGate();
  else if (state.view === "dashboard") renderDashboard();
  else renderList();
  syncCurrency();
}

function createList() {
  if (state.list) {
    openSearch();
    return;
  }
  state.list = {
    version: 1,
    createdAt: new Date().toISOString(),
    currency: state.draftCurrency || "BRL",
    allocation: canonicalAllocation(state.draftAllocation),
    assets: [],
  };
  state.brokenCache = false;
  save();
  render();
  ensurePolling();
  openSearch();
}

function assetKey(asset) {
  const ticker = String(asset.symbol || "").toUpperCase();
  return `${asset.type || "asset"}:${ticker}`;
}

function sameAsset(asset, result) {
  return assetKey(asset) === assetKey(result);
}

function addAsset(result) {
  if (!state.list) return;
  if (state.list.assets.some((asset) => sameAsset(asset, result))) return;
  const initialName = formatOfficialName(result.name) || result.name;
  state.list.assets.push({
    symbol: result.symbol,
    name: initialName,
    originalName: result.name,
    type: result.type,
    currency: result.currency || null,
    tv: result.type === "crypto" ? cryptoTv(result) : (result.tv || null),
    coinId: result.coinId || null,
    exchange: resolveExchange(result),
    normalizedName: result.type === "crypto" ? (formatOfficialName(shortName(initialName)) || initialName) : null,
    amount: null,
    grade: null,
  });
  if (Number.isFinite(result.price)) {
    state.quotes.set(assetKey(result), { price: result.price, currency: result.currency });
  }
  save();
  saveQuotes();
  render();
  refreshPrices();
  resolveOfficialName(result);
}

function removeAsset(asset) {
  if (!state.list) return;
  const key = assetKey(asset);
  state.list.assets = state.list.assets.filter((item) => assetKey(item) !== key);
  state.quotes.delete(key);
  nameRefresh.add(key);
  nameLookupSeq.set(key, (nameLookupSeq.get(key) || 0) + 1);
  save();
  saveQuotes();
  render();
}

const BRASIL_API = "https://brasilapi.com.br/api";
const EDGAR_TICKERS_URL = "https://www.sec.gov/files/company_tickers_exchange.json";
const FUND_TYPES = ["FII", "SETORIAL", "FIAGRO-FII", "FIAGRO-FIDC", "FIAGRO-FIP", "FIP", "FIA"];
const nameCatalogs = { stocks: null, funds: new Map(), edgar: null };
const nameInflight = new Map();
const nameRefresh = new Set();
const nameLookupSeq = new Map();

function loadCatalogOnce(cacheKey, force, loader) {
  if (!force && nameInflight.has(cacheKey)) return nameInflight.get(cacheKey);
  const promise = loader().finally(() => {
    if (nameInflight.get(cacheKey) === promise) nameInflight.delete(cacheKey);
  });
  if (!force) nameInflight.set(cacheKey, promise);
  return promise;
}

function cleanOfficialName(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text || null;
}

function formatOfficialName(value) {
  const text = cleanOfficialName(value);
  if (!text) return null;
  return text.split(" ").map((word) => {
    const chars = Array.from(word);
    const first = chars[0].toLocaleUpperCase("pt-BR");
    const rest = chars.slice(1).join("").toLocaleLowerCase("pt-BR");
    return (first + rest).replace(/&([\p{L}])/gu, (_, letter) => `&${letter.toLocaleUpperCase("pt-BR")}`);
  }).join(" ");
}

function issuerCode(symbol) {
  return String(symbol || "").toUpperCase().replace(/\d+$/, "");
}

function tickerForms(symbol) {
  const raw = String(symbol || "").toUpperCase();
  return [...new Set([raw, raw.replace(/\./g, "-"), raw.replace(/-/g, ".")])];
}

function exchangeBucket(value) {
  const text = String(value || "").toUpperCase();
  if (text.includes("NASDAQ")) return "NASDAQ";
  if (text.includes("CBOE") || text.includes("BATS")) return "CBOE";
  if (text.includes("AMEX") || text.includes("AMERICAN")) return "AMEX";
  if (text.includes("NYSE")) return "NYSE";
  return text;
}

async function readJson(url) {
  const response = await fetch(url, {
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

async function stockCatalog(force) {
  if (!force && nameCatalogs.stocks) return nameCatalogs.stocks;
  return loadCatalogOnce("stocks", force, async () => {
    try {
      const rows = await readJson(`${BRASIL_API}/tickers/b3/acoes/v1`);
      const map = new Map();
      if (Array.isArray(rows)) {
        rows.forEach((row) => {
          const issuer = String(row.issuing_company || "").toUpperCase();
          if (!issuer) return;
          const trading = cleanOfficialName(row.trading_name);
          const company = cleanOfficialName(row.company_name);
          if (!trading && !company) return;
          if (!map.has(issuer)) {
            map.set(issuer, { trading, company });
          } else {
            const existing = map.get(issuer);
            if (!existing.trading && trading) existing.trading = trading;
            if (!existing.company && company) existing.company = company;
          }
        });
      }
      nameCatalogs.stocks = map;
    } catch {
      if (!nameCatalogs.stocks) return null;
    }
    return nameCatalogs.stocks;
  });
}

async function fundCatalog(type, force) {
  if (!force && nameCatalogs.funds.has(type)) return nameCatalogs.funds.get(type);
  return loadCatalogOnce(`fund:${type}`, force, async () => {
    try {
      const rows = await readJson(`${BRASIL_API}/tickers/b3/fundos/v1/${encodeURIComponent(type)}`);
      const map = new Map();
      if (Array.isArray(rows)) {
        rows.forEach((row) => {
          const acronym = String(row.acronym || "").toUpperCase();
          const name = cleanOfficialName(row.fund_name) || cleanOfficialName(row.company_name) || cleanOfficialName(row.trading_name);
          if (acronym && name && !map.has(acronym)) map.set(acronym, name);
        });
      }
      nameCatalogs.funds.set(type, map);
    } catch {
      if (!nameCatalogs.funds.has(type)) return null;
    }
    return nameCatalogs.funds.get(type);
  });
}

function fundMatch(map, symbol) {
  if (!map) return null;
  const ticker = String(symbol || "").toUpperCase();
  const root = issuerCode(ticker);
  return map.get(ticker) || (root !== ticker ? map.get(root) : null) || null;
}

async function edgarCatalog(force) {
  if (!force && nameCatalogs.edgar) return nameCatalogs.edgar;
  return loadCatalogOnce("edgar", force, async () => {
    try {
      const payload = await readJson(EDGAR_TICKERS_URL);
      const fields = Array.isArray(payload.fields) ? payload.fields : [];
      const nameAt = fields.indexOf("name");
      const tickerAt = fields.indexOf("ticker");
      const exchangeAt = fields.indexOf("exchange");
      const map = new Map();
      (payload.data || []).forEach((row) => {
        if (!Array.isArray(row)) return;
        const ticker = String(row[tickerAt] || "").toUpperCase();
        const name = cleanOfficialName(row[nameAt]);
        if (!ticker || !name) return;
        const entry = { name, exchange: row[exchangeAt] || "" };
        tickerForms(ticker).forEach((form) => {
          if (!map.has(form)) map.set(form, []);
          map.get(form).push(entry);
        });
      });
      nameCatalogs.edgar = map;
    } catch {
      if (!nameCatalogs.edgar) return null;
    }
    return nameCatalogs.edgar;
  });
}

function pickEdgarName(rows, exchange) {
  if (!rows || !rows.length) return null;
  const wanted = exchangeBucket(exchange);
  const same = wanted ? rows.filter((row) => exchangeBucket(row.exchange) === wanted) : [];
  const listed = rows.filter((row) => exchangeBucket(row.exchange) !== "OTC");
  const pool = same.length ? same : (listed.length ? listed : rows);
  return pool[0].name;
}

async function officialName(asset, force) {
  const type = asset.type;
  const symbol = String(asset.symbol || "").toUpperCase();
  if (!symbol || type === "crypto") return null;
  if (type === "br-stock") {
    const map = await stockCatalog(force);
    const entry = map ? map.get(issuerCode(symbol)) : null;
    return entry ? entry.trading || entry.company || null : null;
  }
  if (type === "br-fii") {
    const map = await fundCatalog("FII", force);
    return fundMatch(map, symbol);
  }
  if (type === "br-etf") {
    const stockMap = await stockCatalog(force);
    const fromStock = stockMap ? stockMap.get(issuerCode(symbol)) : null;
    if (fromStock) return fromStock.company || fromStock.trading || null;
    for (const fundType of FUND_TYPES) {
      const map = await fundCatalog(fundType, force);
      const name = fundMatch(map, symbol);
      if (name) return name;
    }
    return null;
  }
  if (type === "us-stock" || type === "us-reit" || type === "us-etf") {
    if (asset.exchange && !US_EXCHANGES.includes(asset.exchange)) return null;
    const map = await edgarCatalog(force);
    if (!map) return null;
    const rows = tickerForms(symbol).flatMap((form) => map.get(form) || []);
    return pickEdgarName(rows, asset.exchange);
  }
  return null;
}

function paintStoredName(asset) {
  const fullName = String(asset.name || "");
  const visibleName = displayName(asset);
  if (state.view === "dashboard") {
    renderDashboard();
    return;
  }
  const key = window.CSS && CSS.escape ? CSS.escape(assetKey(asset)) : assetKey(asset);
  const name = document.querySelector(`.asset[data-asset-key="${key}"] .name`);
  if (!name) return;
  name.textContent = visibleName;
  if (visibleName !== fullName.trim()) name.title = fullName;
  else name.removeAttribute("title");
}

function needsOfficialName(asset) {
  if (!asset || asset.type === "crypto") return false;
  return !asset.normalizedName;
}

function fillMissingNames() {
  if (!state.list) return;
  const pending = [];
  state.list.assets.forEach((asset) => {
    if (!asset.originalName || !asset.currency || (asset.type === "crypto" && !asset.coinId)) {
      pending.push(resolveOriginalName(asset));
    }
    if (needsOfficialName(asset)) pending.push(resolveOfficialName(asset));
  });
  return Promise.allSettled(pending);
}

async function resolveOriginalName(asset) {
  const key = assetKey(asset);
  try {
    let match = null;
    if (asset.tv && asset.type !== "crypto") {
      const market = String(asset.type).startsWith("br-") ? "brazil" : "america";
      try {
        const rows = await scan(market, {
          symbols: { tickers: [asset.tv], query: { types: [] } },
          columns: COLUMNS,
        });
        match = rows.map(mapRow).map(classifyListed).find((result) => result && assetKey(result) === key && result.tv === asset.tv) || null;
      } catch {
        // Fall back to the same search used by the add-asset picker.
      }
    }
    if (!match) {
      const results = await searchMarkets(asset.symbol);
      match = results.find((result) => assetKey(result) === key && (!asset.tv || !result.tv || result.tv === asset.tv));
    }
    if (!match || !state.list) return;
    const stored = state.list.assets.find((item) => assetKey(item) === key);
    if (!stored) return;
    let dirty = false;
    if (!stored.originalName && match.name) {
      stored.originalName = match.name;
      dirty = true;
    }
    if (!stored.currency && match.currency) {
      stored.currency = match.currency;
      dirty = true;
    }
    if (!stored.coinId && match.coinId) {
      stored.coinId = match.coinId;
      if (stored.type === "crypto") stored.tv = cryptoTv(stored);
      dirty = true;
    }
    if (!stored.tv && match.tv) {
      stored.tv = match.tv;
      dirty = true;
    }
    if (!stored.exchange && match.exchange) {
      stored.exchange = match.exchange;
      dirty = true;
    }
    if (!stored.normalizedName) {
      const short = shortName(match.name) || match.name;
      stored.normalizedName = String(stored.type).startsWith("br-") || stored.type === "crypto"
        ? (formatOfficialName(short) || short)
        : short;
      dirty = true;
    }
    if (dirty) {
      save();
      paintStoredName(stored);
    }
  } catch {
    // Keep the name missing so a later refresh can retry.
  }
}

function resolveOfficialName(asset) {
  const key = assetKey(asset);
  const seq = (nameLookupSeq.get(key) || 0) + 1;
  nameLookupSeq.set(key, seq);
  const force = nameRefresh.delete(key) || false;
  return officialName(asset, force).then((name) => {
    if (nameLookupSeq.get(key) !== seq || !state.list) return;
    const stored = state.list.assets.find((item) => assetKey(item) === key);
    if (!stored) return;
    const isBr = String(stored.type).startsWith("br-");
    const fromApi = isBr ? formatOfficialName(name) : cleanOfficialName(name);
    const savedFallback = isTickerName(stored.symbol, stored.name)
      ? null
      : (formatOfficialName(stored.name) || cleanOfficialName(stored.name));
    const full = fromApi || savedFallback;
    if (!full) return;
    const normalized = fromApi ? (shortName(full) || full) : (formatOfficialName(shortName(full)) || full);
    if (stored.name === full && stored.normalizedName === normalized) return;
    stored.name = full;
    stored.normalizedName = normalized;
    save();
    paintStoredName(stored);
  }).catch(() => {});
}

async function scan(market, body, signal) {
  const response = await fetch(`https://scanner.tradingview.com/${market}/scan`, {
    method: "POST",
    body: JSON.stringify(body),
    signal,
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new Error("Market data is unavailable.");
  const data = await response.json();
  return data.data || [];
}

function mapRow(row) {
  const item = { tv: row.s };
  COLUMNS.forEach((key, index) => {
    item[key] = row.d[index];
  });
  return item;
}

function classifyListed(row) {
  const symbol = String(row.name || "").toUpperCase();
  if (!symbol) return null;
  const text = fold(`${symbol} ${row.description || ""}`);
  const industry = fold(row.industry);
  let type = null;
  if (row.exchange === "BMFBOVESPA") {
    if (/^[A-Z]{4}\d+F$/.test(symbol)) return null;
    const etf = text.includes("fundo de indice") || text.includes("ishares") || text.includes("classe de indice") || /(^| )etf( |$)/.test(text);
    const fii = text.includes("investimento imobili") || /(^| )fii( |$)/.test(text);
    if (etf) type = "br-etf";
    else if (fii) type = "br-fii";
    else if (row.type === "stock" || text.includes(" s.a") || text.includes(" unit")) type = "br-stock";
  } else if (US_EXCHANGES.includes(row.exchange)) {
    if (row.type === "fund") type = "us-etf";
    else if (row.type === "stock" && industry.includes("real estate investment trust")) type = "us-reit";
    else if (row.type === "stock") type = "us-stock";
  }
  if (!type) return null;
  return {
    symbol,
    name: row.description || symbol,
    type,
    exchange: row.exchange === "BMFBOVESPA" ? "B3" : row.exchange,
    currency: row.currency || (type.startsWith("br-") ? "BRL" : "USD"),
    tv: row.tv,
    coinId: null,
    price: Number.isFinite(row.close) ? row.close : null,
  };
}

async function searchCrypto(query, signal) {
  const response = await fetch(
    `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(query)}`,
    { signal, cache: "no-store", referrerPolicy: "no-referrer" }
  );
  if (!response.ok) throw new Error("Crypto search is unavailable.");
  const data = await response.json();
  return (data.coins || [])
    .filter((coin) => coin.market_cap_rank)
    .filter((coin) => !/tokenized|xstock|robinhood|bstock|ondo/i.test(coin.name || ""))
    .slice(0, 6)
    .map((coin) => ({
      symbol: String(coin.symbol || "").toUpperCase(),
      name: coin.name,
      type: "crypto",
      exchange: "Crypto",
      currency: "USD",
      tv: null,
      coinId: coin.id,
      price: null,
    }));
}

function rankScore(asset, query) {
  const target = query.toUpperCase().replace(/\s+/g, "");
  const symbol = asset.symbol.toUpperCase();
  const name = fold(asset.name);
  const foldedQuery = fold(query);
  let score = 3;
  if (symbol === target || name === foldedQuery) score = 0;
  else if (symbol.startsWith(target)) score = 1;
  else if (name.includes(foldedQuery)) score = 2;
  if (symbol.includes("/") || fold(asset.name).includes("preferred")) score += 2;
  return score;
}

async function searchMarkets(query, signal) {
  const text = query.trim();
  const upper = text.toUpperCase();
  const listed = {
    filter: [{ left: "name,description", operation: "match", right: text }],
    options: { lang: "en" },
    symbols: { query: { types: [] }, tickers: [] },
    columns: COLUMNS,
    sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
    range: [0, 40],
  };
  const jobs = [
    scan("america", listed, signal).then((rows) => rows.map(mapRow).map(classifyListed).filter(Boolean)),
    scan("brazil", listed, signal).then((rows) => rows.map(mapRow).map(classifyListed).filter(Boolean)),
    searchCrypto(text, signal),
  ];
  if (/^[A-Z][A-Z0-9.]{0,7}$/.test(upper)) {
    jobs.push(scan("america", {
      symbols: { tickers: US_EXCHANGES.map((exchange) => `${exchange}:${upper}`), query: { types: [] } },
      columns: COLUMNS,
    }, signal).then((rows) => rows.map(mapRow).map(classifyListed).filter(Boolean)));
  }
  if (/^[A-Z]{4}\d{1,2}$/.test(upper)) {
    jobs.push(scan("brazil", {
      symbols: { tickers: [`BMFBOVESPA:${upper}`], query: { types: [] } },
      columns: COLUMNS,
    }, signal).then((rows) => rows.map(mapRow).map(classifyListed).filter(Boolean)));
  }
  const settled = await Promise.allSettled(jobs);
  if (signal.aborted) return [];
  if (settled.every((item) => item.status === "rejected")) throw new Error("Search is unavailable.");
  const seen = new Set();
  const results = [];
  for (const item of settled) {
    if (item.status !== "fulfilled") continue;
    for (const asset of item.value) {
      const key = asset.coinId || asset.tv;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      results.push(asset);
    }
  }
  results.sort((a, b) => rankScore(a, text) - rankScore(b, text));
  return results.slice(0, 12);
}

async function resolveMissing(signal) {
  const missing = state.list.assets.filter((asset) => asset.type.startsWith("us-") && (!asset.tv || !asset.exchange));
  if (!missing.length) return;
  const rows = await scan("america", {
    symbols: {
      tickers: missing.flatMap((asset) => US_EXCHANGES.map((exchange) => `${exchange}:${asset.symbol}`)),
      query: { types: [] },
    },
    columns: COLUMNS,
  }, signal);
  let dirty = false;
  for (const asset of missing) {
    const matches = rows.map(mapRow).map(classifyListed).filter((item) => item && item.symbol === asset.symbol);
    matches.sort((a, b) => US_EXCHANGES.indexOf(a.exchange) - US_EXCHANGES.indexOf(b.exchange));
    if (!matches[0]) continue;
    if (!asset.tv && matches[0].tv) {
      asset.tv = matches[0].tv;
      dirty = true;
    }
    if (!asset.exchange && matches[0].exchange) {
      asset.exchange = matches[0].exchange;
      dirty = true;
    }
    if (!asset.currency && matches[0].currency) {
      asset.currency = matches[0].currency;
      dirty = true;
    }
  }
  if (dirty) save();
}

async function quoteListed(market, tickers, signal) {
  if (!tickers.length) return [];
  const rows = await scan(market, {
    symbols: { tickers, query: { types: [] } },
    columns: ["close", "currency"],
  }, signal);
  return rows.map((row) => ({ tv: row.s, price: row.d[0], currency: row.d[1] }));
}

async function quoteFx(signal) {
  const rows = await scan("forex", {
    symbols: { tickers: ["FX_IDC:USDBRL"], query: { types: [] } },
    columns: ["close"],
  }, signal);
  const fx = { USD: 1 };
  for (const row of rows) {
    if (row.s === "FX_IDC:USDBRL" && Number.isFinite(row.d[0])) fx.BRL = row.d[0];
  }
  return fx;
}

async function quoteCrypto(ids, signal) {
  if (!ids.length) return [];
  const response = await fetch(
    `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids.join(","))}&vs_currencies=usd`,
    { signal, cache: "no-store", referrerPolicy: "no-referrer" }
  );
  if (!response.ok) throw new Error("Crypto prices are unavailable.");
  const data = await response.json();
  return ids
    .filter((id) => data[id] && Number.isFinite(data[id].usd))
    .map((id) => ({ coinId: id, price: data[id].usd, currency: "USD" }));
}

async function refreshPrices() {
  if (!state.list || state.list.assets.length === 0) return;
  if (document.visibilityState === "hidden") return;
  refreshController?.abort();
  const controller = new AbortController();
  refreshController = controller;
  const seq = ++refreshSeq;
  try {
    await resolveMissing(controller.signal);
    const assets = state.list.assets;
    const us = assets.filter((asset) => asset.tv && asset.type.startsWith("us-")).map((asset) => asset.tv);
    const br = assets.filter((asset) => asset.tv && asset.type.startsWith("br-")).map((asset) => asset.tv);
    const coins = assets.filter((asset) => asset.coinId).map((asset) => asset.coinId);
    const rateIds = [...new Set(["bitcoin", ...coins])];
    const [usQuotes, brQuotes, fx, cryptoQuotes] = await Promise.all([
      quoteListed("america", us, controller.signal).catch(() => null),
      quoteListed("brazil", br, controller.signal).catch(() => null),
      quoteFx(controller.signal).catch(() => null),
      quoteCrypto(rateIds, controller.signal).catch(() => null),
    ]);
    if (controller.signal.aborted || seq !== refreshSeq) return;
    let dirty = false;
    for (const quote of [...(usQuotes || []), ...(brQuotes || [])]) {
      const asset = assets.find((item) => item.tv === quote.tv);
      if (!asset || !Number.isFinite(quote.price)) continue;
      state.quotes.set(assetKey(asset), { price: quote.price, currency: quote.currency || asset.currency });
      if (quote.currency && asset.currency !== quote.currency) {
        asset.currency = quote.currency;
        dirty = true;
      }
    }
    for (const quote of cryptoQuotes || []) {
      if (quote.coinId === "bitcoin" && Number.isFinite(quote.price) && quote.price > 0) {
        state.fx.BTC = 1 / quote.price;
      }
      const asset = assets.find((item) => item.coinId === quote.coinId);
      if (!asset) continue;
      state.quotes.set(assetKey(asset), { price: quote.price, currency: "USD" });
      asset.currency = "USD";
    }
    if (fx) state.fx = { ...state.fx, ...fx };
    const arrived = [us.length ? usQuotes : null, br.length ? brQuotes : null, cryptoQuotes, fx];
    if (arrived.some((group) => group != null)) state.updatedAt = new Date();
    if (dirty) save();
    saveQuotes();
  } catch (error) {
    if (error.name === "AbortError" || controller.signal.aborted || seq !== refreshSeq) return;
  }
  if (seq === refreshSeq) applyQuotes();
}

function ensurePolling() {
  if (pollTimer || !state.list) return;
  refreshPrices();
  pollTimer = window.setInterval(() => {
    if (document.visibilityState === "visible") refreshPrices();
  }, POLL_MS);
}

function showSearchStatus(mode) {
  searchMode = mode;
  const keys = {
    hint: "searchHint",
    min: "searchMin",
    searching: "searching",
    none: "searchNone",
    unavailable: "searchUnavailable",
  };
  searchStatus.textContent = keys[mode] ? t(keys[mode]) : "";
}

function paintResults(results) {
  latestSearch = results;
  searchResults.replaceChildren();
  if (results.length === 0) {
    showSearchStatus("none");
    return;
  }
  showSearchStatus("results");
  for (const result of results) {
    const item = el("li");
    const button = el("button", "result");
    button.type = "button";
    const added = state.list.assets.some((asset) => sameAsset(asset, result));
    button.disabled = added;
    button.append(typeBadge(result.type));
    const who = el("span", "who");
    who.append(
      el("span", "name", result.name),
      el("span", "symbol", `${result.symbol} · ${result.exchange || typeLabel(result.type)}`)
    );
    const action = el("span", "action", added ? t("added") : t("add"));
    button.append(who, action);
    button.addEventListener("click", () => {
      addAsset(result);
      button.disabled = true;
      action.textContent = t("added");
    });
    item.append(button);
    searchResults.append(item);
  }
}

async function runSearch(query) {
  state.searchAbort?.abort();
  const controller = new AbortController();
  state.searchAbort = controller;
  try {
    const results = await searchMarkets(query, controller.signal);
    if (controller.signal.aborted) return;
    paintResults(results);
  } catch (error) {
    if (error.name === "AbortError" || controller.signal.aborted) return;
    searchResults.replaceChildren();
    latestSearch = null;
    showSearchStatus("unavailable");
  }
}

function openSearch() {
  if (!state.list) return;
  searchInput.value = "";
  latestSearch = null;
  showSearchStatus("hint");
  searchResults.replaceChildren();
  dialog.showModal();
  searchInput.focus();
}

function closeSearch() {
  state.searchAbort?.abort();
  window.clearTimeout(searchTimer);
  if (dialog.open) dialog.close();
}

document.querySelector("#nav-add").addEventListener("click", openSearch);
document.querySelector("#search-close").addEventListener("click", closeSearch);
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) closeSearch();
});
dialog.addEventListener("close", () => {
  state.searchAbort?.abort();
  window.clearTimeout(searchTimer);
});

searchInput.addEventListener("input", () => {
  window.clearTimeout(searchTimer);
  const query = searchInput.value.trim();
  if (query.length < 2) {
    state.searchAbort?.abort();
    searchResults.replaceChildren();
    latestSearch = null;
    showSearchStatus(query ? "min" : "hint");
    return;
  }
  showSearchStatus("searching");
  searchResults.replaceChildren();
  searchTimer = window.setTimeout(() => runSearch(query), 350);
});

const valuesToggle = document.querySelector("#values-toggle");
const settingsToggle = document.querySelector("#settings-toggle");
const settingsOverlay = document.querySelector("#settingsOverlay");
const settingsView = document.querySelector("#settingsView");
const settingsCloseBtn = document.querySelector("#settingsCloseBtn");
const currencyMenu = document.querySelector("#currencyMenu");

function isSettingsOpen() {
  return Boolean(settingsOverlay && !settingsOverlay.hidden);
}

function updateSettingsToggleState(open) {
  settingsToggle.classList.toggle("is-active", open);
  settingsToggle.setAttribute("aria-pressed", String(open));
  settingsToggle.setAttribute("aria-expanded", String(open));
}

function applySettingsPopupSize() {
  if (!settingsView) return;
  const narrow = window.matchMedia("(max-width: 640px)").matches;
  const pad = narrow ? 32 : 48;
  const maxW = Math.max(0, window.innerWidth - pad);
  const maxH = Math.max(0, window.innerHeight - pad);
  const cardWidth = narrow ? window.innerWidth : Math.min(720, window.innerWidth);
  const cardHeight = narrow ? 1014 : 566;
  const width = Math.min(cardWidth, maxW);
  const height = Math.min(cardHeight, maxH);
  settingsView.style.width = `${width}px`;
  settingsView.style.height = `${height}px`;
  settingsView.style.maxWidth = `${width}px`;
  settingsView.style.maxHeight = `${height}px`;
}

function closeSettingsMenu(options = {}) {
  if (!isSettingsOpen()) return;
  settingsOverlay.hidden = true;
  document.body.classList.remove("settings-open");
  updateSettingsToggleState(false);
  if (options.restoreFocus !== false) settingsToggle.focus();
}

function setSettingsPanel(panel) {
  if (!SETTINGS_PANELS[panel]) return;
  state.settingsPanel = panel;
  document.querySelectorAll(".settings-menu__nav-item").forEach((item) => {
    const active = item.dataset.settingsPanel === panel;
    item.classList.toggle("is-active", active);
    item.setAttribute("aria-selected", String(active));
  });
  Object.entries(SETTINGS_PANELS).forEach(([name, id]) => {
    const section = document.querySelector(`#${id}`);
    if (section) section.hidden = name !== panel;
  });
  syncCurrency();
  syncAllocation();
}

function openSettingsMenu() {
  applySettingsPopupSize();
  settingsOverlay.hidden = false;
  document.body.classList.add("settings-open");
  updateSettingsToggleState(true);
  setSettingsPanel(state.settingsPanel);
  settingsView.focus();
  requestAnimationFrame(() => {
    if (isSettingsOpen()) applySettingsPopupSize();
  });
}

function bindMenuChoice(menu, optionSelector, applyValue) {
  if (!menu) return;
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let moved = false;
  let ignoreClick = false;
  let ignoreClickTimer = 0;

  const optionFromEvent = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const option = target?.closest(optionSelector);
    if (!option || !menu.contains(option) || option.disabled) return null;
    return option;
  };

  menu.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    tracking = true;
    moved = false;
    startX = event.clientX;
    startY = event.clientY;
  });

  menu.addEventListener("pointermove", (event) => {
    if (!tracking) return;
    if (Math.abs(event.clientX - startX) > 10 || Math.abs(event.clientY - startY) > 10) moved = true;
  });

  menu.addEventListener("pointercancel", () => {
    tracking = false;
    moved = true;
  });

  menu.addEventListener("pointerup", (event) => {
    if (!tracking || event.pointerType === "mouse") {
      tracking = false;
      return;
    }
    const wasMoved = moved;
    tracking = false;
    if (wasMoved) return;
    const option = optionFromEvent(event);
    if (!option) return;
    ignoreClick = true;
    if (ignoreClickTimer) window.clearTimeout(ignoreClickTimer);
    ignoreClickTimer = window.setTimeout(() => {
      ignoreClick = false;
      ignoreClickTimer = 0;
    }, 500);
    event.stopPropagation();
    applyValue(option);
  });

  menu.addEventListener("click", (event) => {
    if (ignoreClick) {
      ignoreClick = false;
      if (ignoreClickTimer) {
        window.clearTimeout(ignoreClickTimer);
        ignoreClickTimer = 0;
      }
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const option = optionFromEvent(event);
    if (!option) return;
    event.stopPropagation();
    applyValue(option);
  });
}

function loadValuesHidden() {
  try {
    return localStorage.getItem(VALUES_KEY) === "1";
  } catch {
    return false;
  }
}

function applyValueVisibility() {
  document.body.classList.toggle("values-hidden", state.valuesHidden);
  const hidden = state.valuesHidden;
  valuesToggle.setAttribute("aria-pressed", hidden ? "true" : "false");
  valuesToggle.setAttribute("aria-label", hidden ? t("showValues") : t("hideValues"));
  valuesToggle.title = hidden ? t("showValues") : t("hideValues");
  const total = document.querySelector("#price-note");
  if (total) total.setAttribute("aria-label", hidden ? t("totalHidden") : total.dataset.displayText || t("totalWord"));
  try {
    localStorage.setItem(VALUES_KEY, hidden ? "1" : "0");
  } catch {
    state.storageError = true;
  }
}

valuesToggle.addEventListener("click", () => {
  state.valuesHidden = !state.valuesHidden;
  applyValueVisibility();
});

function setBackupStatus(key) {
  const status = document.querySelector("#backupStatus");
  if (!status) return;
  if (!key) {
    delete status.dataset.key;
    status.textContent = "";
    return;
  }
  status.dataset.key = key;
  status.textContent = t(key);
}

function refreshBackupStatus() {
  const status = document.querySelector("#backupStatus");
  if (status && status.dataset.key) status.textContent = t(status.dataset.key);
}

function lowercaseBackupValue(value) {
  if (typeof value === "string") return value.toLowerCase();
  if (Array.isArray(value)) return value.map(lowercaseBackupValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key.toLowerCase(), lowercaseBackupValue(item)]));
  }
  return value;
}

function backupField(object, key) {
  if (!object || typeof object !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(object, key)) return object[key];
  return object[key.toLowerCase()];
}

function normalizeBackupAssetShape(asset) {
  return {
    symbol: backupField(asset, "symbol"),
    name: backupField(asset, "name"),
    type: backupField(asset, "type"),
    currency: typeof backupField(asset, "currency") === "string" ? backupField(asset, "currency").toUpperCase() : backupField(asset, "currency"),
    tv: backupField(asset, "tv"),
    coinId: backupField(asset, "coinId"),
    exchange: backupField(asset, "exchange"),
    normalizedName: backupField(asset, "normalizedName"),
    amount: backupField(asset, "amount"),
    grade: backupField(asset, "grade"),
  };
}

function backupLanguageValue(lang) {
  return String(lang || "").toLowerCase();
}

function backupLanguage(value) {
  if (typeof value !== "string") return null;
  const normalized = value.toLowerCase();
  return SUPPORTED_LANGS.find((lang) => lang.toLowerCase() === normalized) || null;
}

function backupPayload(date = new Date()) {
  const assets = (state.list ? state.list.assets : []).map((asset) => {
    const displayed = asset.normalizedName || displayName(asset) || asset.symbol;
    return {
      symbol: asset.symbol,
      name: asset.originalName || asset.name || asset.symbol,
      type: asset.type,
      currency: asset.currency || (asset.type === "crypto" ? "USD" : (String(asset.type).startsWith("br-") ? "BRL" : "USD")),
      tv: (asset.type === "crypto" ? cryptoTv(asset) : (asset.tv || null))?.toUpperCase() || null,
      coinId: asset.coinId || null,
      exchange: resolveExchange(asset),
      normalizedName: displayed,
      amount: asset.amount == null ? null : String(asset.amount),
      grade: asset.grade == null ? null : String(asset.grade),
    };
  });
  const payload = lowercaseBackupValue({
    version: 1,
    createdAt: (state.list && state.list.createdAt) || date.toISOString(),
    backedUpAt: date.toISOString(),
    currency: currentCurrency(),
    language: backupLanguageValue(getCurrentLang()),
    valuesHidden: state.valuesHidden,
    allocation: canonicalAllocation(currentAllocation()),
    assets,
  });
  const cachedAssets = state.list ? state.list.assets : [];
  payload.assets.forEach((backupAsset, index) => {
    const cached = cachedAssets[index];
    if (!cached) return;
    backupAsset.name = cached.originalName || cached.name || cached.symbol;
    backupAsset.normalizedname = cached.normalizedName || displayName(cached) || cached.symbol;
  });
  return payload;
}

function backupFileName(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `portfolio-manager-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.json`;
}

function validBackupAsset(asset) {
  if (!asset || typeof asset.symbol !== "string" || !asset.symbol.trim() || !TYPE_LABEL[asset.type]) return false;
  if (typeof asset.exchange !== "string" || !asset.exchange.trim()) return false;
  if (typeof asset.tv !== "string" || !asset.tv.trim()) return false;
  if (asset.type === "crypto" && (!asset.tv.toUpperCase().startsWith("CRYPTO:") || !asset.tv.slice(7).trim())) return false;
  if (typeof asset.name !== "string" || !asset.name.trim()) return false;
  if (typeof asset.normalizedName !== "string" || !asset.normalizedName.trim()) return false;
  if (!CURRENCIES.includes(asset.currency)) return false;
  if (!Object.prototype.hasOwnProperty.call(asset, "coinId")) return false;
  if (asset.type === "crypto") {
    if (typeof asset.coinId !== "string" || !asset.coinId.trim()) return false;
  } else if (asset.coinId != null && typeof asset.coinId !== "string") return false;
  if (asset.amount !== null && typeof asset.amount !== "string") return false;
  if (asset.grade !== null && typeof asset.grade !== "string") return false;
  return true;
}

async function exportBackup() {
  await fillMissingNames();
  const date = new Date();
  const payload = backupPayload(date);
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = backupFileName(date);
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  setBackupStatus("backupSaved");
  return payload;
}

function portfolioFromBackup(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const version = backupField(data, "version");
  const createdAt = backupField(data, "createdAt");
  const backedUpAt = backupField(data, "backedUpAt");
  const rawCurrency = backupField(data, "currency");
  const currency = typeof rawCurrency === "string" ? rawCurrency.toUpperCase() : rawCurrency;
  const allocation = backupField(data, "allocation");
  const language = backupLanguage(backupField(data, "language"));
  const valuesHidden = backupField(data, "valuesHidden");
  const rawAssets = backupField(data, "assets");
  const validDate = (value) => typeof value === "string" && value.trim() && !Number.isNaN(new Date(value.toUpperCase()).getTime());
  if (typeof version === "boolean" || version == null || version === "" || Number(version) !== 1) return null;
  if (!validDate(createdAt) || !validDate(backedUpAt)) return null;
  if (!CURRENCIES.includes(currency)) return null;
  if (allocation !== undefined) {
    if (!allocation || typeof allocation !== "object" || Array.isArray(allocation)) return null;
    if (!ALLOCATION_IDS.every((id) => Object.prototype.hasOwnProperty.call(allocation, id) && Number.isFinite(Number(allocation[id])))) return null;
  }
  if (!language || typeof valuesHidden !== "boolean") return null;
  if (!Array.isArray(rawAssets)) return null;
  if (rawAssets.some((asset) => !asset || typeof asset !== "object" || Array.isArray(asset)
    || (!Object.prototype.hasOwnProperty.call(asset, "coinId") && !Object.prototype.hasOwnProperty.call(asset, "coinid")))) return null;
  const backupAssets = rawAssets.map(normalizeBackupAssetShape);
  if (backupAssets.some((asset) => !validBackupAsset(asset))) return null;
  const assets = backupAssets.map((asset) => normalizeAsset(asset, true));
  return {
    version: 1,
    createdAt: createdAt.toUpperCase(),
    currency,
    allocation: canonicalAllocation(allocation),
    assets,
  };
}

function applyBackup(data) {
  const next = portfolioFromBackup(data);
  if (!next) return false;
  const cachedQuotes = new Map(state.quotes);
  const cachedFx = readFx(state.fx);
  refreshController?.abort();
  refreshSeq += 1;
  for (const key of nameLookupSeq.keys()) {
    nameLookupSeq.set(key, nameLookupSeq.get(key) + 1);
  }
  nameCatalogs.stocks = null;
  nameCatalogs.funds.clear();
  nameCatalogs.edgar = null;
  nameInflight.clear();
  nameRefresh.clear();
  state.quotes.clear();
  state.fx = cachedFx;
  state.updatedAt = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    state.storageError = true;
  }
  state.list = next;
  const nextAssetKeys = new Set(next.assets.map(assetKey));
  state.quotes = new Map([...cachedQuotes].filter(([key]) => nextAssetKeys.has(key)));
  state.draftCurrency = next.currency;
  state.draftAllocation = canonicalAllocation(next.allocation);
  state.brokenCache = false;
  state.valuesHidden = backupField(data, "valuesHidden");
  const nextLang = backupLanguage(backupField(data, "language"));
  save();
  saveQuotes();
  applyValueVisibility();
  setLanguage(nextLang);
  render();
  syncAllocation();
  fillMissingNames();
  if (pollTimer) refreshPrices();
  else ensurePolling();
  return true;
}

function importBackupText(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return "invalid";
  }
  if (!portfolioFromBackup(data)) return "invalid";
  if (state.list && !window.confirm(t("backupConfirm"))) return "cancelled";
  return applyBackup(data) ? "imported" : "invalid";
}

document.querySelector("#backupExport").addEventListener("click", (event) => {
  event.stopPropagation();
  exportBackup();
});

document.querySelector("#backupImport").addEventListener("click", (event) => {
  event.stopPropagation();
  const input = document.querySelector("#backupFile");
  input.value = "";
  input.click();
});

document.querySelector("#backupFile").addEventListener("change", () => {
  const input = document.querySelector("#backupFile");
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    const result = importBackupText(String(reader.result || ""));
    if (result === "imported") setBackupStatus("backupImported");
    else if (result === "cancelled") setBackupStatus("backupCancelled");
    else setBackupStatus("backupInvalid");
  });
  reader.addEventListener("error", () => setBackupStatus("backupInvalid"));
  reader.readAsText(file);
});

settingsToggle.addEventListener("click", () => {
  if (isSettingsOpen()) closeSettingsMenu();
  else openSettingsMenu();
});

document.querySelectorAll(".settings-menu__nav-item").forEach((item) => {
  item.addEventListener("click", (event) => {
    event.stopPropagation();
    if (item.disabled) return;
    setSettingsPanel(item.dataset.settingsPanel);
  });
});

document.querySelectorAll(".allocation-menu__slider").forEach((slider) => {
  slider.addEventListener("input", () => setAllocation(slider.dataset.allocation, slider.value));
});

document.querySelectorAll(".allocation-menu__option").forEach((option) => {
  const field = option.querySelector(".allocation-menu__value");
  const slider = option.querySelector(".allocation-menu__slider");
  field.dataset.allocation = slider.dataset.allocation;
  field.title = t("typePercentage");
  field.addEventListener("focus", () => {
    field.value = currentAllocation()[field.dataset.allocation].toFixed(2);
    field.select();
  });
  field.addEventListener("input", () => {
    const clean = clampAllocationText(field.value);
    if (clean === field.value) return;
    const end = field.selectionStart === field.value.length;
    const caret = field.selectionStart;
    field.value = clean;
    const pos = end ? clean.length : Math.min(caret ?? clean.length, clean.length);
    field.setSelectionRange(pos, pos);
  });
  field.addEventListener("blur", () => {
    setAllocation(field.dataset.allocation, readAllocationInput(field.value));
    field.value = formatAllocation(currentAllocation()[field.dataset.allocation]);
  });
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      field.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      field.value = formatAllocation(currentAllocation()[field.dataset.allocation]);
      field.blur();
    }
  });
});

function refreshAllocationLabels() {
  document.querySelectorAll(".allocation-menu__option").forEach((option) => {
    const field = option.querySelector(".allocation-menu__value");
    const label = option.querySelector(".notifications-menu__label")?.textContent || t("allocation");
    if (!field) return;
    field.setAttribute("aria-label", t("percentageOf", { label }));
    field.title = t("typePercentage");
  });
}

function refreshOpenSearch() {
  if (!dialog.open) return;
  if (searchMode === "results" && latestSearch) paintResults(latestSearch);
  else showSearchStatus(searchMode);
}

bindMenuChoice(currencyMenu, ".currency-menu__option", (option) => {
  setCurrency(option.getAttribute("data-currency"));
});

bindMenuChoice(document.querySelector("#langMenu"), ".lang-menu__option", (option) => {
  setLanguage(option.getAttribute("data-lang"));
});

settingsCloseBtn.addEventListener("click", (event) => {
  event.stopPropagation();
  closeSettingsMenu();
});

settingsOverlay.addEventListener("click", (event) => {
  if (event.target === settingsOverlay) closeSettingsMenu();
});

settingsView.addEventListener("click", (event) => {
  event.stopPropagation();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !isSettingsOpen() || dialog.open) return;
  event.preventDefault();
  closeSettingsMenu();
});

window.addEventListener("resize", () => {
  if (isSettingsOpen()) applySettingsPopupSize();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.list) refreshPrices();
});

document.addEventListener("pointerdown", (event) => {
  const list = document.querySelector(".assets");
  deficitPointerInList = !!(list && list.contains(event.target));
  if (!deficitSortPending || deficitPointerInList) return;
  syncPriority({ force: true });
});

document.addEventListener("focusout", (event) => {
  const pointerInList = deficitPointerInList;
  deficitPointerInList = false;
  if (!deficitSortPending) return;
  const list = document.querySelector(".assets");
  if (!list || !list.contains(event.target)) return;
  const next = event.relatedTarget;
  if (next && list.contains(next)) return;
  if (!next && pointerInList) return;
  syncPriority({ force: true });
});

document.querySelector("#view-portfolio").addEventListener("click", () => setView("list"));
document.querySelector("#view-dashboard").addEventListener("click", () => setView("dashboard"));

function scrollContentByKey(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
  const key = event.key;
  const moves = key === "ArrowDown" || key === "ArrowUp" || key === "PageDown" || key === "PageUp" || key === "Home" || key === "End" || key === " ";
  if (!moves) return;
  const target = event.target;
  if (target instanceof Element && target.closest("input, textarea, select, [contenteditable='true']")) return;
  if (key === " " && target instanceof Element && target.closest("button, a")) return;
  if (dialog.open || isSettingsOpen()) return;
  const app = document.querySelector("#app");
  if (!app) return;
  const page = Math.max(app.clientHeight - 48, 48);
  let top = 0;
  if (key === "ArrowDown") top = 48;
  else if (key === "ArrowUp") top = -48;
  else if (key === "PageDown") top = page;
  else if (key === "PageUp") top = -page;
  else if (key === " ") top = event.shiftKey ? -page : page;
  else if (key === "Home") top = -app.scrollHeight;
  else top = app.scrollHeight;
  event.preventDefault();
  app.scrollBy({ top, left: 0 });
}

document.addEventListener("keydown", scrollContentByKey);

applyStaticTranslations();
refreshAllocationLabels();
state.list = loadList();
state.valuesHidden = loadValuesHidden();
applyValueVisibility();
loadQuotes();
syncCurrency();
syncAllocation();
render();
fillMissingNames();
if (state.list) ensurePolling();
onLanguageChange(() => {
  refreshAllocationLabels();
  refreshBackupStatus();
  applyValueVisibility();
  refreshOpenSearch();
  render();
});
