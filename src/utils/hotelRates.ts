import * as XLSX from 'xlsx';
import {
  CalculatedHotelRate,
  HotelRateCard,
  ItineraryData,
  NightConfig,
  PartnerHotel,
  RoomConfig,
  StarCategory,
  VOYA_LANKA_PARTNER_HOTELS
} from '../types';

export const HOTEL_RATES_STORAGE_KEY = 'voya_lanka_hotel_rate_cards_v6';

/**
 * Normalize star category labels ("5-Star Luxury", "5-star", "5 Star", etc.)
 */
export function normalizeStarCategory(cat?: string | null): StarCategory | null {
  if (!cat) return null;
  const s = cat.toLowerCase();
  if (/(^|\D)5\s*[- ]?\s*star|5star/i.test(s)) return '5-Star';
  if (/(^|\D)4\s*[- ]?\s*star|4star/i.test(s)) return '4-Star';
  if (/(^|\D)3\s*[- ]?\s*star|3star/i.test(s)) return '3-Star';
  return null;
}

export function starCategoryToFullLabel(star: StarCategory): string {
  switch (star) {
    case '5-Star':
      return '5-Star Luxury';
    case '4-Star':
      return '4-Star Premium';
    case '3-Star':
      return '3-Star Comfort';
  }
}

/**
 * Determine the meal plan occupancy multiplier based on bed / occupancy type:
 * - Single -> 1x (BB, HB, FB)
 * - Double (DBL) / Twin -> 2x
 * - Triple -> 3x
 * - DBL + ExtraBed -> 3x (same as Triple)
 * - Family Suite -> 4x
 */
export function getMealOccupancyMultiplier(bedType?: string | null): number {
  if (!bedType) return 1;
  const lower = bedType.toLowerCase();
  // IMPORTANT: Check 'extra' and 'triple' BEFORE 'double'/'dbl' because 'DBL + ExtraBed' contains 'dbl'
  if (lower.includes('extra') || lower.includes('triple')) return 3;
  if (lower.includes('family')) return 4;
  if (lower.includes('double') || lower.includes('dbl') || lower.includes('twin')) return 2;
  if (lower.includes('single')) return 1;
  return 1;
}

/**
 * Extract destination/location from formatted hotel string like "Taj Samudra - Colombo" or "Taj Samudra, Colombo"
 */
export function extractLocationFromHotelString(hotelStr?: string | null): string {
  if (!hotelStr) return '';
  const dashParts = hotelStr.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    return dashParts[dashParts.length - 1].trim();
  }
  const commaParts = hotelStr.split(',');
  if (commaParts.length >= 2) {
    return commaParts[commaParts.length - 1].trim();
  }
  return '';
}

export function stripLocationFromHotelString(hotelStr?: string | null): string {
  if (!hotelStr) return '';
  return hotelStr.split(/\s+[-–—]\s+/)[0].trim();
}

export function formatHotelWithLocation(hotelName: string, location?: string): string {
  const cleanName = hotelName.trim();
  const cleanLoc = (location || '').trim();
  if (!cleanLoc || cleanLoc.toLowerCase() === 'excel rate card') return cleanName;
  if (cleanName.toLowerCase().includes(cleanLoc.toLowerCase())) return cleanName;
  return `${cleanName} - ${cleanLoc}`;
}

/**
 * Resolve hotel destination/location using rate card location, hotel name suffix, or Partner Hotels directory
 */
export function resolveHotelLocation(
  hotelName: string,
  rateCards: HotelRateCard[] = [],
  partnerHotels: PartnerHotel[] = VOYA_LANKA_PARTNER_HOTELS,
  cardOverride?: HotelRateCard | null
): string {
  if (cardOverride?.location?.trim()) {
    return cardOverride.location.trim();
  }

  const fromSuffix = extractLocationFromHotelString(hotelName);
  if (fromSuffix) {
    return fromSuffix;
  }

  const baseTarget = cleanKey(stripLocationFromHotelString(hotelName) || hotelName);
  if (!baseTarget) return '';

  const allPartners = partnerHotels.length ? partnerHotels : VOYA_LANKA_PARTNER_HOTELS;
  const matchedPartner = allPartners.find(p => {
    const cp = cleanKey(p.name);
    return (
      cp === baseTarget ||
      (cp.length >= 4 && baseTarget.includes(cp)) ||
      (baseTarget.length >= 4 && cp.includes(baseTarget))
    );
  });
  if (matchedPartner?.destination) {
    return matchedPartner.destination.trim();
  }

  const matchedCard = rateCards.find(c => {
    const cc = cleanKey(stripLocationFromHotelString(c.hotelName) || c.hotelName);
    return (
      Boolean(c.location?.trim()) &&
      (cc === baseTarget ||
        (cc.length >= 4 && baseTarget.includes(cc)) ||
        (baseTarget.length >= 4 && cc.includes(baseTarget)))
    );
  });

  return matchedCard?.location?.trim() || '';
}

/**
 * Robust date parser supporting DD.MM.YYYY, DD/MM/YYYY, YYYY-MM-DD
 */
export function parseDateString(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();

  // Pattern 1: DD.MM.YYYY or DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  // Pattern 2: YYYY-MM-DD or YYYY.MM.DD or YYYY/MM/DD
  const ymdMatch = trimmed.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Pattern 3: Standard JS Date
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  return null;
}

/**
 * Parses date range strings such as "01.11.2026-11.11.2026", "01/11/2026 - 11/11/2026", "2026-11-01 to 2026-11-11"
 */
export function parseDateRange(raw: string | undefined | null): {
  validFrom?: string;
  validTo?: string;
  label: string;
} | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim();
  if (!clean) return null;

  const parts = clean.split(/\s*[-–—~]\s*|\s+to\s+|\s+until\s+/i);
  if (parts.length >= 2) {
    const fromStr = parseDateString(parts[0].trim());
    const toStr = parseDateString(parts[1].trim());
    if (fromStr && toStr) {
      return {
        validFrom: fromStr,
        validTo: toStr,
        label: clean
      };
    }
  }

  const single = parseDateString(clean);
  if (single) {
    return {
      validFrom: single,
      validTo: single,
      label: clean
    };
  }

  return { label: clean };
}

