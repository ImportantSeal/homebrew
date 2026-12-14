import { testCard, testSubcard, testDrawTwist } from './testCard.js';

const TEST_CARD_COUNT = 3;
const DRAW_TWIST_VALUES = new Set(["savior", "ditto"]);

export function getForcedDrawTwist(value = testDrawTwist) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return DRAW_TWIST_VALUES.has(normalized) ? normalized : null;
}
const TEST_PARENT_ID = "__test_card_mode_parent__";
const DEFAULT_CONFIG = Object.freeze({ testCard, testSubcard });

function isConfigured(value) {
  if (value === null || value === undefined || value === false) return false;
  if (typeof value === "string") return value.trim() !== "";
  return true;
}

function normalizeRef(value) {
  return String(value ?? "").trim().toLowerCase();
}

function matchesReference(entry, reference) {
  const ref = normalizeRef(reference);
  if (!ref) return false;

  if (typeof entry === "string") {
    return normalizeRef(entry) === ref;
  }

  if (!entry || typeof entry !== "object") return false;

  const timedName = Number.isInteger(entry.duration) ? `${entry.name} (${entry.duration} Turns)` : "";
  return normalizeRef(timedName) === ref || ["id", "name", "previousName", "label", "title", "text"].some((key) =>
    normalizeRef(entry[key]) === ref
  );
}

function getObjectParentCards(state) {
  const parents = [];

  if (state?.special) parents.push(state.special);
  if (state?.crowdChallenge) parents.push(state.crowdChallenge);
  if (Array.isArray(state?.socialCards)) {
    parents.push(...state.socialCards);
  }

  return parents.filter((card) => card && typeof card === "object");
}

function findParentAlias(state, reference) {
  const ref = normalizeRef(reference);
  if (!ref) return null;

  if (ref === "special") return state?.special ?? null;
  if (ref === "crowd") return state?.crowdChallenge ?? null;
  if (ref === "challenge" && Array.isArray(state?.socialCards)) {
    return state.socialCards.find((card) => matchesReference(card, "Challenge")) ?? null;
  }

  return null;
}

function findTopLevelCard(state, reference) {
  const alias = findParentAlias(state, reference);
  if (alias) return alias;

  const deckCards = [
    ...(Array.isArray(state?.normalDeck) ? state.normalDeck : []),
    ...(Array.isArray(state?.penaltyDeck) ? state.penaltyDeck : []),
    ...(Array.isArray(state?.itemCards) ? state.itemCards : []),
    ...getObjectParentCards(state)
  ];

  return deckCards.find((card) => matchesReference(card, reference)) ?? null;
}

function findSubcard(state, reference, preferredParent = null) {
  const parents = [];
  if (preferredParent && typeof preferredParent === "object") {
    parents.push(preferredParent);
  }
  parents.push(...getObjectParentCards(state));

  for (const parent of parents) {
    const subcategories = Array.isArray(parent?.subcategories)
      ? parent.subcategories
      : [];
    const match = subcategories.find((entry) => matchesReference(entry, reference));
    if (match) return { parent, subcard: match };
  }

  return null;
}

function looksLikeObjectSubcard(card) {
  if (!card || typeof card !== "object" || Array.isArray(card)) return false;
  if (Array.isArray(card.subcategories)) return false;
  if (card.type || card.drink || card.give || card.penaltyCall) return false;

  return Boolean(
    card.instruction ||
    card.setup ||
    card.outcomes ||
    card.note ||
    card.duration ||
    card.tool ||
    card.action ||
    card.effect ||
    card.leaderboardTopic ||
    card.statsTopic ||
    card.statsLeaderboardTopic ||
    card.itemRelated ||
    card.penalty
  );
}

function buildParentForSubcard(subcard, parent = null, category = parent?.name) {
  const parentBase = parent && typeof parent === "object"
    ? { ...parent }
    : {};

  return {
    ...parentBase,
    id: parentBase.id || TEST_PARENT_ID,
    name: parentBase.name || subcard?.name || "Test Card",
    subcategories: [subcard],
    testCardMode: true,
    testCardCategory: category
  };
}

function resolveSubcardReference(state, reference, preferredParent = null) {
  if (!isConfigured(reference)) return null;
  if (typeof reference === "object") return { parent: preferredParent, subcard: reference };
  return findSubcard(state, reference, preferredParent);
}

export function resolveTestCard(state, config = DEFAULT_CONFIG) {
  const cardConfig = config?.testCard;
  const subcardConfig = config?.testSubcard;

  if (!isConfigured(cardConfig) && !isConfigured(subcardConfig)) return null;

  if (!isConfigured(cardConfig) && isConfigured(subcardConfig)) {
    const found = resolveSubcardReference(state, subcardConfig);
    return found ? buildParentForSubcard(found.subcard, null, found.parent?.name) : null;
  }

  let resolvedCard = null;

  if (cardConfig && typeof cardConfig === "object") {
    resolvedCard = looksLikeObjectSubcard(cardConfig)
      ? buildParentForSubcard(cardConfig)
      : cardConfig;
  } else {
    resolvedCard = findTopLevelCard(state, cardConfig);
    if (!resolvedCard) {
      const found = findSubcard(state, cardConfig);
      if (found) {
        resolvedCard = buildParentForSubcard(found.subcard, found.parent);
      }
    }
  }

  if (!resolvedCard) return null;

  if (isConfigured(subcardConfig)) {
    const found = resolveSubcardReference(state, subcardConfig, resolvedCard);
    return found
      ? buildParentForSubcard(found.subcard, resolvedCard, found.parent?.name)
      : null;
  }

  return resolvedCard;
}

export function dealTestCards(state, config = DEFAULT_CONFIG) {
  if (!state || typeof state !== "object") return false;

  const isList = Array.isArray(config.testCard);
  const references = isList ? config.testCard : [config.testCard];
  const pool = references
    .map(reference => {
      const card = resolveTestCard(state, { ...config, testCard: reference });
      return isList && card?.testCardMode ? { ...card, name: card.subcategories[0].name } : card;
    })
    .filter(Boolean);
  if (pool.length === 0) return false;

  const offset = state.testCardOffset ?? 0;
  state.currentCards = Array.from({ length: TEST_CARD_COUNT }, (_, index) => pool[(offset + index) % pool.length]);
  if (pool.length > 1) state.testCardOffset = (offset + TEST_CARD_COUNT) % pool.length;
  state.dittoPending = [null, null, null];
  state.hiddenIndex = null;
  state.revealed = [true, true, true];
  state.dittoActive = [false, false, false];

  return true;
}
