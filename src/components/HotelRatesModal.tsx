import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Utensils,
  X
} from 'lucide-react';
import { HotelRateCard, StarCategory } from '../types';
import {
  DEFAULT_HOTEL_RATES,
  downloadSampleRatesTemplate,
  normalizeStarCategory,
  parseHotelRatesExcel,
  saveHotelRatesToLocal,
  starCategoryToFullLabel
} from '../utils/hotelRates';
import { getAllPartnerHotels } from '../utils/storage';

interface HotelRatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  rateCards: HotelRateCard[];
  onRateCardsChange: (cards: HotelRateCard[]) => Promise<void> | void;
  onApplyToNights?: () => void;
  showToast: (msg: string) => void;
}

const STAR_TIERS: {
  tier: StarCategory;
  label: string;
  fullLabel: string;
  subtitle: string;
  accentBorder: string;
  accentBg: string;
  accentText: string;
  btnClass: string;
}[] = [
  {
    tier: '5-Star',
    label: '5-Star Hotels',
    fullLabel: '5-Star Luxury',
    subtitle: 'Luxury resorts & 5-star properties',
    accentBorder: 'border-amber-500/50',
    accentBg: 'bg-amber-950/25',
    accentText: 'text-amber-300',
    btnClass: 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40'
  },
  {
    tier: '4-Star',
    label: '4-Star Hotels',
    fullLabel: '4-Star Premium',
    subtitle: 'Premium 4-star & upscale hotels',
    accentBorder: 'border-sky-500/50',
    accentBg: 'bg-sky-950/25',
    accentText: 'text-sky-300',
    btnClass: 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-500/40'
  },
  {
    tier: '3-Star',
    label: '3-Star Hotels',
    fullLabel: '3-Star Comfort',
    subtitle: 'Comfort 3-star & boutique stays',
    accentBorder: 'border-emerald-500/50',
    accentBg: 'bg-emerald-950/25',
    accentText: 'text-emerald-300',
    btnClass: 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
  }
];