// Preloaded sample rate cards
export const DEFAULT_HOTEL_RATES: HotelRateCard[] = [
  {
    id: 'rate_taj_samudra_period_1',
    hotelName: 'Taj Samudra',
    hotelCategory: '5-Star Luxury',
    location: 'Colombo',
    validFrom: '2026-11-01',
    validTo: '2026-11-11',
    validDateRangeStr: '01.11.2026-11.11.2026',
    currency: 'USD',
    updatedAt: new Date().toISOString(),
    bedRates: {
      Single: 10,
      'Double (DBL)': 15,
      'DBL + ExtraBed': 20,
      Twin: 25,
      Triple: 30,
      'Family Suite': 40
    },
    mealRates: {
      'Room Only': 0,
      'Bed & Breakfast': 1,
      'Half-Board': 50,
      'Full Board': 100
    },
    roomCategoryRates: {
      'Standard Room': 1,
      'Deluxe Room': 2,
      'Superior Room': 3,
      'Executive room': 4
    },
    roomViewRates: {
      'Garden View': 1,
      'Sea View': 50,
      'Mountain View': 3,
      'City View': 4,
      'Pool View': 5,
      'Lagoon View': 6
    }
  },
  {
    id: 'rate_taj_samudra_period_2',
    hotelName: 'Taj Samudra',
    hotelCategory: '5-Star Luxury',
    location: 'Colombo',
    validFrom: '2026-11-12',
    validTo: '2026-11-20',
    validDateRangeStr: '12.11.2026-20.11.2026',
    currency: 'USD',
    updatedAt: new Date().toISOString(),
    bedRates: {
      Single: 20,
      'Double (DBL)': 15,
      'DBL + ExtraBed': 20,
      Twin: 25,
      Triple: 30,
      'Family Suite': 40
    },
    mealRates: {
      'Room Only': 0,
      'Bed & Breakfast': 0,
      'Half-Board': 50,
      'Full Board': 100
    },
    roomCategoryRates: {
      'Standard Room': 100,
      'Deluxe Room': 150,
      'Superior Room': 200,
      'Executive room': 250
    },
    roomViewRates: {
      'Garden View': 1,
      'Sea View': 60,
      'Mountain View': 3,
      'City View': 4,
      'Pool View': 5,
      'Lagoon View': 6
    }
  },
  {
    id: 'rate_taj_samudra_period_3',
    hotelName: 'Taj Samudra',
    hotelCategory: '5-Star Luxury',
    location: 'Colombo',
    validFrom: '2027-01-01',
    validTo: '2027-01-11',
    validDateRangeStr: '01.01.2027-11.01.2027',
    currency: 'USD',
    updatedAt: new Date().toISOString(),
    bedRates: {
      Single: 10,
      'Double (DBL)': 15,
      'DBL + ExtraBed': 20,
      Twin: 25,
      Triple: 30,
      'Family Suite': 40
    },
    mealRates: {
      'Room Only': 0,
      'Bed & Breakfast': 1,
      'Half-Board': 50,
      'Full Board': 100
    },
    roomCategoryRates: {
      'Standard Room': 1,
      'Deluxe Room': 2,
      'Superior Room': 3,
      'Executive room': 4
    },
    roomViewRates: {
      'Garden View': 1,
      'Sea View': 50,
      'Mountain View': 3,
      'City View': 4,
      'Pool View': 5,
      'Lagoon View': 6
    }
  },
  {
    id: 'rate_taj_samudra_period_4',
    hotelName: 'Taj Samudra',
    hotelCategory: '5-Star Luxury',
    location: 'Colombo',
    validFrom: '2027-02-01',
    validTo: '2027-02-11',
    validDateRangeStr: '01.02.2027-11.02.2027',
    currency: 'USD',
    updatedAt: new Date().toISOString(),
    bedRates: {
      Single: 20,
      'Double (DBL)': 15,
      'DBL + ExtraBed': 20,
      Twin: 25,
      Triple: 30,
      'Family Suite': 40
    },
    mealRates: {
      'Room Only': 0,
      'Bed & Breakfast': 0,
      'Half-Board': 50,
      'Full Board': 100
    },
    roomCategoryRates: {
      'Standard Room': 100,
      'Deluxe Room': 150,
      'Superior Room': 200,
      'Executive room': 250
    },
    roomViewRates: {
      'Garden View': 1,
      'Sea View': 60,
      'Mountain View': 3,
      'City View': 4,
      'Pool View': 5,
      'Lagoon View': 6
    }
  }
];

// Helper to normalize strings for robust comparison
export function cleanKey(str: string | undefined | null): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/deluxe/g, 'delux')
    .replace(/suite/g, 'room')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Find the matching rate value from a record map using normalized matching
 */
function lookupRate(map: Record<string, number>, key: string | undefined | null): number {
  if (!map || !key) return 0;
  const targetClean = cleanKey(key);
  if (!targetClean) return 0;

  if (typeof map[key] === 'number') return map[key];

  for (const [mapKey, val] of Object.entries(map)) {
    if (cleanKey(mapKey) === targetClean) {
      return Number(val) || 0;
    }
  }

  for (const [mapKey, val] of Object.entries(map)) {
    const cleanMap = cleanKey(mapKey);
    if (
      (cleanMap.length > 3 && targetClean.includes(cleanMap)) ||
      (targetClean.length > 3 && cleanMap.includes(targetClean))
    ) {
      return Number(val) || 0;
    }
  }

  return 0;
}

/**
 * Locate the correct hotel rate card by hotel name AND matching validity date
 */
