import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Download,
  FileCheck,
  FileText,
  Layers,
  MapPin,
  Star,
  X
} from 'lucide-react';
import {
  CustomerDetails,
  GuideDetails,
  HotelRateCard,
  NightConfig,
  OtherCharge,
  PaxDetails,
  PricingBreakdown,
  PricingConfig,
  StarCategory,
  TransportDetails
} from '../types';
import { computePricing, formatLKR, formatUSD } from '../utils/calc';
import {
  buildStarCategoryVariant,
  CategoryVariantResult,
  detectQuotationStarCategory
} from '../utils/hotelRates';
import { getAllPartnerHotels } from '../utils/storage';

export interface StarCategoryOptionBundle {
  star: StarCategory;
  variant: CategoryVariantResult;
  pricingBreakdown: PricingBreakdown;
}

interface HotelCategoryOptionsModalProps {
  isOpen: boolean;
  customer: CustomerDetails;
  pax: PaxDetails;
  nights: NightConfig[];
  transport: TransportDetails;
  guide: GuideDetails;
  pricing: PricingConfig;
  others: OtherCharge[];
  rateCards: HotelRateCard[];
  onClose: () => void;
  onExportSelectedQuotations: (selected: StarCategoryOptionBundle[]) => void;
  onOpenVariantVoucher: (
    star: StarCategory,
    variantNights: NightConfig[],
    nightNumber: number
  ) => void;
  onLoadPreferredOption: (bundle: StarCategoryOptionBundle) => void;
  onOpenHotelRatesModal?: () => void;
}

const ORDERED_TIERS: StarCategory[] = ['5-Star', '4-Star', '3-Star'];