export const HotelRatesModal: React.FC<HotelRatesModalProps> = ({
  isOpen,
  onClose,
  rateCards,
  onRateCardsChange,
  onApplyToNights,
  showToast
}) => {
  const [selectedHotelIndex, setSelectedHotelIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [starFilter, setStarFilter] = useState<'ALL' | StarCategory>('ALL');
  const [uploadingTier, setUploadingTier] = useState<StarCategory | 'AUTO' | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [dragOverTier, setDragOverTier] = useState<StarCategory | null>(null);

  const fileInput5Ref = useRef<HTMLInputElement>(null);
  const fileInput4Ref = useRef<HTMLInputElement>(null);
  const fileInput3Ref = useRef<HTMLInputElement>(null);

  const tierInputRefs: Record<StarCategory, React.RefObject<HTMLInputElement | null>> = {
    '5-Star': fileInput5Ref,
    '4-Star': fileInput4Ref,
    '3-Star': fileInput3Ref
  };

  const tierStats = useMemo(() => {
    const counts: Record<StarCategory, { cards: number; hotels: number }> = {
      '5-Star': { cards: 0, hotels: 0 },
      '4-Star': { cards: 0, hotels: 0 },
      '3-Star': { cards: 0, hotels: 0 }
    };
    const seenHotels: Record<StarCategory, Set<string>> = {
      '5-Star': new Set(),
      '4-Star': new Set(),
      '3-Star': new Set()
    };

    rateCards.forEach((c) => {
      const tier = normalizeStarCategory(c.hotelCategory);
      if (tier) {
        counts[tier].cards += 1;
        seenHotels[tier].add(c.hotelName.toLowerCase().trim());
      }
    });

    (['5-Star', '4-Star', '3-Star'] as StarCategory[]).forEach((t) => {
      counts[t].hotels = seenHotels[t].size;
    });
    return counts;
  }, [rateCards]);

  if (!isOpen) return null;

  const filteredHotels = rateCards.filter((card) => {
    const matchesSearch =
      card.hotelName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (card.location || '').toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (starFilter === 'ALL') return true;
    return normalizeStarCategory(card.hotelCategory) === starFilter;
  });

  const currentHotel = rateCards[selectedHotelIndex] || filteredHotels[0] || rateCards[0];

  const handleFileUploadForTier = async (file: File, tier: StarCategory) => {
    setUploadError('');
    setUploadSuccess('');
    setUploadingTier(tier);

    try {
      const buffer = await file.arrayBuffer();
      const forcedCategory = starCategoryToFullLabel(tier);
      const partnerHotels = getAllPartnerHotels();
      const { rateCards: parsedCards } = await parseHotelRatesExcel(buffer, {
        forcedCategory,
        partnerHotels
      });

      if (!parsedCards.length) {
        throw new Error(`No ${tier} hotel rates could be parsed from "${file.name}".`);
      }

      // Merge with existing cards based on hotelName + star tier + validDateRangeStr
      const cardKey = (c: HotelRateCard) =>
        `${c.hotelName.toLowerCase().trim()}__${normalizeStarCategory(c.hotelCategory) || ''}__${c.validDateRangeStr || ''}`;
      const newKeys = new Set(parsedCards.map(cardKey));
      const preservedCards = rateCards.filter((c) => !newKeys.has(cardKey(c)));
      const combined = [...parsedCards, ...preservedCards];

      saveHotelRatesToLocal(combined);
      await onRateCardsChange(combined);
      setStarFilter(tier);
      setSelectedHotelIndex(0);

      const uniqueNames = Array.from(new Set(parsedCards.map((c) => c.hotelName)));
      const msg = `Uploaded ${tier} Excel ("${file.name}"): loaded ${parsedCards.length} rate period(s) across ${uniqueNames.length} hotel(s).`;
      setUploadSuccess(msg);
      showToast(`Loaded ${uniqueNames.length} ${tier} hotel(s) from Excel!`);
    } catch (err: any) {
      console.error('Failed to parse Excel:', err);
      setUploadError(
        err?.message ||
          `Failed to parse ${tier} Excel file. Please ensure it follows the sample rate card format.`
      );
    } finally {
      setUploadingTier(null);
      const ref = tierInputRefs[tier].current;
      if (ref) ref.value = '';
    }
  };

  const handleClearTier = async (tier: StarCategory) => {
    const remaining = rateCards.filter((c) => normalizeStarCategory(c.hotelCategory) !== tier);
    saveHotelRatesToLocal(remaining);
    await onRateCardsChange(remaining);
    if (selectedHotelIndex >= remaining.length) {
      setSelectedHotelIndex(Math.max(0, remaining.length - 1));
    }
    showToast(`Cleared all ${tier} hotel rate cards.`);
  };

  const handleRestoreSample = async () => {
    saveHotelRatesToLocal(DEFAULT_HOTEL_RATES);
    await onRateCardsChange(DEFAULT_HOTEL_RATES);
    setStarFilter('ALL');
    setSelectedHotelIndex(0);
    setUploadSuccess('Restored sample hotel rates (Taj Samudra 5-Star Luxury - 4 validity periods).');
    showToast('Sample hotel rates restored & synced!');
  };

  const handleDeleteCard = async (indexToDelete: number) => {
    const target = rateCards[indexToDelete];
    const updated = rateCards.filter((_, idx) => idx !== indexToDelete);
    saveHotelRatesToLocal(updated);
    await onRateCardsChange(updated);
    if (selectedHotelIndex >= updated.length) {
      setSelectedHotelIndex(Math.max(0, updated.length - 1));
    }
    showToast(`Removed rate card for "${target.hotelName}".`);
  };

  const handleLocationUpdate = async (hotelName: string, newLocation: string) => {
    const updated = rateCards.map((c) =>
      c.hotelName.toLowerCase().trim() === hotelName.toLowerCase().trim()
        ? { ...c, location: newLocation }
        : c
    );
    saveHotelRatesToLocal(updated);
    await onRateCardsChange(updated);
  };

  const exampleDblBed =
    currentHotel?.bedRates['Double (DBL)'] ?? currentHotel?.bedRates['Single'] ?? 0;
  const exampleHbUnit = currentHotel?.mealRates['Half-Board'] ?? 0;
  const exampleHbMultiplied = exampleHbUnit * 2;
  const exampleCat = currentHotel?.roomCategoryRates['Standard Room'] ?? 0;
  const exampleView =
    currentHotel?.roomViewRates['Sea View'] ?? currentHotel?.roomViewRates['Garden View'] ?? 0;
  const exampleTotal = exampleDblBed + exampleHbMultiplied + exampleCat + exampleView;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950 flex items-center justify-between shrink-0 gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md shadow-emerald-950 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-100">
                  Hotel Rate Cards &amp; Automated Pricing
                </h3>
                <span className="text-[11px] text-slate-400">
                  &middot; {rateCards.length} Rate {rateCards.length === 1 ? 'Card' : 'Cards'} Active
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Upload separate Excel sheets for <b className="text-amber-300">5-Star</b>,{' '}
                <b className="text-sky-300">4-Star</b>, and <b className="text-emerald-300">3-Star</b>{' '}
                hotels. Meal supplements multiply automatically by occupancy (Single 1&times;, Double/Twin 2&times;, Triple / DBL+ExtraBed 3&times;).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadSampleRatesTemplate('5-Star Luxury')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800/90 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              title="Download Excel rate template"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Download Template</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Action / Notification Banners */}
        {uploadSuccess && (
          <div className="px-5 py-2.5 bg-emerald-950/60 border-b border-emerald-500/40 text-xs text-emerald-300 flex items-center justify-between gap-2 shrink-0 animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{uploadSuccess}</span>
            </div>
            <button
              onClick={() => setUploadSuccess('')}
              className="text-emerald-400 hover:text-emerald-200 text-xs font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {uploadError && (
          <div className="px-5 py-2.5 bg-rose-950/60 border-b border-rose-500/40 text-xs text-rose-300 flex items-center justify-between gap-2 shrink-0 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{uploadError}</span>
            </div>
            <button
              onClick={() => setUploadError('')}
              className="text-rose-400 hover:text-rose-200 text-xs font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* 3-Category Excel Upload Grid (5-Star, 4-Star, 3-Star) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">
                Upload Contract Excel Rate Files by Hotel Star Category (.xlsx, .xls, .csv)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadSampleRatesTemplate('5-Star Luxury')}
                  className="sm:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 text-slate-200 text-[11px] font-semibold"
                >
                  <Download className="w-3 h-3 text-emerald-400" />
                  <span>Template</span>
                </button>
                <button
                  type="button"
                  onClick={handleRestoreSample}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 text-sky-400" />
                  <span>Load Sample Rates</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {STAR_TIERS.map((cfg) => {
                const stats = tierStats[cfg.tier];
                const isUploadingThis = uploadingTier === cfg.tier;
                const isDrag = dragOverTier === cfg.tier;
                const inputRef = tierInputRefs[cfg.tier];

                return (
                  <div
                    key={cfg.tier}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverTier(cfg.tier);
                    }}
                    onDragLeave={() => setDragOverTier(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverTier(null);
                      if (e.dataTransfer.files?.[0]) {
                        handleFileUploadForTier(e.dataTransfer.files[0], cfg.tier);
                      }
                    }}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                      isDrag
                        ? `${cfg.accentBorder} ${cfg.accentBg}`
                        : `border-slate-800 bg-slate-950/70 hover:${cfg.accentBorder}`
                    }`}
                  >
                    <input
                      ref={inputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0]) {
                          handleFileUploadForTier(e.target.files[0], cfg.tier);
                        }
                      }}
                    />

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Star className={`w-4 h-4 ${cfg.accentText} fill-current`} />
                          <h4 className={`text-xs font-bold ${cfg.accentText}`}>{cfg.label}</h4>
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {stats.hotels} {stats.hotels === 1 ? 'Hotel' : 'Hotels'} / {stats.cards} Cards
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">{cfg.subtitle}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        disabled={isUploadingThis}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${cfg.btnClass}`}
                      >
                        {isUploadingThis ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Parsing...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5" />
                            <span>Upload {cfg.tier} Excel</span>
                          </>
                        )}
                      </button>

                      {stats.cards > 0 && (
                        <button
                          type="button"
                          onClick={() => handleClearTier(cfg.tier)}
                          title={`Clear all ${cfg.tier} rate cards`}
                          className="p-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-rose-950/60 hover:border-rose-700/60 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rate Card Matrix Viewer */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl overflow-hidden">
            {/* Toolbar: Star Filter + Hotel Selector Tabs + Search */}
            <div className="p-3.5 border-b border-slate-800 space-y-2.5 bg-slate-950">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                {/* Segmented Star Filter Tabs */}
                <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl w-fit">
                  {(['ALL', '5-Star', '4-Star', '3-Star'] as const).map((tab) => {
                    const count =
                      tab === 'ALL' ? rateCards.length : tierStats[tab].cards;
                    const active = starFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setStarFilter(tab);
                          const firstMatch =
                            tab === 'ALL'
                              ? 0
                              : rateCards.findIndex((c) => normalizeStarCategory(c.hotelCategory) === tab);
                          if (firstMatch !== -1) setSelectedHotelIndex(firstMatch);
                        }}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-sky-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {tab === 'ALL' ? `All (${count})` : `${tab} (${count})`}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:w-56 shrink-0">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by hotel or location..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs focus:ring-1 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider shrink-0">
                  Hotels:
                </span>
                {filteredHotels.map((card) => {
                  const actualIndex = rateCards.findIndex((c) => c.id === card.id);
                  const isSelected = actualIndex === selectedHotelIndex;
                  return (
                    <button
                      key={card.id || `${card.hotelName}-${actualIndex}`}
                      onClick={() => setSelectedHotelIndex(actualIndex)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-amber-500 text-slate-950 shadow-sm'
                          : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{card.hotelName}</span>
                      {card.location && (
                        <span
                          className={`text-[10px] font-medium ${
                            isSelected ? 'text-slate-900' : 'text-sky-400'
                          }`}
                        >
                          &middot; {card.location}
                        </span>
                      )}
                      {card.validDateRangeStr && (
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-mono ${
                            isSelected
                              ? 'bg-slate-950/25 text-slate-950 font-black'
                              : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                          }`}
                        >
                          {card.validDateRangeStr}
                        </span>
                      )}
                      {card.hotelCategory && (
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded ${
                            isSelected
                              ? 'bg-slate-950/30 text-slate-950 font-black'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {normalizeStarCategory(card.hotelCategory) || card.hotelCategory}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hotel Rates Content */}
            {currentHotel ? (
              <div className="p-5 space-y-5">
                {/* Active Hotel Summary Header */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-base font-bold text-white flex items-center gap-2">
                        <span>{currentHotel.hotelName}</span>
                        {currentHotel.hotelCategory && (
                          <span className="text-xs px-2 py-0.5 rounded-md bg-sky-950/80 border border-sky-700/60 text-sky-300 font-semibold">
                            {currentHotel.hotelCategory}
                          </span>
                        )}
                      </h4>
                      {currentHotel.validDateRangeStr && (
                        <span className="text-xs px-2.5 py-0.5 rounded-lg bg-amber-950/80 border border-amber-600/60 text-amber-300 font-semibold flex items-center gap-1.5 shadow-sm">
                          <Calendar className="w-3.5 h-3.5 text-amber-400" />
                          <span>Rate Valid: {currentHotel.validDateRangeStr}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-sky-400" />
                        <span>Location:</span>
                        <input
                          type="text"
                          value={currentHotel.location || ''}
                          onChange={(e) => handleLocationUpdate(currentHotel.hotelName, e.target.value)}
                          placeholder="e.g. Colombo, Kandy, Ella"
                          className="bg-slate-900 border border-slate-700 rounded-md px-2 py-0.5 text-xs text-slate-100 w-36 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                      <span>
                        Currency: <b className="text-amber-300">{currentHotel.currency || 'USD'}</b>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteCard(rateCards.findIndex((c) => c.id === currentHotel.id))}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-900/60 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Card</span>
                    </button>
                  </div>
                </div>

                {/* 4-Column Grid for Rate Matrix Categories */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* 1. Occupancy / Bed Types */}
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <div className="text-xs font-bold text-sky-400 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5" />
                        <span>Occupancy / Bed</span>
                      </div>
                      <span className="text-[10px] text-slate-500">Base Rate</span>
                    </div>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {Object.keys(currentHotel.bedRates).length === 0 ? (
                        <div className="text-[11px] text-slate-500 italic py-2">
                          No bed rates defined
                        </div>
                      ) : (
                        Object.entries(currentHotel.bedRates).map(([bed, rate]) => (
                          <div
                            key={bed}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-slate-950/60 border border-slate-850"
                          >
                            <span className="text-slate-300 font-medium">{bed}</span>
                            <span className="font-bold text-amber-400 tabular-nums">${rate}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* 2. Meal Plans (Per Person) */}
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                        <Utensils className="w-3.5 h-3.5" />
                        <span>Meal Plans</span>
                      </div>
                      <span className="text-[10px] text-slate-500">Per Person / Night</span>
                    </div>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {Object.keys(currentHotel.mealRates).length === 0 ? (
                        <div className="text-[11px] text-slate-500 italic py-2">
                          No meal supplements
                        </div>
                      ) : (
                        Object.entries(currentHotel.mealRates).map(([meal, rate]) => (
                          <div
                            key={meal}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-slate-950/60 border border-slate-850"
                          >
                            <span className="text-slate-300 font-medium">{meal}</span>
                            <span
                              className={`font-bold tabular-nums ${
                                rate > 0 ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              {rate > 0 ? `+$${rate}/pax` : '$0'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* 3. Room Categories */}
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <div className="text-xs font-bold text-teal-400 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Room Category</span>
                      </div>
                      <span className="text-[10px] text-slate-500">Supplement</span>
                    </div>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {Object.keys(currentHotel.roomCategoryRates).length === 0 ? (
                        <div className="text-[11px] text-slate-500 italic py-2">
                          No room categories
                        </div>
                      ) : (
                        Object.entries(currentHotel.roomCategoryRates).map(([cat, rate]) => (
                          <div
                            key={cat}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-slate-950/60 border border-slate-850"
                          >
                            <span className="text-slate-300 font-medium truncate max-w-[110px]" title={cat}>
                              {cat}
                            </span>
                            <span
                              className={`font-bold tabular-nums ${
                                rate > 0 ? 'text-teal-300' : 'text-slate-500'
                              }`}
                            >
                              {rate > 0 ? `+$${rate}` : '$0'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* 4. Room Views */}
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <div className="text-xs font-bold text-purple-400 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5" />
                        <span>Room View</span>
                      </div>
                      <span className="text-[10px] text-slate-500">Supplement</span>
                    </div>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {Object.keys(currentHotel.roomViewRates).length === 0 ? (
                        <div className="text-[11px] text-slate-500 italic py-2">
                          No room view rates
                        </div>
                      ) : (
                        Object.entries(currentHotel.roomViewRates).map(([view, rate]) => (
                          <div
                            key={view}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-slate-950/60 border border-slate-850"
                          >
                            <span className="text-slate-300 font-medium truncate max-w-[110px]" title={view}>
                              {view}
                            </span>
                            <span
                              className={`font-bold tabular-nums ${
                                rate > 0 ? 'text-purple-300' : 'text-slate-500'
                              }`}
                            >
                              {rate > 0 ? `+$${rate}` : '$0'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Calculation Demonstration Example with Meal Occupancy Multiplier */}
                <div className="p-3.5 bg-slate-900 border border-amber-500/30 rounded-xl flex items-start gap-2.5 text-xs text-slate-300">
                  <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <b className="text-amber-300 block">Automatic Price Formula (With Occupancy Meal Multiplier):</b>
                    <div className="text-[11px] text-slate-400 leading-relaxed">
                      Total Room Rate = <span className="text-sky-300">Bed Rate</span> +{' '}
                      <span className="text-amber-300">(Meal Supplement &times; Occupancy Count)</span> +{' '}
                      <span className="text-teal-300">Room Category</span> +{' '}
                      <span className="text-purple-300">Room View</span>.
                      <div className="text-slate-300 mt-1">
                        Occupancy Multiplier: <b>Single</b> = 1&times; &middot;{' '}
                        <b>Double (DBL) / Twin</b> = 2&times; &middot;{' '}
                        <b>Triple</b> = 3&times; &middot;{' '}
                        <b>DBL + ExtraBed</b> = 3&times;
                      </div>
                      <div className="mt-1">
                        Example for {currentHotel.hotelName} (Double Bed + Half-Board + Standard Room + Sea View):
                        <span className="font-bold text-white ml-1 tabular-nums">
                          ${exampleDblBed} (Bed) + (${exampleHbUnit} &times; 2 = ${exampleHbMultiplied} Meal) + $
                          {exampleCat} (Category) + ${exampleView} (View) = ${exampleTotal}/night
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs space-y-2">
                <FileSpreadsheet className="w-8 h-8 text-slate-600 mx-auto" />
                <p>No hotel rate cards match the current filter.</p>
                {rateCards.length === 0 && (
                  <button
                    type="button"
                    onClick={handleRestoreSample}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Load Sample Rates
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-400">
            Hotel rates are saved across your workspace and power automated pricing &amp; 5/4/3-Star category options.
          </div>

          <div className="flex items-center gap-2">
            {onApplyToNights && (
              <button
                type="button"
                onClick={() => {
                  onApplyToNights();
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Apply Rates to Current Tour</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