export function findMatchingHotelRateCard(
  hotelName: string,
  rateCards: HotelRateCard[],
  targetDate?: string | Date
): HotelRateCard | null {
  if (!hotelName || !rateCards.length) return null;
  const cleanTargetFull = cleanKey(hotelName);
  const cleanTargetBase = cleanKey(stripLocationFromHotelString(hotelName));
  if (!cleanTargetFull && !cleanTargetBase) return null;

  const candidates = rateCards.filter((card) => {
    const cleanCardFull = cleanKey(card.hotelName);
    const cleanCardBase = cleanKey(stripLocationFromHotelString(card.hotelName));
    return (
      cleanCardFull === cleanTargetFull ||
      (cleanTargetBase && cleanCardBase === cleanTargetBase) ||
      (cleanTargetBase.length >= 4 && cleanCardBase.includes(cleanTargetBase)) ||
      (cleanCardBase.length >= 4 && cleanTargetBase.includes(cleanCardBase)) ||
      (cleanTargetFull.length >= 4 && cleanCardFull.includes(cleanTargetFull)) ||
      (cleanCardFull.length >= 4 && cleanTargetFull.includes(cleanCardFull))
    );
  });

  if (!candidates.length) return null;

  if (targetDate) {
    let targetIso: string;
    if (typeof targetDate === 'string') {
      const parsed = parseDateString(targetDate);
      targetIso = parsed || targetDate.split('T')[0];
    } else {
      targetIso = targetDate.toISOString().split('T')[0];
    }

    const matchedByDate = candidates.find((card) => {
      if (card.validFrom && card.validTo) {
        return targetIso >= card.validFrom && targetIso <= card.validTo;
      } else if (card.validFrom) {
        return targetIso >= card.validFrom;
      } else if (card.validTo) {
        return targetIso <= card.validTo;
      }
      return false;
    });

    if (matchedByDate) {
      return matchedByDate;
    }
  }

  const fallbackNoDate = candidates.find((c) => !c.validFrom && !c.validTo);
  return fallbackNoDate || candidates[0];
}

/**
 * Calculate the total rate and price breakdown for a selected room.
 * Note: Meal supplement amounts in Excel are per person, so they are multiplied
 * by the occupancy count (Single: 1x, Double/Twin: 2x, Triple / DBL + ExtraBed: 3x).
 */
export function calculateRoomRate(
  room: Partial<RoomConfig>,
  rateCards: HotelRateCard[],
  usdRate: number = 305,
  nightDate?: string | Date
): CalculatedHotelRate {
  const emptyResult: CalculatedHotelRate = {
    hotelMatched: false,
    totalUsd: 0,
    totalLkr: 0,
    breakdown: {
      bed: { name: room.bedType || 'Not selected', rate: 0 },
      meal: { name: room.meal || 'Not selected', rate: 0, unitRate: 0, multiplier: 1 },
      category: { name: room.roomCategory || 'Not selected', rate: 0 },
      view: { name: room.roomView || 'Not selected', rate: 0 }
    }
  };

  if (!room.hotel) return emptyResult;

  const card = findMatchingHotelRateCard(room.hotel, rateCards, nightDate);
  if (!card) return emptyResult;

  const bedType = room.bedType || '';
  const mealPlan = room.meal || '';
  const roomCategory = room.roomCategory || '';
  const roomView = room.roomView || '';

  const bedRate = bedType ? lookupRate(card.bedRates, bedType) : 0;
  const unitMealRate = mealPlan ? lookupRate(card.mealRates, mealPlan) : 0;
  const mealMultiplier = getMealOccupancyMultiplier(bedType);
  const effectiveMultiplier =
    !mealPlan || cleanKey(mealPlan) === 'roomonly' || unitMealRate === 0 ? 1 : mealMultiplier;
  const mealRate =
    !mealPlan || cleanKey(mealPlan) === 'roomonly' || unitMealRate === 0
      ? 0
      : unitMealRate * effectiveMultiplier;

  const categoryRate = roomCategory ? lookupRate(card.roomCategoryRates, roomCategory) : 0;
  const viewRate = roomView ? lookupRate(card.roomViewRates, roomView) : 0;

  const isLkr = card.currency === 'LKR';
  const effectiveUsdRate = usdRate || 305;

  let totalUsd = bedRate + mealRate + categoryRate + viewRate;
  let totalLkr = 0;

  if (isLkr) {
    totalLkr = totalUsd;
    totalUsd = Math.round((totalLkr / effectiveUsdRate) * 100) / 100;
  } else {
    totalLkr = Math.round(totalUsd * effectiveUsdRate);
  }

  let formattedNightDate = '';
  if (nightDate) {
    if (typeof nightDate === 'string') {
      formattedNightDate = nightDate.split('T')[0];
    } else {
      formattedNightDate = nightDate.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    }
  }

  return {
    hotelMatched: true,
    rateCard: card,
    validDateRangeStr: card.validDateRangeStr,
    nightDateFormatted: formattedNightDate,
    totalUsd,
    totalLkr,
    breakdown: {
      bed: { name: bedType || 'Not selected', rate: bedRate },
      meal: {
        name: mealPlan || 'Not selected',
        rate: mealRate,
        unitRate: unitMealRate,
        multiplier: effectiveMultiplier
      },
      category: { name: roomCategory || 'Not selected', rate: categoryRate },
      view: { name: roomView || 'Not selected', rate: viewRate }
    }
  };
}

export interface ParseHotelRatesOptions {
  forcedCategory?: string;
  partnerHotels?: PartnerHotel[];
}

/**
 * Parse an uploaded Excel workbook (supports Matrix format with date headers as well as flat tables)
 */
