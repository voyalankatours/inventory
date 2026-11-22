import React from 'react';
import {
  Bed,
  Bus,
  CheckCircle2,
  Fuel,
  Gauge,
  Scale,
  Sparkles,
  User
} from 'lucide-react';
import { TransportDetails, VEHICLE_OPTIONS } from '../types';
import { formatLKR } from '../utils/calc';

interface TransportationSectionProps {
  transport: TransportDetails;
  days: number;
  onTransportChange: (fields: Partial<TransportDetails>) => void;
}

export const TransportationSection: React.FC<TransportationSectionProps> = ({
  transport,
  days,
  onTransportChange
}) => {
  const nights = Math.max(0, days - 1);
  const enablePerDay = transport.enablePerDay !== false;
  const enablePerKm = Boolean(transport.enablePerKm);
  const pricingMode = transport.pricingMode || 'auto_lowest';

  // Shared distance & driver costs
  const fuelKm = Number(transport.fuelKm) || 0;
  const driverCost = days * (Number(transport.drvDay) || 0);
  const driverRoomTotal = nights * (Number(transport.driverRoom) || 0);

  // Option A: Per Day Type calculations
  const vehicleCost = days * (Number(transport.vRate) || 0);
  const fuelAvg = Number(transport.fuelAvg) || 10;
  const fuelPrice = Number(transport.fuelPrice) || 370;
  const fuelLiters = fuelAvg > 0 ? fuelKm / fuelAvg : 0;
  const fuelTotalCost = fuelLiters * fuelPrice;
  const perDayTotal = vehicleCost + fuelTotalCost + driverCost + driverRoomTotal;

  // Option B: Per Kilometer calculations
  const kmRate = Number(transport.kmRate) || 0;
  const kmCost = fuelKm * kmRate;
  const perKmTotal = kmCost + driverCost + driverRoomTotal;

  // Determine active mode matching calc.ts
  let activeMode: 'per_day' | 'per_km' = 'per_day';
  if (enablePerKm && !enablePerDay) {
    activeMode = 'per_km';
  } else if (enablePerDay && !enablePerKm) {
    activeMode = 'per_day';
  } else if (enablePerDay && enablePerKm) {
    if (pricingMode === 'per_day') {
      activeMode = 'per_day';
    } else if (pricingMode === 'per_km') {
      activeMode = 'per_km';
    } else {
      if (kmRate > 0) {
        activeMode = perKmTotal <= perDayTotal ? 'per_km' : 'per_day';
      } else {
        activeMode = perDayTotal > 0 ? 'per_day' : 'per_km';
      }
    }
  }

  const activeTotal = activeMode === 'per_km' ? perKmTotal : perDayTotal;
  const bothChecked = enablePerDay && enablePerKm;
  const canCompare = bothChecked && kmRate > 0;
  const diff = Math.abs(perDayTotal - perKmTotal);
  const lowestMode: 'per_day' | 'per_km' | 'equal' =
    perDayTotal === perKmTotal ? 'equal' : perKmTotal < perDayTotal ? 'per_km' : 'per_day';

  const handleVehicleSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedLabel = e.target.value;
    const found = VEHICLE_OPTIONS.find(v => v.label === selectedLabel);
    if (found) {
      onTransportChange({
        vehicleType: found.label,
        vRate: found.rate
      });
    } else {
      onTransportChange({ vehicleType: selectedLabel });
    }
  };

  const handleTogglePerDay = (checked: boolean) => {
    if (!checked && !enablePerKm) return;
    onTransportChange({ enablePerDay: checked });
  };

  const handleTogglePerKm = (checked: boolean) => {
    if (!checked && !enablePerDay) return;
    onTransportChange({
      enablePerKm: checked,
      pricingMode: transport.pricingMode || 'auto_lowest'
    });
  };

  return (
    <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
      {/* Header + Mode Checkboxes + Active Verification Total */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <Bus className="w-4 h-4 text-sky-400 shrink-0" />
          <h3 className="text-sm font-semibold text-slate-100">
            Transportation &amp; Vehicle Cost Engine
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Mode Selection Checkboxes */}
          <div className="flex items-center gap-3 bg-slate-950/90 border border-slate-800 rounded-xl px-3 py-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enablePerDay}
                onChange={e => handleTogglePerDay(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-900 text-sky-500 focus:ring-sky-500 cursor-pointer"
              />
              <span>Per Day Type</span>
            </label>

            <span className="h-3.5 w-px bg-slate-800" />

            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enablePerKm}
                onChange={e => handleTogglePerKm(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
              />
              <span>Per Kilometer</span>
            </label>
          </div>

          {/* Active Verified Transport Total */}
          <div className="bg-sky-950/60 border border-sky-700/60 rounded-xl px-3 py-1 text-right">
            <span className="block text-[9px] uppercase tracking-wider font-bold text-sky-400">
              Applied Transport Total ({activeMode === 'per_km' ? 'Per Km' : 'Per Day'})
            </span>
            <span className="text-xs font-black text-slate-100 tabular-nums">
              {formatLKR(activeTotal)}
            </span>
          </div>
        </div>
      </div>

      {/* OPTION A: Per Day Type Engine */}
      {enablePerDay && (
        <div
          className={`rounded-xl border p-4 space-y-4 transition-colors ${
            bothChecked && activeMode === 'per_day'
              ? 'bg-slate-950/80 border-emerald-600/60'
              : 'bg-slate-950/40 border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-sky-400 uppercase tracking-wider">
                Per Day Type Vehicle Engine
              </span>
              {bothChecked && activeMode === 'per_day' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-700 text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" />
                  Selected for Quotation
                </span>
              )}
            </div>

            {bothChecked && activeMode !== 'per_day' && (
              <button
                type="button"
                onClick={() => onTransportChange({ pricingMode: 'per_day' })}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              >
                Use Per Day Type
              </button>
            )}
          </div>

          {/* Vehicle Type, Rate & Total */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Vehicle Type
              </label>
              <select
                value={transport.vehicleType}
                onChange={handleVehicleSelect}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500 transition-colors"
              >
                <option value="">Select vehicle type...</option>
                {VEHICLE_OPTIONS.map(v => (
                  <option key={v.label} value={v.label}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Per Day Charge (LKR)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={transport.vRate || ''}
                placeholder="0"
                onChange={e =>
                  onTransportChange({ vRate: parseFloat(e.target.value) || 0 })
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-right font-bold text-slate-100 focus:outline-none focus:border-sky-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Vehicle Cost ({days} Days &times; Rate)
              </label>
              <div className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-right font-bold text-sky-400 flex items-center justify-end tabular-nums">
                {formatLKR(vehicleCost)}
              </div>
            </div>
          </div>

          {/* Fuel Cost Formula Engine */}
          <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800/90 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
              <Fuel className="w-3.5 h-3.5" />
              <span>Fuel Cost Formula Engine</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  Total Kilometers
                </label>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={transport.fuelKm || ''}
                  placeholder="0"
                  onChange={e =>
                    onTransportChange({ fuelKm: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  Avg Consumption (KM/L)
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  value={transport.fuelAvg || ''}
                  placeholder="10"
                  onChange={e =>
                    onTransportChange({ fuelAvg: parseFloat(e.target.value) || 10 })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  Fuel Price / Liter (LKR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="5"
                  value={transport.fuelPrice || ''}
                  placeholder="370"
                  onChange={e =>
                    onTransportChange({ fuelPrice: parseFloat(e.target.value) || 370 })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-right">
                <span className="block text-[10px] text-slate-400">Required Fuel</span>
                <span className="text-xs font-bold text-amber-300 block tabular-nums">
                  {fuelLiters.toFixed(1)} L
                </span>
                <span className="text-xs font-bold text-amber-400 block mt-0.5 tabular-nums">
                  {formatLKR(fuelTotalCost)}
                </span>
              </div>
            </div>
          </div>

          {/* Driver Charge Per Day & Driver Total */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Driver Charge - Per Day (LKR)
              </label>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-slate-500" />
                <input
                  type="number"
                  min="0"
                  step="250"
                  value={transport.drvDay || ''}
                  placeholder="0"
                  onChange={e =>
                    onTransportChange({ drvDay: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-right font-bold text-slate-100 focus:outline-none focus:border-sky-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Driver Total ({days} Days &times; Rate)
              </label>
              <div className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-right font-bold text-slate-100 flex items-center justify-end tabular-nums">
                {formatLKR(driverCost)}
              </div>
            </div>
          </div>

          {/* Driver Room Accommodation Box */}
          <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800/90 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-teal-400">
                <Bed className="w-4 h-4" />
                <span>Driver Room (LKR)</span>
              </div>
              <span className="text-[11px] text-slate-400 italic">
                Rule: calculate NIGHT COUNT, not days
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  Room Charge / Night
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={transport.driverRoom || ''}
                  placeholder="0"
                  onChange={e =>
                    onTransportChange({ driverRoom: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-right font-bold text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="text-xs text-slate-400">
                Calculation:{' '}
                <strong className="text-slate-200 tabular-nums">
                  {nights} Nights &times; LKR {(Number(transport.driverRoom) || 0).toLocaleString()}
                </strong>
              </div>

              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-right">
                <span className="block text-[10px] text-slate-400">Total Driver Room Cost</span>
                <span className="text-sm font-bold text-teal-300 tabular-nums">
                  {formatLKR(driverRoomTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Per Day Type Total Verification Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 tabular-nums">
              <span>
                Vehicle: <strong className="text-slate-200">{formatLKR(vehicleCost)}</strong>
              </span>
              <span>+</span>
              <span>
                Fuel: <strong className="text-amber-300">{formatLKR(fuelTotalCost)}</strong>
              </span>
              <span>+</span>
              <span>
                Driver: <strong className="text-slate-200">{formatLKR(driverCost)}</strong>
              </span>
              <span>+</span>
              <span>
                Driver Room: <strong className="text-teal-300">{formatLKR(driverRoomTotal)}</strong>
              </span>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 border-t sm:border-t-0 border-slate-800 pt-2 sm:pt-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                Per Day Type Total:
              </span>
              <span className="text-sm font-black text-sky-300 tabular-nums">
                {formatLKR(perDayTotal)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* OPTION B: Per Kilometer Engine */}
      {enablePerKm && (
        <div
          className={`rounded-xl border p-4 space-y-4 transition-colors ${
            bothChecked && activeMode === 'per_km'
              ? 'bg-slate-950/80 border-emerald-600/60'
              : 'bg-slate-950/40 border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                Per Kilometer Cost Engine
              </span>
              {bothChecked && activeMode === 'per_km' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-700 text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" />
                  Selected for Quotation
                </span>
              )}
            </div>

            {bothChecked && activeMode !== 'per_km' && (
              <button
                type="button"
                onClick={() => onTransportChange({ pricingMode: 'per_km' })}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              >
                Use Per Kilometer
              </button>
            )}
          </div>

          {/* Total Kilometers, Per Km Rate, Km Cost */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Total Kilometers
              </label>
              <input
                type="number"
                min="0"
                step="10"
                value={transport.fuelKm || ''}
                placeholder="0"
                onChange={e =>
                  onTransportChange({ fuelKm: parseFloat(e.target.value) || 0 })
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-right font-bold text-slate-100 focus:outline-none focus:border-emerald-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Per Kilometer Rate (LKR)
              </label>
              <input
                type="number"
                min="0"
                step="5"
                value={transport.kmRate || ''}
                placeholder="0"
                onChange={e =>
                  onTransportChange({ kmRate: parseFloat(e.target.value) || 0 })
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-right font-bold text-emerald-300 focus:outline-none focus:border-emerald-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Distance Cost ({fuelKm.toLocaleString()} km &times; Rate)
              </label>
              <div className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-right font-bold text-emerald-400 flex items-center justify-end tabular-nums">
                {formatLKR(kmCost)}
              </div>
            </div>
          </div>

          {/* Driver Charge - Per Day & Driver Total */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Driver Charge - Per Day (LKR)
              </label>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-slate-500" />
                <input
                  type="number"
                  min="0"
                  step="250"
                  value={transport.drvDay || ''}
                  placeholder="0"
                  onChange={e =>
                    onTransportChange({ drvDay: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-right font-bold text-slate-100 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Driver Total ({days} Days &times; Rate)
              </label>
              <div className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-right font-bold text-slate-100 flex items-center justify-end tabular-nums">
                {formatLKR(driverCost)}
              </div>
            </div>
          </div>

          {/* Driver Room (LKR) */}
          <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800/90 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-teal-400">
                <Bed className="w-4 h-4" />
                <span>Driver Room (LKR)</span>
              </div>
              <span className="text-[11px] text-slate-400 italic">
                Rule: calculate NIGHT COUNT, not days
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  Room Charge / Night
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={transport.driverRoom || ''}
                  placeholder="0"
                  onChange={e =>
                    onTransportChange({ driverRoom: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-right font-bold text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="text-xs text-slate-400">
                Calculation:{' '}
                <strong className="text-slate-200 tabular-nums">
                  {nights} Nights &times; LKR {(Number(transport.driverRoom) || 0).toLocaleString()}
                </strong>
              </div>

              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-right">
                <span className="block text-[10px] text-slate-400">Total Driver Room Cost</span>
                <span className="text-sm font-bold text-teal-300 tabular-nums">
                  {formatLKR(driverRoomTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Per Kilometer Total Verification Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 tabular-nums">
              <span>
                Km Cost: <strong className="text-emerald-300">{formatLKR(kmCost)}</strong>
              </span>
              <span>+</span>
              <span>
                Driver: <strong className="text-slate-200">{formatLKR(driverCost)}</strong>
              </span>
              <span>+</span>
              <span>
                Driver Room: <strong className="text-teal-300">{formatLKR(driverRoomTotal)}</strong>
              </span>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 border-t sm:border-t-0 border-slate-800 pt-2 sm:pt-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Per Kilometer Total:
              </span>
              <span className="text-sm font-black text-emerald-300 tabular-nums">
                {formatLKR(perKmTotal)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* BEST OPTION / LOWEST COST COMPARISON MATCHER (when BOTH checkboxes checked) */}
      {bothChecked && (
        <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/30 border border-emerald-700/50 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-400 shrink-0" />
              <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
                Best Option Matcher &amp; Cost Comparison
              </h4>
            </div>

            {/* Pricing selection mode controls */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => onTransportChange({ pricingMode: 'auto_lowest' })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  pricingMode === 'auto_lowest'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto Lowest Cost</span>
              </button>
              <button
                type="button"
                onClick={() => onTransportChange({ pricingMode: 'per_day' })}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  pricingMode === 'per_day'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Per Day Type
              </button>
              <button
                type="button"
                onClick={() => onTransportChange({ pricingMode: 'per_km' })}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  pricingMode === 'per_km'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Per Kilometer
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Per Day Card */}
            <div
              className={`p-3 rounded-lg border ${
                activeMode === 'per_day'
                  ? 'bg-sky-950/40 border-sky-500/60'
                  : 'bg-slate-950/70 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Per Day Type Total</span>
                {canCompare && lowestMode === 'per_day' && (
                  <span className="text-[10px] font-bold text-emerald-400">Lowest Cost</span>
                )}
              </div>
              <div className="text-sm font-black text-slate-100 tabular-nums">
                {formatLKR(perDayTotal)}
              </div>
            </div>

            {/* Per Km Card */}
            <div
              className={`p-3 rounded-lg border ${
                activeMode === 'per_km'
                  ? 'bg-emerald-950/40 border-emerald-500/60'
                  : 'bg-slate-950/70 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Per Kilometer Total</span>
                {canCompare && lowestMode === 'per_km' && (
                  <span className="text-[10px] font-bold text-emerald-400">Lowest Cost</span>
                )}
              </div>
              <div className="text-sm font-black text-slate-100 tabular-nums">
                {kmRate > 0 ? formatLKR(perKmTotal) : 'Enter Km Rate'}
              </div>
            </div>

            {/* Recommendation & Savings Card */}
            <div className="p-3 rounded-lg border border-slate-800 bg-slate-950/90 flex flex-col justify-center">
              {!canCompare ? (
                <span className="text-[11px] text-amber-300 font-medium">
                  Enter a Per Kilometer Rate (LKR) above to auto-match the lowest cost option.
                </span>
              ) : lowestMode === 'equal' ? (
                <span className="text-[11px] text-slate-300 font-medium">
                  Both transport options result in the exact same cost ({formatLKR(perDayTotal)}).
                </span>
              ) : (
                <>
                  <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-400">
                    Best Option: {lowestMode === 'per_km' ? 'Per Kilometer' : 'Per Day Type'}
                  </span>
                  <span className="text-xs font-bold text-slate-100 mt-0.5 tabular-nums">
                    Saves {formatLKR(diff)}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5">
                    {pricingMode === 'auto_lowest'
                      ? 'Automatically applied to Final Pricing.'
                      : `Manual override active (${activeMode === 'per_km' ? 'Per Kilometer' : 'Per Day Type'}).`}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