export const HotelCategoryOptionsModal: React.FC<HotelCategoryOptionsModalProps> = ({
  isOpen,
  customer,
  pax,
  nights,
  transport,
  guide,
  pricing,
  others,
  rateCards,
  onClose,
  onExportSelectedQuotations,
  onOpenVariantVoucher,
  onLoadPreferredOption,
  onOpenHotelRatesModal
}) => {
  const partnerHotels = useMemo(() => (isOpen ? getAllPartnerHotels() : []), [isOpen]);

  const currentStarSummary = useMemo(
    () => detectQuotationStarCategory(nights, rateCards, partnerHotels),
    [nights, rateCards, partnerHotels]
  );

  const optionBundles = useMemo(() => {
    const map: Record<StarCategory, StarCategoryOptionBundle> = {} as any;
    ORDERED_TIERS.forEach((star) => {
      const variant = buildStarCategoryVariant(
        nights,
        star,
        rateCards,
        partnerHotels,
        customer.travelDate,
        pricing.usdRate || 305
      );
      const breakdown = computePricing(
        pax,
        variant.nights,
        transport,
        guide,
        pricing,
        others
      );
      map[star] = { star, variant, pricingBreakdown: breakdown };
    });
    return map;
  }, [nights, rateCards, partnerHotels, customer.travelDate, pax, transport, guide, pricing, others]);

  // Default checked export options: 4-Star & 3-Star (and uncheck current primary tier unless user wants all)
  const [checkedExportTiers, setCheckedExportTiers] = useState<Record<StarCategory, boolean>>({
    '5-Star': false,
    '4-Star': true,
    '3-Star': true
  });

  const [activePreviewTier, setActivePreviewTier] = useState<StarCategory>('4-Star');

  useEffect(() => {
    if (!isOpen) return;
    const primary = currentStarSummary.primaryStar;
    if (primary === '5-Star') {
      setCheckedExportTiers({ '5-Star': false, '4-Star': true, '3-Star': true });
      setActivePreviewTier('4-Star');
    } else if (primary === '4-Star') {
      setCheckedExportTiers({ '5-Star': true, '4-Star': false, '3-Star': true });
      setActivePreviewTier('3-Star');
    } else if (primary === '3-Star') {
      setCheckedExportTiers({ '5-Star': true, '4-Star': true, '3-Star': false });
      setActivePreviewTier('5-Star');
    } else {
      setCheckedExportTiers({ '5-Star': true, '4-Star': true, '3-Star': true });
      setActivePreviewTier('5-Star');
    }
  }, [isOpen, currentStarSummary.primaryStar]);

  if (!isOpen) return null;

  const nightCount = Math.max(0, (pax.days || 1) - 1);
  const activeBundle = optionBundles[activePreviewTier];
  const tickedBundles = ORDERED_TIERS.filter((t) => checkedExportTiers[t]).map(
    (t) => optionBundles[t]
  );

  const getNightDateShort = (nightNum: number): string => {
    let d: Date;
    if (customer.travelDate) {
      d = new Date(customer.travelDate + 'T00:00:00');
      if (isNaN(d.getTime())) d = new Date();
    } else {
      d = new Date();
    }
    d.setDate(d.getDate() + (nightNum - 1));
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-6xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Layers className="w-5 h-5 text-amber-400 shrink-0" />
              <h3 className="text-sm sm:text-base font-bold text-slate-100">
                Hotel Category Options &ndash; {customer.qno || 'Draft'}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>
                Current Quotation Star Category:{' '}
                <strong className="text-amber-300">{currentStarSummary.label}</strong>
              </span>
              <span aria-hidden="true">&middot;</span>
              <span>{customer.custName || 'Valued Guest'}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="tabular-nums">
                {pax.adults} Adults
                {(pax.child12 || 0) + (pax.child5 || 0) > 0
                  ? ` + ${(pax.child12 || 0) + (pax.child5 || 0)} Children`
                  : ''}
              </span>
              <span aria-hidden="true">&middot;</span>
              <span className="tabular-nums">{nights.length} Nights</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onOpenHotelRatesModal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenHotelRatesModal();
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Manage 5/4/3-Star Excel Rates
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {nights.length === 0 ? (
            <div className="p-8 text-center bg-slate-950/70 border border-slate-800 rounded-2xl text-xs text-slate-400 space-y-2">
              <Building2 className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="font-semibold text-slate-200">
                No accommodation nights configured in the current quotation yet.
              </p>
              <p>
                Add nights and initial hotel locations in the main workspace first, then generate 5-Star, 4-Star, and 3-Star options automatically.
              </p>
            </div>
          ) : (
            <>
              {/* Top Section: 3 Category Comparison Cards + Tick Export Bar */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-300">
                    Each tier automatically selects the <b className="text-emerald-300">highest-value hotel</b> matching every night&apos;s location from your uploaded 5-Star / 4-Star / 3-Star Excel rate cards.
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onExportSelectedQuotations(tickedBundles)
                      }
                      disabled={tickedBundles.length === 0}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        Export Selected Quotation PDF{tickedBundles.length > 1 ? 's' : ''} ({tickedBundles.length})
                      </span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {ORDERED_TIERS.map((tier) => {
                    const bundle = optionBundles[tier];
                    const { variant, pricingBreakdown: pb } = bundle;
                    const isChecked = checkedExportTiers[tier];
                    const isCurrentPrimary = currentStarSummary.primaryStar === tier;
                    const isActivePreview = activePreviewTier === tier;

                    const starColor =
                      tier === '5-Star'
                        ? 'text-amber-400'
                        : tier === '4-Star'
                        ? 'text-sky-400'
                        : 'text-emerald-400';

                    return (
                      <div
                        key={tier}
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                          isActivePreview
                            ? 'bg-slate-950 border-sky-500/70'
                            : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="space-y-2.5">
                          {/* Card Header + Export Checkbox */}
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <Star className={`w-4 h-4 ${starColor} fill-current`} />
                                <h4 className="text-sm font-bold text-slate-100">
                                  {variant.targetCategoryLabel}
                                </h4>
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {isCurrentPrimary
                                  ? 'Matches current quotation category'
                                  : `Auto highest-value ${tier} hotels`}
                              </div>
                            </div>

                            <label
                              className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer select-none bg-slate-900 border border-slate-700 px-2.5 py-1 rounded-lg hover:border-sky-500/60"
                              title={`Tick to export ${tier} Quotation PDF`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) =>
                                  setCheckedExportTiers((prev) => ({
                                    ...prev,
                                    [tier]: e.target.checked
                                  }))
                                }
                                className="w-3.5 h-3.5 rounded border-slate-600 text-sky-500 bg-slate-950 cursor-pointer"
                              />
                              <span>Export Quote</span>
                            </label>
                          </div>

                          {/* Financial Totals */}
                          <div className="pt-2 border-t border-slate-800/80 space-y-1">
                            <div className="flex items-baseline justify-between">
                              <span className="text-[11px] text-slate-400">Package Total (USD)</span>
                              <span className="text-lg font-black text-teal-300 tabular-nums">
                                {formatUSD(pb.usd)}
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between">
                              <span className="text-[11px] text-slate-400">Package Total (LKR)</span>
                              <span className="text-xs font-bold text-slate-200 tabular-nums">
                                {formatLKR(pb.fin)}
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between">
                              <span className="text-[11px] text-slate-400">
                                Per Person ({pb.pax} Pax)
                              </span>
                              <span className="text-xs font-semibold text-amber-300 tabular-nums">
                                {formatUSD(pb.ppUSD)} &middot; {formatLKR(pb.ppLKR)}
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between text-[11px] text-slate-400">
                              <span>Accommodation Subtotal</span>
                              <span className="tabular-nums text-slate-300">
                                {formatUSD(variant.totalAccomUsd)} ({formatLKR(variant.totalAccomLkr)})
                              </span>
                            </div>
                          </div>

                          {/* Match Status Summary */}
                          <div className="text-[11px] pt-1">
                            {variant.missingLocations.length > 0 ? (
                              <div className="flex items-start gap-1.5 text-amber-300">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>
                                  Missing {tier} rate card for: {variant.missingLocations.join(', ')}
                                </span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-emerald-300">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {variant.matchedHotelsCount} / {nights.length} night(s) matched with {tier} rates
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Actions per Option */}
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
                          <button
                            type="button"
                            onClick={() => setActivePreviewTier(tier)}
                            className={`px-2.5 py-2 rounded-xl text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap border ${
                              isActivePreview
                                ? 'bg-sky-600 border-sky-500 text-white'
                                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            {isActivePreview ? 'Inspecting Vouchers' : 'Hotels & Vouchers'}
                          </button>

                          <button
                            type="button"
                            onClick={() => onLoadPreferredOption(bundle)}
                            className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
                            title={`Apply ${tier} hotels & pricing as your active quotation`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Load Preferred</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Section: Switchable Option Breakdown + Per-Option Reservation Vouchers */}
              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-950">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-200">
                      Reservation Vouchers &amp; Hotel Schedule:
                    </span>
                    <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                      {ORDERED_TIERS.map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => setActivePreviewTier(tier)}
                          className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                            activePreviewTier === tier
                              ? 'bg-sky-600 text-white shadow-sm'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {tier} Option
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onExportSelectedQuotations([activeBundle])}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Export {activePreviewTier} Quotation PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadPreferredOption(activeBundle)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Load {activePreviewTier} as Preferred</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] font-semibold text-slate-400">
                        <th className="px-4 py-2.5">Night &amp; Date</th>
                        <th className="px-4 py-2.5">Location</th>
                        <th className="px-4 py-2.5">Original Hotel</th>
                        <th className="px-4 py-2.5">{activePreviewTier} Selected Hotel</th>
                        <th className="px-4 py-2.5 text-right">Room Rate</th>
                        <th className="px-4 py-2.5 text-right">Reservation Voucher</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {activeBundle.variant.nightDetails.slice(0, Math.max(nightCount, activeBundle.variant.nightDetails.length)).map((detail) => {
                        const nightObj = activeBundle.variant.nights.find(
                          (n) => n.nightNumber === detail.nightNumber
                        );
                        const roomsSummary = (nightObj?.rooms || [])
                          .map((r) => [r.bedType, r.meal, r.roomCategory].filter(Boolean).join(' · '))
                          .filter(Boolean)
                          .join(' | ');

                        return (
                          <tr
                            key={detail.nightNumber}
                            className="hover:bg-slate-900/50 transition-colors"
                          >
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="font-semibold text-slate-100">
                                Night {detail.nightNumber}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {getNightDateShort(detail.nightNumber)}
                              </div>
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-sky-300 font-medium">
                                <MapPin className="w-3 h-3" />
                                {detail.location}
                              </span>
                            </td>

                            <td className="px-4 py-3 text-slate-400 max-w-[180px] truncate" title={detail.originalHotel}>
                              {detail.originalHotel || 'Not set'}
                            </td>

                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-100">
                                {detail.selectedHotel || 'Not matched'}
                              </div>
                              {roomsSummary && (
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {roomsSummary}
                                </div>
                              )}
                              {detail.matchStatus === 'partner_fallback_no_rate' && (
                                <div className="text-[10px] text-amber-300 mt-0.5">
                                  Partner directory match (no Excel rate card for {activePreviewTier} here)
                                </div>
                              )}
                              {detail.matchStatus === 'unmatched_kept_original' && (
                                <div className="text-[10px] text-amber-300 mt-0.5">
                                  No {activePreviewTier} hotel found at {detail.location} (kept original)
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                              <div className="font-bold text-amber-300">
                                {formatUSD(detail.nightTotalUsd)}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {formatLKR(detail.nightTotalLkr)}
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenVariantVoucher(
                                    activePreviewTier,
                                    activeBundle.variant.nights,
                                    detail.nightNumber
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700/70 bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                <FileCheck className="w-3.5 h-3.5" />
                                <span>Send Voucher</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