export async function parseHotelRatesExcel(
  buffer: ArrayBuffer,
  options?: ParseHotelRatesOptions
): Promise<{ rateCards: HotelRateCard[]; warnings: string[] }> {
  const warnings: string[] = [];
  const workbook = XLSX.read(buffer, { type: 'array' });

  if (!workbook.SheetNames.length) {
    throw new Error('The uploaded Excel file contains no worksheets.');
  }

  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];

  const rawRows: any[][] = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: ''
  });

  // Expand merged cells so merged Hotel Name / Category / Location headers populate every covered column
  const merges = worksheet['!merges'] || [];
  for (const merge of merges) {
    const topLeftVal = rawRows[merge.s.r]?.[merge.s.c];
    if (topLeftVal !== undefined && topLeftVal !== null && String(topLeftVal).trim() !== '') {
      for (let mr = merge.s.r; mr <= merge.e.r; mr++) {
        if (!rawRows[mr]) continue;
        for (let mc = merge.s.c; mc <= merge.e.c; mc++) {
          const existingCell = rawRows[mr][mc];
          if (existingCell === undefined || existingCell === null || String(existingCell).trim() === '') {
            rawRows[mr][mc] = topLeftVal;
          }
        }
      }
    }
  }

  if (!rawRows || rawRows.length < 3) {
    throw new Error(
      'The Excel file does not have enough rows. Expected at least a Header row and rate items.'
    );
  }

  let hotelNameRowIdx = -1;
  for (let r = 0; r < Math.min(rawRows.length, 10); r++) {
    const firstCell = String(rawRows[r]?.[0] || '').toLowerCase().trim();
    if (firstCell.includes('hotel name') || firstCell === 'hotel') {
      hotelNameRowIdx = r;
      break;
    }
  }

  if (hotelNameRowIdx !== -1) {
    return parseMatrixFormat(rawRows, hotelNameRowIdx, warnings, options);
  }

  const headerRow = rawRows[0].map((c: any) => String(c).toLowerCase().trim());
  const hasHotelCol = headerRow.some((h: string) => h.includes('hotel'));
  const hasRateCol = headerRow.some(
    (h: string) => h.includes('rate') || h.includes('price') || h.includes('cost')
  );

  if (hasHotelCol && hasRateCol) {
    return parseTabularFormat(rawRows, warnings, options);
  }

  return parseMatrixFormat(rawRows, 0, warnings, options);
}

/**
 * Parse Matrix format (Column A = Category/Items, Columns B... = Hotel Rate Periods)
 */
function parseMatrixFormat(
  rows: any[][],
  hotelRowIdx: number,
  warnings: string[],
  options?: ParseHotelRatesOptions
): { rateCards: HotelRateCard[]; warnings: string[] } {
  const hotelRow = rows[hotelRowIdx];
  const totalCols = Math.max(
    ...rows.slice(0, Math.min(rows.length, 8)).map((r) => r?.length || 0),
    hotelRow.length
  );

  let validDateRowIdx = -1;
  let categoryRowIdx = -1;
  let locationRowIdx = -1;
  const headerScanLimit = Math.min(rows.length, Math.max(hotelRowIdx + 6, 7));

  for (let r = 0; r < headerScanLimit; r++) {
    if (r === hotelRowIdx) continue;
    const firstCell = String(rows[r]?.[0] || '').toLowerCase().trim();
    if (
      validDateRowIdx === -1 &&
      (firstCell.includes('valid') ||
        firstCell.includes('date') ||
        rows[r]?.slice(1).some((cell) => String(cell || '').match(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/)))
    ) {
      validDateRowIdx = r;
    }
    if (
      categoryRowIdx === -1 &&
      (firstCell.includes('hotel category') || firstCell === 'category' || firstCell.includes('star'))
    ) {
      categoryRowIdx = r;
    }
    if (
      locationRowIdx === -1 &&
      (firstCell.includes('location') || firstCell.includes('destination') || firstCell === 'city')
    ) {
      locationRowIdx = r;
    }
  }

  const hotels: {
    colIdx: number;
    name: string;
    category?: string;
    location?: string;
    validDateRangeStr?: string;
    validFrom?: string;
    validTo?: string;
  }[] = [];

  let lastHotelName = '';
  for (let c = 1; c < totalCols; c++) {
    const rawName = String(hotelRow[c] || '').trim();
    if (rawName) {
      lastHotelName = rawName;
    }

    const hasDateInCol = validDateRowIdx !== -1 && String(rows[validDateRowIdx]?.[c] || '').trim() !== '';
    const hasCatInCol = categoryRowIdx !== -1 && String(rows[categoryRowIdx]?.[c] || '').trim() !== '';
    const hasLocInCol = locationRowIdx !== -1 && String(rows[locationRowIdx]?.[c] || '').trim() !== '';
    const hasDataInCol = rows.slice(hotelRowIdx + 1).some((r) => {
      const v = r?.[c];
      return v !== undefined && v !== null && String(v).trim() !== '';
    });

    const resolvedName =
      rawName || (hasDateInCol || hasCatInCol || hasLocInCol || hasDataInCol ? lastHotelName : '');
    if (resolvedName) {
      hotels.push({ colIdx: c, name: resolvedName });
    }
  }

  if (!hotels.length) {
    throw new Error(
      'Could not find any Hotel Names in the columns. Please verify that column B, C, etc. contain hotel names.'
    );
  }

  let lastLocSeen = '';
  for (const h of hotels) {
    for (let r = 0; r < headerScanLimit; r++) {
      if (r === hotelRowIdx) continue;
      const cellVal = String(rows[r]?.[h.colIdx] || '').trim();
      const firstCell = String(rows[r]?.[0] || '').toLowerCase().trim();

      if (
        cellVal &&
        (firstCell.includes('valid') ||
          firstCell.includes('date') ||
          cellVal.match(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/))
      ) {
        const parsedRange = parseDateRange(cellVal);
        if (parsedRange && (parsedRange.validFrom || parsedRange.validTo)) {
          h.validDateRangeStr = parsedRange.label;
          h.validFrom = parsedRange.validFrom;
          h.validTo = parsedRange.validTo;
          break;
        }
      }
    }

    if (categoryRowIdx !== -1) {
      const catVal = String(rows[categoryRowIdx]?.[h.colIdx] || '').trim();
      if (catVal) {
        h.category = catVal;
      }
    }

    if (locationRowIdx !== -1) {
      const locVal = String(rows[locationRowIdx]?.[h.colIdx] || '').trim();
      if (locVal) {
        h.location = locVal;
        lastLocSeen = locVal;
      } else if (lastLocSeen) {
        h.location = lastLocSeen;
      }
    }
  }

  const rateCardsMap = new Map<number, HotelRateCard>();
  const partnerHotels = options?.partnerHotels || VOYA_LANKA_PARTNER_HOTELS;

  for (const h of hotels) {
    const cleanBaseName = stripLocationFromHotelString(h.name) || h.name;
    const inferredLocation =
      h.location ||
      resolveHotelLocation(h.name, [], partnerHotels);

    const cardId =
      'rate_' +
      cleanKey(cleanBaseName) +
      (h.validFrom ? '_' + h.validFrom : '') +
      '_' +
      Math.random().toString(36).substr(2, 5);

    const resolvedCategory = options?.forcedCategory || h.category || '';

    rateCardsMap.set(h.colIdx, {
      id: cardId,
      hotelName: cleanBaseName,
      hotelCategory: resolvedCategory,
      location: inferredLocation || undefined,
      validFrom: h.validFrom,
      validTo: h.validTo,
      validDateRangeStr: h.validDateRangeStr,
      currency: 'USD',
      updatedAt: new Date().toISOString(),
      bedRates: {},
      mealRates: {},
      roomCategoryRates: {},
      roomViewRates: {}
    });
  }

  type Section = 'occupancy' | 'meal' | 'roomCategory' | 'roomView' | 'other';
  let currentSection: Section = 'other';

  const startRow = hotelRowIdx + 1;
  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    const rawLabel = String(row[0] || '').trim();
    if (!rawLabel) continue;

    const lowerLabel = rawLabel.toLowerCase();

    if (
      lowerLabel === 'occupancy' ||
      lowerLabel === 'occupancy / bed' ||
      lowerLabel === 'occupancy/bed' ||
      lowerLabel === 'bed type' ||
      lowerLabel === 'bed types' ||
      lowerLabel.includes('occupancy')
    ) {
      currentSection = 'occupancy';
      continue;
    }
    if (
      lowerLabel === 'meal plan' ||
      lowerLabel === 'meal plans' ||
      lowerLabel === 'meals' ||
      lowerLabel === 'meal'
    ) {
      currentSection = 'meal';
      continue;
    }
    if (
      lowerLabel === 'room category' ||
      lowerLabel === 'room categories' ||
      lowerLabel === 'room type' ||
      lowerLabel === 'room types'
    ) {
      currentSection = 'roomCategory';
      continue;
    }
    if (
      lowerLabel === 'room view' ||
      lowerLabel === 'room views' ||
      lowerLabel === 'view' ||
      lowerLabel === 'views'
    ) {
      currentSection = 'roomView';
      continue;
    }
    if (
      lowerLabel === 'hotel category' ||
      lowerLabel === 'category' ||
      lowerLabel.includes('rate valid') ||
      lowerLabel.includes('valid date') ||
      lowerLabel.includes('location') ||
      lowerLabel.includes('destination') ||
      lowerLabel === 'city'
    ) {
      continue;
    }

    for (const h of hotels) {
      const card = rateCardsMap.get(h.colIdx);
      if (!card) continue;

      const rawVal = row[h.colIdx];
      let numVal = 0;
      if (rawVal !== undefined && rawVal !== null && rawVal !== '') {
        const cleanedStr = String(rawVal).replace(/[^0-9.-]/g, '');
        numVal = Number(cleanedStr) || 0;
      }

      switch (currentSection) {
        case 'occupancy':
          card.bedRates[rawLabel] = numVal;
          break;
        case 'meal':
          card.mealRates[rawLabel] = numVal;
          break;
        case 'roomCategory': {
          const cleanLabel = cleanKey(rawLabel);
          if (cleanLabel === 'seaviewroom' || cleanLabel === 'seaview') {
            if (numVal > 0 && (!card.roomViewRates['Sea View'] || card.roomViewRates['Sea View'] === 0)) {
              card.roomViewRates['Sea View'] = numVal;
            }
            break;
          }
          card.roomCategoryRates[rawLabel] = numVal;
          break;
        }
        case 'roomView':
          card.roomViewRates[rawLabel] = numVal;
          break;
        default:
          break;
      }
    }
  }

  return { rateCards: Array.from(rateCardsMap.values()), warnings };
}

