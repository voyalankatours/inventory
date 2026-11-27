import React, { useState } from 'react';
import {
  CheckSquare,
  Download,
  FileText,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  RotateCcw,
  Route,
  Save,
  Square,
  Star,
  Upload,
  X
} from 'lucide-react';
import {
  CustomerDetails,
  ItineraryData,
  ItineraryDay,
  NightConfig,
  PaxDetails,
  StarCategory
} from '../types';
import {
  compressUploadedDayPhoto,
  DESTINATION_PHOTO_PRESETS,
  matchPresetForDay,
  resolveDayPhotoUrl
} from '../utils/itineraryImages';

export type ItineraryExportSelection = 'CURRENT' | StarCategory;

interface ItineraryModalProps {
  isOpen: boolean;
  itinerary: ItineraryData;
  customer: CustomerDetails;
  pax: PaxDetails;
  nights: NightConfig[];
  onClose: () => void;
  onItineraryChange: (itinerary: ItineraryData) => void;
  onRefreshOvernightStays: () => void;
  onSaveWithQuotation: () => void;
  onExportItineraryPDF: (selections: ItineraryExportSelection[]) => void;
}

export const ItineraryModal: React.FC<ItineraryModalProps> = ({
  isOpen,
  itinerary,
  customer,
  pax,
  onClose,
  onItineraryChange,
  onRefreshOvernightStays,
  onSaveWithQuotation,
  onExportItineraryPDF
}) => {
  const [isExportPromptOpen, setIsExportPromptOpen] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<{
    '5-Star': boolean;
    '4-Star': boolean;
    '3-Star': boolean;
    CURRENT: boolean;
  }>({
    '5-Star': true,
    '4-Star': false,
    '3-Star': false,
    CURRENT: false
  });

  if (!isOpen) return null;

  const daysCount = pax.days || 1;
  const nightsCount = Math.max(0, daysCount - 1);

  const allThreeChecked =
    selectedCategories['5-Star'] &&
    selectedCategories['4-Star'] &&
    selectedCategories['3-Star'];

  const activeSelections: ItineraryExportSelection[] = (
    ['5-Star', '4-Star', '3-Star', 'CURRENT'] as ItineraryExportSelection[]
  ).filter((k) => selectedCategories[k]);

  const getDayDateStr = (dayNum: number): string | null => {
    if (!customer.travelDate) return null;
    const d0 = new Date(customer.travelDate + 'T00:00:00');
    if (isNaN(d0.getTime())) return null;
    d0.setDate(d0.getDate() + dayNum - 1);
    return d0.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  const handleDayUpdate = (index: number, fields: Partial<ItineraryDay>) => {
    const updatedDays = [...itinerary.days];
    updatedDays[index] = { ...updatedDays[index], ...fields };
    onItineraryChange({ ...itinerary, days: updatedDays });
  };

  const handleDayPhotoUpload = async (index: number, file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await compressUploadedDayPhoto(file);
      handleDayUpdate(index, { photoUrl: dataUrl });
    } catch (err) {
      console.warn('Could not process uploaded day photo:', err);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-start justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-4xl my-6 overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex flex-wrap justify-between items-center bg-slate-950 gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Route className="w-5 h-5 text-sky-400" />
              <b className="text-slate-100 text-sm">Tour Itinerary Builder</b>
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              {daysCount} Days / {nightsCount} Nights &middot; {customer.qno || 'Draft'}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={onRefreshOvernightStays}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              title="Refresh overnight hotels from accommodation cards"
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
              <span>Refresh Overnight Stays</span>
            </button>

            <button
              onClick={onSaveWithQuotation}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save with Quotation</span>
            </button>

            <button
              onClick={() => setIsExportPromptOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-600 text-white transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export Itinerary PDF</span>
            </button>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-100 p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Customer & Traveler Summary Card */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-400">
              <span>Customer &amp; Traveler Details (Included in Itinerary Output)</span>
              <span className="text-[11px] text-slate-400 font-normal">
                Arrival: <strong className="text-slate-200">{customer.travelDate || 'Flexible'}</strong>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-xs text-slate-300">
              <div>
                <span className="text-[10px] text-slate-500 block">Customer Name</span>
                <span className="font-medium text-slate-100">{customer.custName || 'Valued Guest'}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Country / Nationality</span>
                <span className="font-medium text-slate-200">
                  {[customer.custCountry, customer.custNationality].filter(Boolean).join(' / ') || 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Contact</span>
                <span className="font-medium text-slate-200">{customer.custPhone || customer.custEmail || 'N/A'}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Travelers</span>
                <span className="font-medium text-amber-400">
                  {pax.adults} Adults{(pax.child12 || 0) + (pax.child5 || 0) > 0 ? `, ${(pax.child12 || 0) + (pax.child5 || 0)} Children` : ''}
                </span>
              </div>
            </div>
            {customer.custNotes && (
              <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-900">
                Special Remarks: <span className="text-slate-200">{customer.custNotes}</span>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Tour dates automatically calculate from the <b>Travel Arrival Date</b> and number of days. Location photos are <b>auto-matched</b> from Sri Lanka destination photos by default, and you can choose another preset or upload your own photo on any day below.
          </p>

          {/* Greeting */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Client Greeting Message
            </label>
            <textarea
              rows={3}
              value={itinerary.greeting}
              onChange={e => onItineraryChange({ ...itinerary, greeting: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-100 focus:outline-none focus:border-sky-500 leading-relaxed"
            />
          </div>

          {/* Days */}
          <div className="space-y-4 pt-1">
            {itinerary.days.map((day, idx) => {
              const dateStr = getDayDateStr(idx + 1);
              const isLastDay = idx === itinerary.days.length - 1;
              const matchedPreset = matchPresetForDay(day, idx, itinerary.days.length);
              const activePhotoSrc = resolveDayPhotoUrl(day, idx, itinerary.days.length);
              const isCustomUpload = Boolean(day.photoUrl);

              return (
                <div
                  key={idx}
                  className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                      <span className="w-6 h-6 rounded-full bg-sky-700 text-white flex items-center justify-center font-bold text-xs">
                        {idx + 1}
                      </span>
                      <span>DAY {String(idx + 1).padStart(2, '0')}</span>
                      {dateStr && (
                        <span className="text-slate-400 font-normal">
                          - {dateStr.toUpperCase()}
                        </span>
                      )}
                    </div>

                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                      {isCustomUpload
                        ? 'Custom Uploaded Photo'
                        : day.photoPresetId
                        ? `Preset: ${matchedPreset.label}`
                        : `Auto Photo: ${matchedPreset.label}`}
                    </span>
                  </div>

                  {/* Location Photo + Day Title Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-[168px_1fr] gap-3.5 items-start">
                    {/* Photo Preview & Upload/Preset Controls */}
                    <div className="space-y-2">
                      <div className="relative rounded-lg overflow-hidden border border-slate-700/80 bg-slate-900 aspect-[4/3]">
                        <img
                          src={activePhotoSrc}
                          alt={`Day ${idx + 1} location`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <label className="flex-1 flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer">
                            <Upload className="w-3 h-3 text-sky-400" />
                            <span>{isCustomUpload ? 'Replace' : 'Upload Photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={e => {
                                handleDayPhotoUpload(idx, e.target.files?.[0]);
                                e.target.value = '';
                              }}
                            />
                          </label>

                          {(isCustomUpload || day.photoPresetId) && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDayUpdate(idx, { photoUrl: undefined, photoPresetId: undefined })
                              }
                              title="Reset to auto-matched photo"
                              className="p-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {!isCustomUpload && (
                          <div className="flex items-center gap-1">
                            <ImageIcon className="w-3 h-3 text-slate-500 shrink-0" />
                            <select
                              value={day.photoPresetId || ''}
                              onChange={e =>
                                handleDayUpdate(idx, {
                                  photoPresetId: e.target.value || undefined
                                })
                              }
                              className="w-full bg-slate-900 border border-slate-800 rounded-md px-1.5 py-1 text-[10px] text-slate-300 focus:outline-none focus:border-sky-500"
                            >
                              <option value="">Auto ({matchedPreset.label})</option>
                              {DESTINATION_PHOTO_PRESETS.map(p => (
                                <option key={p.id} value={p.id}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Day Title & Activities */}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          Day Title (e.g. ARRIVAL IN SRI LANKA - COLOMBO)
                        </label>
                        <input
                          type="text"
                          value={day.title}
                          onChange={e => handleDayUpdate(idx, { title: e.target.value })}
                          placeholder="e.g. ARRIVAL IN SRI LANKA - AIRPORT PICKUP & DAMBULLA"
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-400 mb-1">
                          Activities for this day (One per line)
                        </label>
                        <textarea
                          rows={4}
                          value={day.acts}
                          onChange={e => handleDayUpdate(idx, { acts: e.target.value })}
                          placeholder="08:00 AM: Breakfast at the hotel&#10;09:30 AM: Guided tour of Sigiriya Lion Rock fortress&#10;Optional Activity: Ayurvedic Spa & Massage treatment in evening"
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500 font-mono leading-relaxed"
                        />
                      </div>

                      {!isLastDay && (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-400 mb-1">
                            Overnight Stay Hotel &amp; Location
                          </label>
                          <input
                            type="text"
                            value={day.stay}
                            onChange={e =>
                              handleDayUpdate(idx, { stay: e.target.value, auto: false })
                            }
                            placeholder="e.g. Heritance Kandalama, Dambulla"
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Closing Message */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Closing Message
            </label>
            <textarea
              rows={2}
              value={itinerary.closing}
              onChange={e => onItineraryChange({ ...itinerary, closing: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-100 focus:outline-none focus:border-sky-500 leading-relaxed"
            />
          </div>
        </div>
      </div>

      {/* Star Category Prompt Dialog for Itinerary Download */}
      {isExportPromptOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-400" />
                <h4 className="text-sm font-bold text-slate-100">
                  Select Hotel Category for Itinerary Export
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsExportPromptOpen(false)}
                className="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed">
                Choose which hotel category itinerary PDF(s) to download. Selected star categories automatically pick the highest-value hotels matching your tour locations.
              </p>

              <button
                type="button"
                onClick={() =>
                  setSelectedCategories((prev) => ({
                    ...prev,
                    '5-Star': !allThreeChecked,
                    '4-Star': !allThreeChecked,
                    '3-Star': !allThreeChecked,
                    CURRENT: false
                  }))
                }
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-amber-500/40 bg-amber-950/30 hover:bg-amber-950/50 text-amber-200 text-xs font-bold transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {allThreeChecked ? (
                    <CheckSquare className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Square className="w-4 h-4 text-amber-400/70" />
                  )}
                  <span>Check All Three (5-Star, 4-Star &amp; 3-Star)</span>
                </span>
                <span className="text-[11px] text-amber-300/80">3 PDFs</span>
              </button>

              <div className="space-y-2">
                {(
                  [
                    { key: '5-Star', label: '5-Star Luxury Hotels', color: 'text-amber-400' },
                    { key: '4-Star', label: '4-Star Premium Hotels', color: 'text-sky-400' },
                    { key: '3-Star', label: '3-Star Comfort Hotels', color: 'text-emerald-400' },
                    {
                      key: 'CURRENT',
                      label: 'Current Quotation Hotels (As Configured)',
                      color: 'text-slate-300'
                    }
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-800 bg-slate-950/80 hover:border-slate-700 cursor-pointer select-none"
                  >
                    <span className="flex items-center gap-2.5 text-xs font-semibold text-slate-200">
                      <input
                        type="checkbox"
                        checked={selectedCategories[item.key]}
                        onChange={(e) =>
                          setSelectedCategories((prev) => ({
                            ...prev,
                            [item.key]: e.target.checked
                          }))
                        }
                        className="w-4 h-4 rounded border-slate-600 text-sky-500 bg-slate-900 cursor-pointer"
                      />
                      <Star className={`w-3.5 h-3.5 ${item.color} fill-current`} />
                      <span>{item.label}</span>
                    </span>
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsExportPromptOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={activeSelections.length === 0}
                  onClick={() => {
                    setIsExportPromptOpen(false);
                    onExportItineraryPDF(activeSelections);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    Download {activeSelections.length > 1 ? `${activeSelections.length} PDFs` : 'Itinerary PDF'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
