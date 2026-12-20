const LANG_STORAGE_KEY = "portfolio-manager:language";
const DEFAULT_LANG = "en";
const SUPPORTED_LANGS = ["en", "pt-BR"];

const translations = {
  en: {
    pageTitle: "Portfolio",
    appName: "Portfolio",
    viewLabel: "View",
    portfolio: "Portfolio",
    dashboard: "Dashboard",
    addAsset: "Add asset",
    hideValues: "Hide values",
    showValues: "Show values",
    totalHidden: "Total hidden",
    totalWord: "Total",
    settings: "Settings",
    close: "Close",
    language: "Language",
    languageLead: "Choose the language used across the app.",
    currency: "Currency",
    currencyLead: "Choose the currency used to show values.",
    allocation: "Allocation",
    allocationLead: "Set how much of the portfolio each class should hold.",
    backup: "Backup",
    backupLead: "Keep your portfolio data safe and restore it whenever needed.",
    social: "Social links",
    searchPlaceholder: "Search stocks, REITs, ETFs, FIIs, or crypto",
    searchHint: "US and Brazilian stocks, REITs, ETFs, FIIs, and crypto.",
    searchMin: "Type at least 2 letters.",
    searching: "Searching…",
    searchNone: "No matching assets.",
    searchUnavailable: "Search is unavailable.",
    add: "Add",
    added: "Added",
    lastUpdated: "Last Updated At: {time}",
    lastUpdatedEmpty: "Last Updated At: —",
    currencyBrl: "Brazilian Real",
    currencyUsd: "US Dollar",
    currencyBtc: "Bitcoin",
    classUsStock: "US Stocks",
    classUsEtf: "US ETFs",
    classUsReit: "US REITs",
    classBrStock: "BR Stocks",
    classBrEtf: "BR ETFs",
    classBrFii: "BR FIIs",
    classCrypto: "Crypto",
    typeUsStock: "US stock",
    typeUsReit: "US REIT",
    typeUsEtf: "US ETF",
    typeBrStock: "BR stock",
    typeBrFii: "BR FII",
    typeBrEtf: "BR ETF",
    typeCrypto: "Crypto",
    percentage: "Percentage",
    typePercentage: "Type a percentage",
    percentageOf: "{label} percentage",
    allocated: "Allocated",
    allocUsStock: "US Stocks allocation",
    allocUsEtf: "US ETFs allocation",
    allocUsReit: "US REITs allocation",
    allocBrStock: "BR Stocks allocation",
    allocBrEtf: "BR ETFs allocation",
    allocBrFii: "BR FIIs allocation",
    allocCrypto: "Crypto allocation",
    exportBackup: "Export Backup",
    export: "Export",
    exportDesc: "Save a copy of your portfolio data to a file.",
    importBackup: "Import Backup",
    import: "Import",
    importDesc: "Restore your portfolio from a backup file.",
    backupSaved: "Backup saved.",
    backupImported: "Backup imported.",
    backupCancelled: "Import cancelled.",
    backupInvalid: "That file is not a portfolio backup.",
    backupConfirm: "Replace the current portfolio with this backup?",
    totalValue: "Total portfolio value",
    padLabel: "Portfolio allocation deviation",
    padInfo: "Portfolio Allocation Deviation is how far the current mix is from your class targets and grades. It is not a gain, a loss, or a signal to sell.",
    padUnavailable: "Portfolio allocation deviation unavailable. {reason}",
    padSummary: "Portfolio allocation deviation {label}. {detail}",
    padMatch: "The current mix matches the target allocation.",
    padAway: "The current mix is {label} away from the target allocation.",
    padNotReturn: "This is not a gain or a loss.",
    padUngraded: "Set a grade above 0 in every class that has a target.",
    padUnpriced: "Waiting for a price on each holding with an amount.",
    padIncomplete: "Set the class targets so they add up to 100%.",
    emptyList: "This list has no assets yet.",
    brokenCache: "The saved list could not be read. Add asset starts a new one.",
    assetCount: "Number of Assets: {count}",
    yourAssets: "My Assets",
    colAsset: "Asset",
    colPrice: "Price",
    colTotal: "Total",
    colQuantity: "Quantity",
    colGrade: "Grade",
    colDeficit: "Deficit",
    price: "Price",
    position: "Position",
    amountOf: "Amount of {symbol}",
    gradeOf: "Grade of {symbol}",
    gradeHint: "Grade from 0 to 10",
    remove: "Remove",
    removeOf: "Remove {symbol}",
    fetchingPrice: "Fetching price",
    priceUnavailable: "Price unavailable",
    rateUnavailable: "Rate unavailable",
    deficitEmpty: "Set this class above 0% in Allocation and this grade above 0.",
    deficitNone: "No allocation deficit for {symbol}",
    deficitBelow: "{amount} below its target",
    deficitAbove: "{amount} above its target",
    deficitMet: "At its target",
    deficitTopTitle: "Highest contribution priority. {detail}.",
    deficitTitle: "{detail}.",
    deficitTopLabel: "Highest contribution priority for {symbol}. {detail}.",
    deficitLabel: "Allocation deficit for {symbol}. {detail}.",
    dashClasses: "Portfolio Classes",
    dashAssets: "Portfolio Assets",
    dashBalanced: "Balanced",
    chartClassEmpty: "Add an amount to a holding or set a class target in Allocation.",
    chartAssetEmpty: "Add an amount or set a grade above 0 in a class with a target.",
    dashClassBalanced: "{label}: {current} vs {target} target (balanced)",
    dashClassAbove: "{label}: {current} vs {target} target ({diff} above target)",
    dashClassBelow: "{label}: {current} vs {target} target ({diff} below target)",
  },
  "pt-BR": {
    pageTitle: "Carteira",
    appName: "Carteira",
    viewLabel: "Visão",
    portfolio: "Carteira",
    dashboard: "Painel",
    addAsset: "Adicionar ativo",
    hideValues: "Ocultar valores",
    showValues: "Mostrar valores",
    totalHidden: "Total oculto",
    totalWord: "Total",
    settings: "Configurações",
    close: "Fechar",
    language: "Idioma",
    languageLead: "Escolha o idioma usado no aplicativo.",
    currency: "Moeda",
    currencyLead: "Escolha a moeda usada para mostrar os valores.",
    allocation: "Alocação",
    allocationLead: "Defina quanto da carteira cada classe deve ter.",
    backup: "Backup",
    backupLead: "Mantenha os dados da carteira seguros e restaure quando precisar.",
    social: "Redes sociais",
    searchPlaceholder: "Busque ações, REITs, ETFs, FIIs ou cripto",
    searchHint: "Ações, REITs, ETFs e FIIs dos EUA e do Brasil, e cripto.",
    searchMin: "Digite pelo menos 2 letras.",
    searching: "Buscando…",
    searchNone: "Nenhum ativo encontrado.",
    searchUnavailable: "A busca está indisponível.",
    add: "Adicionar",
    added: "Adicionado",
    lastUpdated: "Atualizado em: {time}",
    lastUpdatedEmpty: "Atualizado em: —",
    currencyBrl: "Real brasileiro",
    currencyUsd: "Dólar americano",
    currencyBtc: "Bitcoin",
    classUsStock: "Ações EUA",
    classUsEtf: "ETFs EUA",
    classUsReit: "REITs EUA",
    classBrStock: "Ações BR",
    classBrEtf: "ETFs BR",
    classBrFii: "FIIs",
    classCrypto: "Cripto",
    typeUsStock: "Ação EUA",
    typeUsReit: "REIT EUA",
    typeUsEtf: "ETF EUA",
    typeBrStock: "Ação BR",
    typeBrFii: "FII",
    typeBrEtf: "ETF BR",
    typeCrypto: "Cripto",
    percentage: "Porcentagem",
    typePercentage: "Digite uma porcentagem",
    percentageOf: "Porcentagem de {label}",
    allocated: "Alocado",
    allocUsStock: "Alocação de ações EUA",
    allocUsEtf: "Alocação de ETFs EUA",
    allocUsReit: "Alocação de REITs EUA",
    allocBrStock: "Alocação de ações BR",
    allocBrEtf: "Alocação de ETFs BR",
    allocBrFii: "Alocação de FIIs",
    allocCrypto: "Alocação de cripto",
    exportBackup: "Exportar backup",
    export: "Exportar",
    exportDesc: "Salva uma cópia dos dados da carteira em um arquivo.",
    importBackup: "Importar backup",
    import: "Importar",
    importDesc: "Restaura a carteira a partir de um arquivo de backup.",
    backupSaved: "Backup salvo.",
    backupImported: "Backup importado.",
    backupCancelled: "Importação cancelada.",
    backupInvalid: "Esse arquivo não é um backup da carteira.",
    backupConfirm: "Substituir a carteira atual por este backup?",
    totalValue: "Valor total da carteira",
    padLabel: "Desvio da alocação",
    padInfo: "O desvio da alocação mostra o quanto a mistura atual se afasta das metas de classe e das notas. Não é um ganho, uma perda nem um sinal para vender.",
    padUnavailable: "Desvio da alocação indisponível. {reason}",
    padSummary: "Desvio da alocação {label}. {detail}",
    padMatch: "A mistura atual está na meta.",
    padAway: "A mistura atual está a {label} da meta.",
    padNotReturn: "Isso não é um ganho nem uma perda.",
    padUngraded: "Defina uma nota acima de 0 em toda classe que tenha meta.",
    padUnpriced: "Aguardando o preço de cada ativo com quantidade.",
    padIncomplete: "Ajuste as metas de classe para somarem 100%.",
    emptyList: "Esta lista ainda não tem ativos.",
    brokenCache: "Não foi possível ler a lista salva. Adicionar ativo começa uma nova.",
    assetCount: "Número de ativos: {count}",
    yourAssets: "Meus ativos",
    colAsset: "Ativo",
    colPrice: "Preço",
    colTotal: "Total",
    colQuantity: "Quantidade",
    colGrade: "Nota",
    colDeficit: "Déficit",
    price: "Preço",
    position: "Posição",
    amountOf: "Quantidade de {symbol}",
    gradeOf: "Nota de {symbol}",
    gradeHint: "Nota de 0 a 10",
    remove: "Remover",
    removeOf: "Remover {symbol}",
    fetchingPrice: "Buscando preço",
    priceUnavailable: "Preço indisponível",
    rateUnavailable: "Câmbio indisponível",
    deficitEmpty: "Defina esta classe acima de 0% em Alocação e esta nota acima de 0.",
    deficitNone: "Sem déficit de alocação para {symbol}",
    deficitBelow: "{amount} abaixo da meta",
    deficitAbove: "{amount} acima da meta",
    deficitMet: "Na meta",
    deficitTopTitle: "Maior prioridade de aporte. {detail}.",
    deficitTitle: "{detail}.",
    deficitTopLabel: "Maior prioridade de aporte de {symbol}. {detail}.",
    deficitLabel: "Déficit de alocação de {symbol}. {detail}.",
    dashClasses: "Classes da carteira",
    dashAssets: "Ativos da carteira",
    dashBalanced: "Equilibrado",
    chartClassEmpty: "Informe a quantidade de um ativo ou defina uma meta em Alocação.",
    chartAssetEmpty: "Informe uma quantidade ou defina uma nota acima de 0 em uma classe com meta.",
    dashClassBalanced: "{label}: {current} de {target} da meta (equilibrado)",
    dashClassAbove: "{label}: {current} de {target} da meta ({diff} acima da meta)",
    dashClassBelow: "{label}: {current} de {target} da meta ({diff} abaixo da meta)",
  },
};