/**
 * Parse Tabular format (one row per hotel option or flat table)
 */
function parseTabularFormat(
  rows: any[][],
  warnings: string[],
  options?: ParseHotelRatesOptions
): { rateCards: HotelRateCard[]; warnings: string[] } {
  const header = rows[0].map((c: any) => String(c).toLowerCase().trim());
  const hotelIdx = header.findIndex((h: string) => h.includes('hotel') && !h.includes('category'));
  const hotelCatIdx = header.findIndex((h: string) => h.includes('hotel category') || h.includes('star'));
  const locIdx = header.findIndex(
    (h: string) => h.includes('location') || h.includes('destination') || h === 'city'
  );
  const dateIdx = header.findIndex(
    (h: string) => h.includes('valid') || h.includes('date') || h.includes('period')
  );
  const bedIdx = header.findIndex((h: string) => h.includes('bed') || h.includes('occupancy'));
  const mealIdx = header.findIndex((h: string) => h.includes('meal'));
  const catIdx = header.findIndex((h: string) => h.includes('category') && !h.includes('hotel'));
  const viewIdx = header.findIndex((h: string) => h.includes('view'));
  const rateIdx = header.findIndex(
    (h: string) => h.includes('rate') || h.includes('price') || h.includes('cost')
  );

  const resolvedHotelIdx = hotelIdx !== -1 ? hotelIdx : header.findIndex((h: string) => h.includes('hotel'));
  const cardsMap = new Map<string, HotelRateCard>();
  const partnerHotels = options?.partnerHotels || VOYA_LANKA_PARTNER_HOTELS;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rawHotelName = String(row[resolvedHotelIdx] || '').trim();
    if (!rawHotelName) continue;

    const cleanBaseName = stripLocationFromHotelString(rawHotelName) || rawHotelName;
    const explicitLoc = locIdx !== -1 ? String(row[locIdx] || '').trim() : '';
    const inferredLoc = explicitLoc || resolveHotelLocation(rawHotelName, [], partnerHotels);
    const explicitCat = hotelCatIdx !== -1 ? String(row[hotelCatIdx] || '').trim() : '';

    const dateStr = dateIdx !== -1 ? String(row[dateIdx] || '').trim() : '';
    const dateParsed = parseDateRange(dateStr);

    const mapKey = `${cleanBaseName}_${dateParsed?.validFrom || 'all'}_${dateParsed?.validTo || 'all'}`;

    let card = cardsMap.get(mapKey);
    if (!card) {
      card = {
        id: 'rate_' + cleanKey(cleanBaseName) + '_' + Math.random().toString(36).substr(2, 5),
        hotelName: cleanBaseName,
        hotelCategory: options?.forcedCategory || explicitCat || '5-Star Luxury',
        location: inferredLoc || undefined,
        validFrom: dateParsed?.validFrom,
        validTo: dateParsed?.validTo,
        validDateRangeStr: dateParsed?.label,
        currency: 'USD',
        updatedAt: new Date().toISOString(),
        bedRates: {},
        mealRates: {},
        roomCategoryRates: {},
        roomViewRates: {}
      };
      cardsMap.set(mapKey, card);
    }

    const rate = Number(String(row[rateIdx] || '').replace(/[^0-9.-]/g, '')) || 0;

    if (bedIdx !== -1 && row[bedIdx]) {
      card.bedRates[String(row[bedIdx]).trim()] = rate;
    }
    if (mealIdx !== -1 && row[mealIdx]) {
      card.mealRates[String(row[mealIdx]).trim()] = rate;
    }
    if (catIdx !== -1 && row[catIdx]) {
      card.roomCategoryRates[String(row[catIdx]).trim()] = rate;
    }
    if (viewIdx !== -1 && row[viewIdx]) {
      card.roomViewRates[String(row[viewIdx]).trim()] = rate;
    }
  }

  return { rateCards: Array.from(cardsMap.values()), warnings };
}