let currentLang = DEFAULT_LANG;
const languageChangeListeners = [];

function t(key, vars = {}) {
  const table = translations[currentLang] || translations[DEFAULT_LANG];
  let text = table[key] ?? translations[DEFAULT_LANG][key] ?? key;
  for (const [name, value] of Object.entries(vars)) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

function getCurrentLang() {
  return currentLang;
}

function loadLanguagePreference() {
  try {
    const stored = localStorage.getItem(LANG_STORAGE_KEY);
    if (stored && translations[stored]) currentLang = stored;
  } catch {
    currentLang = DEFAULT_LANG;
  }
}

function saveLanguagePreference(lang) {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    /* The page still switches for this visit. */
  }
}

function applyStaticTranslations() {
  document.documentElement.lang = currentLang;
  document.title = t("pageTitle");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const attr = el.getAttribute("data-i18n-attr");
    if (attr) {
      el.setAttribute(attr, t(key));
      return;
    }
    el.textContent = t(key);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.getAttribute("data-i18n-placeholder"));
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.title = t(el.getAttribute("data-i18n-title"));
  });
  updateLanguageUi();
}

function updateLanguageUi() {
  const flag = document.querySelector("#settingsLangFlag");
  if (flag) {
    SUPPORTED_LANGS.forEach((lang) => flag.classList.remove(`settings-menu__flag--${lang}`));
    if (SUPPORTED_LANGS.includes(currentLang)) flag.classList.add(`settings-menu__flag--${currentLang}`);
  }
  document.querySelectorAll(".lang-menu__option").forEach((option) => {
    const selected = option.getAttribute("data-lang") === currentLang;
    option.disabled = false;
    option.classList.toggle("is-selected", selected);
    option.setAttribute("aria-checked", String(selected));
  });
}

function setLanguage(lang) {
  if (!translations[lang] || lang === currentLang) return;
  currentLang = lang;
  saveLanguagePreference(lang);
  applyStaticTranslations();
  languageChangeListeners.forEach((listener) => listener(lang));
}

function onLanguageChange(listener) {
  languageChangeListeners.push(listener);
}

loadLanguagePreference();