/**
 * Generate downloadable Excel template including optional Location row for auto location matching
 */
export function generateSampleHotelRatesWorkbook(categoryLabel = '5-Star Luxury'): Uint8Array {
  const wb = XLSX.utils.book_new();

  const data = [
    ['Hotel Name', 'Taj Samudra', '', 'Taj Samudra', ''],
    ['Rate Valid date', '01.11.2026-11.11.2026', '12.11.2026-20.11.2026', '01.01.2027-11.01.2027', '01.02.2027-11.02.2027'],
    ['Hotel Category', categoryLabel, categoryLabel, categoryLabel, categoryLabel],
    ['Location', 'Colombo', 'Colombo', 'Colombo', 'Colombo'],
    ['Occupancy / Bed', '', '', '', ''],
    ['Single', 10, 20, 10, 20],
    ['Double (DBL)', 15, 15, 15, 15],
    ['DBL + ExtraBed', 20, 20, 20, 20],
    ['Twin', 25, 25, 25, 25],
    ['Triple', 30, 30, 30, 30],
    ['Family Suite', 40, 40, 40, 40],
    ['Meal Plan (Per Person)', '', '', '', ''],
    ['Room Only', 0, '', 0, ''],
    ['Bed & Breakfast', 1, '', 1, ''],
    ['Half-Board', 50, 50, 50, 50],
    ['Full Board', 100, 100, 100, 100],
    ['Room Category', '', '', '', ''],
    ['Standard Room', 1, 100, 1, 100],
    ['Deluxe Room', 2, 150, 2, 150],
    ['Superior Room', 3, 200, 3, 200],
    ['Executive room', 4, 250, 4, 250],
    ['Room View', '', '', '', ''],
    ['Garden View', 1, 1, 1, 1],
    ['Sea View', 50, 60, 50, 60],
    ['Mountain View', 3, 3, 3, 3],
    ['City View', 4, 4, 4, 4],
    ['Pool View', 5, 5, 5, 5],
    ['Lagoon View', 6, 6, 6, 6]
  ];

  const ws = XLSX.utils.aoa_to_sheet(data);

  ws['!merges'] = [
    { s: { r: 0, c: 1 }, e: { r: 0, c: 2 } },
    { s: { r: 0, c: 3 }, e: { r: 0, c: 4 } }
  ];

  ws['!cols'] = [
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 }
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Hotel Rates');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(out);
}

export function downloadSampleRatesTemplate(categoryLabel = '5-Star Luxury') {
  const buffer = generateSampleHotelRatesWorkbook(categoryLabel);
  const blob = new Blob([buffer.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const slug = categoryLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Voya_Lanka_Hotel_Rates_${slug || 'template'}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function sanitizeHotelRateCards(cards: HotelRateCard[]): HotelRateCard[] {
  return cards.map((card: HotelRateCard) => {
    let next = card;
    if (card.roomCategoryRates && 'Sea View Room' in card.roomCategoryRates) {
      const seaRate = card.roomCategoryRates['Sea View Room'];
      const newCatRates = { ...card.roomCategoryRates };
      delete newCatRates['Sea View Room'];
      const newViewRates = { ...card.roomViewRates };
      if (seaRate > 0 && (!newViewRates['Sea View'] || newViewRates['Sea View'] === 0)) {
        newViewRates['Sea View'] = seaRate;
      }
      next = {
        ...next,
        roomCategoryRates: newCatRates,
        roomViewRates: newViewRates
      };
    }
    if (!next.location && next.hotelName) {
      const inferred = resolveHotelLocation(next.hotelName, [], VOYA_LANKA_PARTNER_HOTELS);
      if (inferred) {
        next = { ...next, location: inferred };
      }
    }
    return next;
  });
}

export function loadSavedHotelRates(): HotelRateCard[] {
  try {
    const raw = localStorage.getItem(HOTEL_RATES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sanitizeHotelRateCards(parsed);
      }
    }
  } catch (err) {
    console.warn('Failed to load hotel rates from localStorage:', err);
  }
  return DEFAULT_HOTEL_RATES;
}

export function saveHotelRatesToLocal(rateCards: HotelRateCard[]) {
  try {
    localStorage.setItem(HOTEL_RATES_STORAGE_KEY, JSON.stringify(rateCards));
  } catch (err) {
    console.error('Failed to save hotel rates to localStorage:', err);
  }
}

/**
 * Detect the overall Star Category of the current quotation's hotels
 */
export function detectQuotationStarCategory(
  nights: NightConfig[],
  rateCards: HotelRateCard[] = [],
  partnerHotels: PartnerHotel[] = VOYA_LANKA_PARTNER_HOTELS
): {
  label: string;
  primaryStar: StarCategory | null;
  categoriesPresent: string[];
} {
  const starCounts: Record<StarCategory, number> = {
    '5-Star': 0,
    '4-Star': 0,
    '3-Star': 0
  };
  const rawCats = new Set<string>();

  nights.forEach((night) => {
    night.rooms.forEach((room) => {
      if (!room.hotel && !room.category) return;
      let cat = (room.category || '').trim();
      if (!cat && room.hotel) {
        const card = findMatchingHotelRateCard(room.hotel, rateCards);
        cat = card?.hotelCategory || '';
      }
      if (!cat && room.hotel) {
        const base = cleanKey(stripLocationFromHotelString(room.hotel));
        const partner = partnerHotels.find((p) => cleanKey(p.name) === base);
        cat = partner?.category || '';
      }
      if (cat) rawCats.add(cat);
      const norm = normalizeStarCategory(cat);
      if (norm) starCounts[norm] += 1;
    });
  });

  const activeStars = (Object.keys(starCounts) as StarCategory[]).filter((s) => starCounts[s] > 0);
  if (activeStars.length === 1) {
    const only = activeStars[0];
    return {
      label: starCategoryToFullLabel(only),
      primaryStar: only,
      categoriesPresent: Array.from(rawCats)
    };
  }
  if (activeStars.length > 1) {
    const sorted = [...activeStars].sort((a, b) => starCounts[b] - starCounts[a]);
    return {
      label: `Mixed (${sorted.join(' & ')})`,
      primaryStar: sorted[0],
      categoriesPresent: Array.from(rawCats)
    };
  }
  if (rawCats.size > 0) {
    return {
      label: Array.from(rawCats).join(' / '),
      primaryStar: null,
      categoriesPresent: Array.from(rawCats)
    };
  }
  return {
    label: 'Not Specified',
    primaryStar: null,
    categoriesPresent: []
  };
}

export interface CategoryVariantNightDetail {
  nightNumber: number;
  originalHotel: string;
  location: string;
  selectedHotel: string;
  selectedCategory: string;
  matchStatus:
    | 'kept_same_tier'
    | 'matched_highest_value'
    | 'partner_fallback_no_rate'
    | 'unmatched_kept_original';
  nightTotalUsd: number;
  nightTotalLkr: number;
}

export interface CategoryVariantResult {
  targetStar: StarCategory;
  targetCategoryLabel: string;
  nights: NightConfig[];
  nightDetails: CategoryVariantNightDetail[];
  matchedHotelsCount: number;
  missingLocations: string[];
  totalAccomLkr: number;
  totalAccomUsd: number;
}

function getNightDateForNumber(travelDate: string | undefined, nightNum: number): Date {
  let d0: Date;
  if (travelDate) {
    d0 = new Date(travelDate + 'T00:00:00');
    if (isNaN(d0.getTime())) d0 = new Date();
  } else {
    d0 = new Date();
  }
  const target = new Date(d0);
  target.setDate(target.getDate() + (nightNum - 1));
  return target;
}

/**
 * Given an initial quotation's nights and target star category (5-Star, 4-Star, or 3-Star):
 * - Detects each night's hotel location.
 * - If the room's existing hotel is already in targetStar, keeps it (and ensures rate sync if card exists).
 * - Otherwise picks the HIGHEST-VALUE hotel in targetStar matching that night's location from Excel rate cards
 *   (evaluating full room rate including occupancy-multiplied meal plan for that night's date).
 */
export function buildStarCategoryVariant(
  baseNights: NightConfig[],
  targetStar: StarCategory,
  rateCards: HotelRateCard[],
  partnerHotels: PartnerHotel[] = VOYA_LANKA_PARTNER_HOTELS,
  travelDate?: string,
  usdRate: number = 305
): CategoryVariantResult {
  const effectiveUsd = usdRate > 0 ? usdRate : 305;
  const targetCategoryLabel = starCategoryToFullLabel(targetStar);
  const tierCards = rateCards.filter((c) => normalizeStarCategory(c.hotelCategory) === targetStar);

  // Deduplicate distinct hotel names available in targetStar
  const tierHotelNames: string[] = [];
  const seenBaseNames = new Set<string>();
  tierCards.forEach((c) => {
    const base = stripLocationFromHotelString(c.hotelName) || c.hotelName;
    const ck = cleanKey(base);
    if (ck && !seenBaseNames.has(ck)) {
      seenBaseNames.add(ck);
      tierHotelNames.push(base);
    }
  });

  const missingLocationsSet = new Set<string>();
  const nightDetails: CategoryVariantNightDetail[] = [];

  const variantNights: NightConfig[] = baseNights.map((night, nIdx) => {
    const nightNum = night.nightNumber || nIdx + 1;
    const nightDate = getNightDateForNumber(travelDate, nightNum);

    // Primary hotel/location for this night
    const primaryRoom = night.rooms[0];
    const primaryOriginalHotel = primaryRoom?.hotel || '';
    const nightLocation = resolveHotelLocation(primaryOriginalHotel, rateCards, partnerHotels);
    const cleanNightLoc = cleanKey(nightLocation);

    // Determine whether this night already matches targetStar
    const roomStar = normalizeStarCategory(primaryRoom?.category) ||
      normalizeStarCategory(findMatchingHotelRateCard(primaryOriginalHotel, rateCards, nightDate)?.hotelCategory);

    let chosenHotelFormatted = primaryOriginalHotel;
    let chosenCategory = primaryRoom?.category || targetCategoryLabel;
    let matchStatus: CategoryVariantNightDetail['matchStatus'] = 'unmatched_kept_original';

    if (roomStar === targetStar && primaryOriginalHotel) {
      chosenHotelFormatted = formatHotelWithLocation(
        stripLocationFromHotelString(primaryOriginalHotel) || primaryOriginalHotel,
        nightLocation
      );
      chosenCategory = targetCategoryLabel;
      matchStatus = 'kept_same_tier';
    } else if (cleanNightLoc) {
      // Find all tier rate-card hotels matching this location
      const matchingCandidates = tierHotelNames.filter((candidateHotelName) => {
        const candidateCards = tierCards.filter(
          (c) => cleanKey(stripLocationFromHotelString(c.hotelName) || c.hotelName) === cleanKey(candidateHotelName)
        );
        const locStr =
          candidateCards.find((c) => c.location?.trim())?.location?.trim() ||
          resolveHotelLocation(candidateHotelName, rateCards, partnerHotels);
        const cleanCandLoc = cleanKey(locStr);
        return (
          cleanCandLoc === cleanNightLoc ||
          (cleanCandLoc.length >= 4 && cleanNightLoc.includes(cleanCandLoc)) ||
          (cleanNightLoc.length >= 4 && cleanCandLoc.includes(cleanNightLoc))
        );
      });

      if (matchingCandidates.length > 0) {
        // Pick the HIGHEST-VALUE hotel across all rooms in this night
        let bestCandidate = matchingCandidates[0];
        let bestScoreUsd = -1;

        for (const cand of matchingCandidates) {
          const candTotalUsd = night.rooms.reduce((sum, r) => {
            const calc = calculateRoomRate(
              { ...r, hotel: cand },
              tierCards,
              effectiveUsd,
              nightDate
            );
            return sum + (calc.totalUsd || 0);
          }, 0);

          if (candTotalUsd > bestScoreUsd) {
            bestScoreUsd = candTotalUsd;
            bestCandidate = cand;
          }
        }

        chosenHotelFormatted = formatHotelWithLocation(bestCandidate, nightLocation);
        chosenCategory = targetCategoryLabel;
        matchStatus = 'matched_highest_value';
      } else {
        // Fallback: check Partner Hotels directory for same location & star tier
        const fallbackPartner = partnerHotels.find((p) => {
          const pLoc = cleanKey(p.destination);
          const pStar = normalizeStarCategory(p.category);
          return (
            pStar === targetStar &&
            (pLoc === cleanNightLoc ||
              (pLoc.length >= 4 && cleanNightLoc.includes(pLoc)) ||
              (cleanNightLoc.length >= 4 && pLoc.includes(cleanNightLoc)))
          );
        });

        if (fallbackPartner) {
          chosenHotelFormatted = formatHotelWithLocation(fallbackPartner.name, fallbackPartner.destination);
          chosenCategory = targetCategoryLabel;
          matchStatus = 'partner_fallback_no_rate';
        } else {
          missingLocationsSet.add(nightLocation);
        }
      }
    }

    const updatedRooms: RoomConfig[] = night.rooms.map((room) => {
      // If a secondary room in the same night explicitly specifies a different hotel, resolve per room too
      const roomLoc = resolveHotelLocation(room.hotel || primaryOriginalHotel, rateCards, partnerHotels) || nightLocation;
      const roomTargetHotel =
        cleanKey(roomLoc) === cleanNightLoc || !room.hotel
          ? chosenHotelFormatted
          : room.hotel;

      const calc = calculateRoomRate(
        { ...room, hotel: roomTargetHotel },
        rateCards,
        effectiveUsd,
        nightDate
      );

      if (calc.hotelMatched && calc.totalUsd > 0) {
        return {
          ...room,
          hotel: roomTargetHotel,
          category: chosenCategory || calc.rateCard?.hotelCategory || targetCategoryLabel,
          costUsd: calc.totalUsd,
          cost: calc.totalLkr
        };
      }

      // If switching to another hotel without Excel rate (partner fallback), clear old higher-tier price?
      // Keep rate if unmatched_kept_original, or set 0 if switched to an unpriced fallback partner
      if (matchStatus === 'partner_fallback_no_rate') {
        return {
          ...room,
          hotel: roomTargetHotel,
          category: chosenCategory,
          costUsd: 0,
          cost: 0
        };
      }

      return {
        ...room,
        hotel: roomTargetHotel,
        category: chosenCategory
      };
    });

    const nightTotalLkr = updatedRooms.reduce((s, r) => s + (Number(r.cost) || 0), 0);
    const nightTotalUsd = updatedRooms.reduce(
      (s, r) =>
        s +
        (r.costUsd !== undefined && r.costUsd > 0
          ? r.costUsd
          : Math.round(((Number(r.cost) || 0) / effectiveUsd) * 100) / 100),
      0
    );

    nightDetails.push({
      nightNumber: nightNum,
      originalHotel: primaryOriginalHotel,
      location: nightLocation || 'Unspecified',
      selectedHotel: chosenHotelFormatted,
      selectedCategory: chosenCategory,
      matchStatus,
      nightTotalUsd: Math.round(nightTotalUsd * 100) / 100,
      nightTotalLkr: Math.round(nightTotalLkr)
    });

    return {
      ...night,
      nightNumber: nightNum,
      rooms: updatedRooms
    };
  });

  const totalAccomLkr = nightDetails.reduce((s, d) => s + d.nightTotalLkr, 0);
  const totalAccomUsd = Math.round(nightDetails.reduce((s, d) => s + d.nightTotalUsd, 0) * 100) / 100;
  const matchedHotelsCount = nightDetails.filter(
    (d) => d.matchStatus === 'matched_highest_value' || d.matchStatus === 'kept_same_tier'
  ).length;

  return {
    targetStar,
    targetCategoryLabel,
    nights: variantNights,
    nightDetails,
    matchedHotelsCount,
    missingLocations: Array.from(missingLocationsSet),
    totalAccomLkr,
    totalAccomUsd
  };
}

/**
 * Update itinerary days' overnight stays using a variant's resolved nights
 */
export function applyNightsHotelsToItinerary(
  itinerary: ItineraryData,
  variantNights: NightConfig[]
): ItineraryData {
  const days = (itinerary.days || []).map((day, idx) => {
    const isLast = idx === (itinerary.days || []).length - 1;
    if (isLast) return day;
    const nightRoom = variantNights[idx]?.rooms?.[0];
    if (!nightRoom?.hotel) return day;
    return {
      ...day,
      stay: nightRoom.hotel.replace(/\s+[-–—]\s+/, ', ')
    };
  });
  return {
    ...itinerary,
    days
  };
}
