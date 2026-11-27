import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccommodationSection } from './components/AccommodationSection';
import { ActivityLogsModal } from './components/ActivityLogsModal';
import { AuthModal } from './components/AuthModal';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { ChargesSection } from './components/ChargesSection';
import { CompanyModal } from './components/CompanyModal';
import { CustomerDatabaseModal } from './components/CustomerDatabaseModal';
import { CustomerSection } from './components/CustomerSection';
import { DatabaseBackupModal } from './components/DatabaseBackupModal';
import { GuideSection } from './components/GuideSection';
import { Header } from './components/Header';
import { HotelCategoryOptionsModal, StarCategoryOptionBundle } from './components/HotelCategoryOptionsModal';
import { ItineraryExportSelection, ItineraryModal } from './components/ItineraryModal';
import { LoginPage } from './components/LoginPage';
import { OnlineProposalView } from './components/OnlineProposalView';
import { OverallProfitModal } from './components/OverallProfitModal';
import { Plane } from 'lucide-react';
import { PaxSection } from './components/PaxSection';
import { PricingSidebar } from './components/PricingSidebar';
import { PrintModal } from './components/PrintModal';
import { QuotationChecklistModal } from './components/QuotationChecklistModal';
import { SavedModal } from './components/SavedModal';
import { TermsSection } from './components/TermsSection';
import { TransportationSection } from './components/TransportationSection';
import { UserManagementModal } from './components/UserManagementModal';
import { PasswordRecoveryModal } from './components/PasswordRecoveryModal';
import { HotelRatesModal } from './components/HotelRatesModal';
import { VoucherModal } from './components/VoucherModal';
import { WhatsAppShareModal } from './components/WhatsAppShareModal';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  applyNightsHotelsToItinerary,
  buildStarCategoryVariant,
  calculateRoomRate,
  HOTEL_RATES_STORAGE_KEY,
  loadSavedHotelRates,
  saveHotelRatesToLocal
} from './utils/hotelRates';
import {
  CloudSyncStatus,
  CompanyDetails,
  CustomerDetails,
  CustomerRecord,
  DEFAULT_COMPANY,
  DEFAULT_TERMS,
  GuideDetails,
  HotelRateCard,
  IT_CLOSE,
  IT_GREET,
  ItineraryData,
  LogoData,
  NightConfig,
  OtherCharge,
  PaxDetails,
  PricingConfig,
  SavedQuotation,
  ShareableQuotationData,
  StarCategory,
  TermsConfig,
  TransportDetails,
  UserProfile
} from './types';
import {
  clearAllQuotationsFromCloud,
  deleteQuotationFromCloud,
  fetchCompanySettings,
  fetchCustomers,
  fetchHotelRatesFromCloud,
  fetchQuotations,
  fetchUserProfile,
  logActivity,
  saveHotelRatesToCloud,
  saveQuotationToCloud,
  saveUserDraftToCloud,
  subscribeToCloudChanges,
  updateCompanySettings
} from './utils/supabaseStorage';
import {
  computePricing,
  formatLKR,
  formatUSD,
  generateQuoteId,
  getTemplateVariables
} from './utils/calc';
import { buildExcelWorkbookBlob } from './utils/excelExport';
import {
  downloadBlob,
  formatGeneratedByLabel,
  generateItineraryPDF,
  generateQuotationPDF,
  generateVoucherPDF,
  QuoteExportData,
  VoucherNightData
} from './utils/pdfExport';
import { parseShareableLink } from './utils/shareLink';
import {
  clearAllSavedQuotes,
  deleteSavedQuote,
  getAllPartnerHotels,
  getFullDatabaseBackup,
  loadCompanyDetails,
  loadCustomers,
  loadDraftQuote,
  loadLogo,
  loadSavedQuotes,
  loadTermsConfig,
  saveCompanyDetails,
  saveDraftQuote,
  saveLogo,
  saveQuotesList,
  saveSingleQuote,
  saveTermsConfig,
  upsertCustomerFromQuote
} from './utils/storage';

export function createDefaultNights(count: number, existing?: NightConfig[]): NightConfig[] {
  const result: NightConfig[] = [];
  for (let i = 0; i < count; i++) {
    if (existing && existing[i]) {
      result.push({
        ...existing[i],
        nightNumber: i + 1
      });
    } else {
      result.push({
        nightNumber: i + 1,
        rooms: [
          {
            id: 'r_' + (i + 1) + '_' + Math.random().toString(36).substr(2, 4),
            hotel: '',
            category: '',
            meal: '',
            bedType: '',
            roomCategory: '',
            roomView: '',
            cost: 0,
            costUsd: 0
          }
        ]
      });
    }
  }
  return result;
}

export function createDefaultItinerary(daysCount: number, nights: NightConfig[]): ItineraryData {
  const days = [];
  for (let i = 0; i < daysCount; i++) {
    const isLast = i === daysCount - 1;
    const nightRoom = nights[i]?.rooms?.[0];
    const hotelStay = nightRoom ? nightRoom.hotel.replace(/\s+-\s+/, ', ') : '';
    days.push({
      title: isLast ? 'Airport Departure' : `Scenic Exploration Day ${i + 1}`,
      acts: isLast
        ? 'Breakfast at hotel. Leisure morning, shopping in Negombo/Colombo, followed by transfer to Bandaranaike International Airport (CMB) for departure.'
        : `Morning excursion, cultural sightseeing, temple visit, scenic photography stops, and transfer to overnight stay.`,
      stay: isLast ? 'Departure' : hotelStay || 'Partner Hotel'
    });
  }
  return {
    greeting: IT_GREET,
    closing: IT_CLOSE,
    days
  };
}

export default function App() {
  // 1. Core State - Default App Mode: Empty Details when launched
  const [customer, setCustomer] = useState<CustomerDetails>({
    qno: generateQuoteId(),
    custName: '',
    custEmail: '',
    custPhone: '',
    custCountry: '',
    custNationality: '',
    travelDate: '',
    custNotes: ''
  });

  const [pax, setPax] = useState<PaxDetails>({
    adults: 0,
    child12: 0,
    child5: 0,
    days: 0,
    isGroup: false
  });

  const [nights, setNights] = useState<NightConfig[]>([]);

  const [transport, setTransport] = useState<TransportDetails>({
    vehicleType: '',
    vRate: 0,
    fuelKm: 0,
    fuelAvg: 0,
    fuelPrice: 0,
    drvDay: 0,
    driverRoom: 0,
    enablePerDay: true,
    enablePerKm: false,
    kmRate: 0,
    pricingMode: 'auto_lowest'
  });

  const [guide, setGuide] = useState<GuideDetails>({
    guideType: '',
    guideFee: 0,
    crewRoom: 0
  });

  const [pricing, setPricing] = useState<PricingConfig>({
    usdRate: 305,
    toll: 0,
    waterQty: 0,
    markup: 0,
    discType: 'pct',
    discVal: 0,
    showUsd: true,
    showLkr: true
  });

  const [others, setOthers] = useState<OtherCharge[]>([]);

  const [terms, setTerms] = useState<TermsConfig>(DEFAULT_TERMS);
  const [itinerary, setItinerary] = useState<ItineraryData>({ greeting: '', closing: '', days: [] });
  const [company, setCompany] = useState<CompanyDetails>(DEFAULT_COMPANY);
  const [logo, setLogo] = useState<LogoData | null>(null);
  const [savedQuotes, setSavedQuotes] = useState<SavedQuotation[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [vconf, setVconf] = useState<Record<number, string>>({});

  // Real-time automatic recalculation when manual USD rate changes
  const handleUsdRateChange = useCallback((newRate: number) => {
    const validRate = newRate > 0 ? newRate : 305;
    setPricing(prev => ({ ...prev, usdRate: validRate }));
    setNights(prevNights =>
      prevNights.map(night => ({
        ...night,
        rooms: night.rooms.map(r => {
          if (r.costUsd !== undefined && r.costUsd > 0) {
            return {
              ...r,
              cost: Math.round(r.costUsd * validRate)
            };
          }
          return r;
        })
      }))
    );
    setOthers(prevOthers =>
      prevOthers.map(o => {
        if (o.unitPriceUsd !== undefined && o.unitPriceUsd > 0) {
          const upLkr = Math.round(o.unitPriceUsd * validRate);
          const q = o.qty || 1;
          return {
            ...o,
            unitPrice: upLkr,
            cost: Math.round(upLkr * q)
          };
        } else if (o.unitPrice !== undefined && o.unitPrice > 0) {
          return {
            ...o,
            unitPriceUsd: Math.round((o.unitPrice / validRate) * 100) / 100
          };
        }
        return o;
      })
    );
  }, []);

  // 2. UI Modals & Online View State
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('connected');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isActivityLogsOpen, setIsActivityLogsOpen] = useState(false);
  const [isPasswordRecoveryOpen, setIsPasswordRecoveryOpen] = useState(false);
  const [isHotelRatesModalOpen, setIsHotelRatesModalOpen] = useState(false);
  const [hotelRateCards, setHotelRateCards] = useState<HotelRateCard[]>(() => loadSavedHotelRates());

  const [isSavedModalOpen, setIsSavedModalOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [isItineraryModalOpen, setIsItineraryModalOpen] = useState(false);
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [isCustomerDbModalOpen, setIsCustomerDbModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isPreviewProposalOpen, setIsPreviewProposalOpen] = useState(false);
  const [sharedProposalData, setSharedProposalData] = useState<ShareableQuotationData | null>(null);

  const [activeVoucherNight, setActiveVoucherNight] = useState<number | null>(null);
  const [voucherNotes, setVoucherNotes] = useState<Record<number, string>>({});
  const [isCategoryOptionsOpen, setIsCategoryOptionsOpen] = useState(false);
  const [voucherOverrideContext, setVoucherOverrideContext] = useState<{
    nights: NightConfig[];
    star: StarCategory;
  } | null>(null);
  const [activeChecklistQuote, setActiveChecklistQuote] = useState<SavedQuotation | null>(null);
  const [isOverallProfitOpen, setIsOverallProfitOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isInitialized = useRef(false);
  const draftTimer = useRef<any>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const handleSignOut = async () => {
    if (currentUser) {
      logActivity({
        action: 'USER_LOGOUT',
        entity_type: 'user',
        entity_id: currentUser.id,
        summary: `${currentUser.fullName || currentUser.email} signed out of company workspace`,
        user: currentUser
      });
    }
    try {
      localStorage.removeItem('voya_lanka_active_user');
    } catch (_) {}
    if (isSupabaseConfigured()) {
      await supabase.auth.signOut();
    }
    setCurrentUser(null);
    showToast('Signed out of company workspace.');
  };

  const loadAllDataFromCloud = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    try {
      setSyncStatus('syncing');
      const [cloudQuotes, cloudCusts, cloudSettings, cloudHotelRates] = await Promise.all([
        fetchQuotations(),
        fetchCustomers(),
        fetchCompanySettings(),
        fetchHotelRatesFromCloud()
      ]);
      setSavedQuotes(cloudQuotes);
      setCustomers(cloudCusts);
      if (cloudSettings && cloudSettings.fromCloud) {
        setCompany(cloudSettings.company);
        saveCompanyDetails(cloudSettings.company);
        setTerms(cloudSettings.terms);
        saveTermsConfig(cloudSettings.terms);
        setLogo(cloudSettings.logo);
        saveLogo(cloudSettings.logo);
      }
      if (cloudHotelRates.rateCards !== null) {
        setHotelRateCards(cloudHotelRates.rateCards);
        saveHotelRatesToLocal(cloudHotelRates.rateCards);
      } else {
        // Backfill locally uploaded hotel rates to cloud if none have been synced yet
        try {
          if (localStorage.getItem(HOTEL_RATES_STORAGE_KEY)) {
            const localCards = loadSavedHotelRates();
            if (localCards.length > 0) {
              await saveHotelRatesToCloud(
                localCards,
                cloudSettings?.company,
                cloudSettings?.terms,
                cloudSettings?.logo
              );
            }
          }
        } catch (_) {}
      }
      setSyncStatus('connected');
    } catch (err) {
      console.error('Error loading cloud data:', err);
      setSyncStatus('error');
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setSyncStatus('offline');
      // When Supabase credentials are not set, check if user logged in previously
      try {
        const storedUser = localStorage.getItem('voya_lanka_active_user');
        if (storedUser) {
          setCurrentUser(JSON.parse(storedUser));
        } else {
          setCurrentUser(null);
        }
      } catch (_) {
        setCurrentUser(null);
      }
      setIsCheckingAuth(false);
      return;
    }

    setSyncStatus('syncing');

    // 1. Initial auth check
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      try {
        if (session?.user) {
          const profile = await fetchUserProfile(session.user.id);
          setCurrentUser(
            profile || {
              id: session.user.id,
              email: session.user.email || '',
              fullName: session.user.user_metadata?.full_name || 'Staff Member',
              role: 'STAFF'
            }
          );
          loadAllDataFromCloud();
        } else {
          setCurrentUser(null);
          setSyncStatus('connected');
        }
      } catch (err) {
        console.error('Error checking session:', err);
        setCurrentUser(null);
      } finally {
        setIsCheckingAuth(false);
      }
    }).catch(err => {
      console.error('Failed to get session:', err);
      setCurrentUser(null);
      setIsCheckingAuth(false);
    });

    // 2. Auth changes listener
    if (window.location.hash.includes('type=recovery')) {
      setIsPasswordRecoveryOpen(true);
    } else if (window.location.hash.includes('error=')) {
      try {
        const hashParams = new URLSearchParams(window.location.hash.substring(1));
        const desc = hashParams.get('error_description');
        if (desc) {
          showToast(`Notice: ${decodeURIComponent(desc).replace(/\+/g, ' ')}`);
        }
      } catch (_) {}
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecoveryOpen(true);
      }

      if (session?.user) {
        const profile = await fetchUserProfile(session.user.id);
        const resolvedUser: UserProfile = profile || {
          id: session.user.id,
          email: session.user.email || '',
          fullName: session.user.user_metadata?.full_name || 'Staff Member',
          role: 'STAFF'
        };
        setCurrentUser(resolvedUser);

        if (event === 'SIGNED_IN') {
          logActivity({
            action: 'USER_LOGIN',
            entity_type: 'user',
            entity_id: session.user.id,
            summary: `${resolvedUser.fullName} (${resolvedUser.email}) signed in`,
            user: resolvedUser
          });
        }

        loadAllDataFromCloud();
      } else {
        setCurrentUser(null);
        setSyncStatus('connected');
      }
    });

    // 3. Realtime PostgreSQL change listener
    const unsubscribeRealtime = subscribeToCloudChanges({
      onQuotationsChange: async () => {
        setSyncStatus('syncing');
        const qList = await fetchQuotations();
        setSavedQuotes(qList);
        setSyncStatus('connected');
      },
      onCustomersChange: async () => {
        setSyncStatus('syncing');
        const cList = await fetchCustomers();
        setCustomers(cList);
        setSyncStatus('connected');
      },
      onHotelsChange: async () => {
        window.dispatchEvent(new CustomEvent('voya_partner_hotels_updated'));
        const cloudRates = await fetchHotelRatesFromCloud();
        if (cloudRates.rateCards !== null) {
          setHotelRateCards(cloudRates.rateCards);
          saveHotelRatesToLocal(cloudRates.rateCards);
        }
      },
      onCompanySettingsChange: async () => {
        const [cs, cloudRates] = await Promise.all([
          fetchCompanySettings(),
          fetchHotelRatesFromCloud()
        ]);
        if (cs.fromCloud) {
          setCompany(cs.company);
          saveCompanyDetails(cs.company);
          setTerms(cs.terms);
          saveTermsConfig(cs.terms);
          setLogo(cs.logo);
          saveLogo(cs.logo);
        }
        const resolvedCards = cloudRates.rateCards ?? cs.hotelRateCards ?? null;
        if (resolvedCards !== null) {
          setHotelRateCards(resolvedCards);
          saveHotelRatesToLocal(resolvedCards);
        }
      },
      onActivityLogsChange: () => {
        window.dispatchEvent(new CustomEvent('voya_activity_logs_updated'));
      }
    });

    return () => {
      subscription.unsubscribe();
      unsubscribeRealtime();
    };
  }, [loadAllDataFromCloud]);

  // Check URL on mount for shareable proposal link
  useEffect(() => {
    const shared = parseShareableLink();
    if (shared) {
      setSharedProposalData(shared);
    }
  }, []);

  // Reload data on database restore or customer updates
  const reloadAllDataFromStorage = useCallback(() => {
    setSavedQuotes(loadSavedQuotes());
    setCustomers(loadCustomers());
    setCompany(loadCompanyDetails());
    const l = loadLogo();
    if (l) setLogo(l);
    setTerms(loadTermsConfig());
  }, []);

  useEffect(() => {
    window.addEventListener('voya_customers_updated', reloadAllDataFromStorage);
    window.addEventListener('voya_database_restored', reloadAllDataFromStorage);
    return () => {
      window.removeEventListener('voya_customers_updated', reloadAllDataFromStorage);
      window.removeEventListener('voya_database_restored', reloadAllDataFromStorage);
    };
  }, [reloadAllDataFromStorage]);

  // Load storage once on mount
  useEffect(() => {
    try {
      const storedQuotes = loadSavedQuotes();
      setSavedQuotes(storedQuotes);

      const storedCusts = loadCustomers();
      setCustomers(storedCusts);

      const storedCompany = loadCompanyDetails();
      setCompany(storedCompany);

      const storedLogo = loadLogo();
      if (storedLogo) setLogo(storedLogo);

      const storedTerms = loadTermsConfig();
      setTerms(storedTerms);

      // Also attempt to fetch shared company settings (including logo & hotel rate cards) on startup so Login & Shared links stay in sync
      if (isSupabaseConfigured()) {
        fetchCompanySettings().then(cs => {
          if (cs.fromCloud) {
            setCompany(cs.company);
            saveCompanyDetails(cs.company);
            setTerms(cs.terms);
            saveTermsConfig(cs.terms);
            setLogo(cs.logo);
            saveLogo(cs.logo);
            if (cs.hotelRateCards) {
              setHotelRateCards(cs.hotelRateCards);
              saveHotelRatesToLocal(cs.hotelRateCards);
            }
          }
        }).catch(() => {});
      }

      // Per requirement: default app mode on launch is empty fillable details.
      // Saved quotations can be loaded anytime from the Saved Quotes repository.
    } catch (err) {
      console.error('Initialization error:', err);
    } finally {
      isInitialized.current = true;
    }
  }, []);

  // Auto-save draft debounce
  useEffect(() => {
    if (!isInitialized.current) return;
    if (draftTimer.current) clearTimeout(draftTimer.current);

    draftTimer.current = setTimeout(() => {
      const draftData = {
        customer,
        pax,
        transport,
        guide,
        pricing,
        others,
        nights,
        terms,
        itinerary,
        vconf
      };
      saveDraftQuote(draftData);
    }, 700);

    return () => {
      if (draftTimer.current) clearTimeout(draftTimer.current);
    };
  }, [customer, pax, transport, guide, pricing, others, nights, terms, itinerary, vconf]);

  // Compute pricing breakdown
  const breakdown = useMemo(() => {
    return computePricing(pax, nights, transport, guide, pricing, others);
  }, [pax, nights, transport, guide, pricing, others]);

  // Bundle active quotation for sharing
  const currentShareableData: ShareableQuotationData = useMemo(() => {
    return {
      id: customer.qno,
      createdAt: new Date().toISOString(),
      customer,
      pax,
      transport,
      guide,
      pricing,
      others,
      nights,
      terms,
      itinerary,
      breakdown,
      company,
      logoUrl: logo?.data,
      logoMeta: logo ? { w: logo.w, h: logo.h } : undefined,
      generatedBy: formatGeneratedByLabel(currentUser) || undefined
    };
  }, [customer, pax, transport, guide, pricing, others, nights, terms, itinerary, breakdown, company, logo, currentUser]);

  // Template variables for terms
  const templateVars = useMemo(() => {
    return getTemplateVariables(
      customer,
      pax,
      nights,
      transport,
      guide,
      pricing,
      terms,
      breakdown
    );
  }, [customer, pax, nights, transport, guide, pricing, terms, breakdown]);

  // Handler: Days changed in Pax
  const handleDaysChange = (newDays: number) => {
    const validDays = Math.max(0, newDays);
    const targetNights = Math.max(0, validDays > 0 ? validDays - 1 : 0);
    setPax(prev => ({ ...prev, days: validDays }));

    setNights(prevNights => {
      if (validDays === 0 || targetNights === 0) {
        setItinerary(prevItin => ({
          greeting: prevItin?.greeting || '',
          closing: prevItin?.closing || '',
          days: []
        }));
        return [];
      }

      const updated = createDefaultNights(targetNights, prevNights);
      setItinerary(prevItin => {
        const days = [];
        for (let i = 0; i < validDays; i++) {
          const isLast = i === validDays - 1;
          const nightRoom = updated[i]?.rooms?.[0];
          const hotelStay = nightRoom ? nightRoom.hotel.replace(/\s+-\s+/, ', ') : '';
          const existingDay = prevItin?.days?.[i];

          if (existingDay && !existingDay.auto) {
            days.push({
              ...existingDay,
              stay: isLast ? 'Departure' : existingDay.stay || hotelStay || 'Partner Hotel'
            });
          } else {
            days.push({
              title: isLast ? 'Airport Departure' : `Scenic Exploration Day ${i + 1}`,
              acts: isLast
                ? 'Breakfast at hotel. Leisure morning, shopping in Negombo/Colombo, followed by transfer to Bandaranaike International Airport (CMB) for departure.'
                : `Morning excursion, cultural sightseeing, temple visit, scenic photography stops, and transfer to overnight stay.`,
              stay: isLast ? 'Departure' : hotelStay || 'Partner Hotel',
              auto: true
            });
          }
        }
        return {
          greeting: prevItin?.greeting || IT_GREET,
          closing: prevItin?.closing || IT_CLOSE,
          days
        };
      });
      return updated;
    });
  };

  // Handler: Nights changed directly
  const handleNightsChange = (newNights: NightConfig[], newDays?: number) => {
    setNights(newNights);
    if (newDays !== undefined) {
      setPax(prev => ({ ...prev, days: newDays }));
    }
    setItinerary(prevItin => {
      const updatedDays = (prevItin?.days || []).map((day, idx) => {
        const isLast = idx === (prevItin?.days || []).length - 1;
        if (isLast) return day;
        const nightRoom = newNights[idx]?.rooms?.[0];
        const hotelStay = nightRoom ? nightRoom.hotel.replace(/\s+-\s+/, ', ') : '';
        if (day.auto || !day.stay) {
          return { ...day, stay: hotelStay || day.stay };
        }
        return day;
      });
      return {
        greeting: prevItin?.greeting || IT_GREET,
        closing: prevItin?.closing || IT_CLOSE,
        days: updatedDays
      };
    });
  };

  // Handler: Set all rooms to Half-Board
  const handleSetAllHalfBoard = () => {
    const updated = nights.map(n => ({
      ...n,
      rooms: n.rooms.map(r => ({ ...r, meal: 'Half-Board' }))
    }));
    setNights(updated);
    showToast('All hotel rooms set to Half-Board');
  };

  // Handler: Regenerate Quote ID
  const handleRegenerateId = () => {
    const newId = generateQuoteId();
    setCustomer(prev => ({ ...prev, qno: newId }));
    showToast(`Generated new Quotation ID: ${newId}`);
  };

  // Handler: Load Demo Tour
  const handleLoadDemo = () => {
    const demoDays = 6;
    const demoNightsCount = 5;
    const newNights: NightConfig[] = [
      {
        nightNumber: 1,
        rooms: [
          {
            id: 'r_d1',
            hotel: 'Aliya Resort & Spa - Sigiriya',
            category: '4-Star Premium',
            meal: 'Half-Board',
            bedType: 'Double (DBL)',
            roomCategory: 'Deluxe Room',
            roomView: 'Garden View',
            cost: 32000
          }
        ]
      },
      {
        nightNumber: 2,
        rooms: [
          {
            id: 'r_d2',
            hotel: 'Heritance Kandalama - Dambulla',
            category: '5-Star Luxury',
            meal: 'Half-Board',
            bedType: 'Double (DBL)',
            roomCategory: 'Superior Room',
            roomView: 'Lake View',
            cost: 45000
          }
        ]
      },
      {
        nightNumber: 3,
        rooms: [
          {
            id: 'r_d3',
            hotel: 'Cinnamon Citadel - Kandy',
            category: '4-Star Premium',
            meal: 'Half-Board',
            bedType: 'Double (DBL)',
            roomCategory: 'Superior Room',
            roomView: 'River View',
            cost: 29000
          }
        ]
      },
      {
        nightNumber: 4,
        rooms: [
          {
            id: 'r_d4',
            hotel: 'Grand Hotel - Nuwara Eliya',
            category: '4-Star Premium',
            meal: 'Half-Board',
            bedType: 'Double (DBL)',
            roomCategory: 'Deluxe Room',
            roomView: 'Garden View',
            cost: 38000
          }
        ]
      },
      {
        nightNumber: 5,
        rooms: [
          {
            id: 'r_d5',
            hotel: 'Cinnamon Bentota Beach - Bentota',
            category: '5-Star Luxury',
            meal: 'Half-Board',
            bedType: 'Double (DBL)',
            roomCategory: 'Premium Ocean Room',
            roomView: 'Sea View',
            cost: 52000
          }
        ]
      }
    ];

    setCustomer({
      qno: generateQuoteId(),
      custName: 'Alexander & Sarah Wright',
      custEmail: 'alex.wright@voyagetravel.co.uk',
      custPhone: '+44 7911 123456',
      custCountry: 'United Kingdom',
      custNationality: 'British',
      travelDate: '2026-11-15',
      custNotes: 'Honeymooners. Prefer quiet upper floor rooms, lake/ocean views, vegetarian breakfast.'
    });

    setPax({
      adults: 2,
      child12: 0,
      child5: 0,
      days: demoDays
    });

    setNights(newNights);

    setTransport({
      vehicleType: 'Luxury air-conditioned tourist van',
      vRate: 24000,
      fuelKm: 980,
      fuelAvg: 10,
      fuelPrice: 370,
      drvDay: 3500,
      driverRoom: 2500,
      enablePerDay: true,
      enablePerKm: false,
      kmRate: 0,
      pricingMode: 'auto_lowest'
    });

    setGuide({
      guideType: 'Private English-Speaking Chauffeur Guide',
      guideFee: 4500,
      crewRoom: 3000
    });

    setPricing({
      usdRate: 305,
      toll: 7500,
      waterQty: 120,
      markup: 15,
      discType: 'usd',
      discVal: 50,
      showUsd: true,
      showLkr: true
    });

    setOthers([
      { id: 'o_d1', name: 'Sigiriya Rock Fortress VIP Passes', cost: 16000, unitPrice: 16000, unitPriceUsd: 52, qty: 1, showInQuotation: true, showPriceInQuotation: true, isTicket: true },
      { id: 'o_d2', name: 'Kandy Cultural Dance Tickets', cost: 6000, unitPrice: 6000, unitPriceUsd: 20, qty: 1, showInQuotation: true, showPriceInQuotation: true, isTicket: true },
      { id: 'o_d3', name: 'Scenic Tea Train Tickets (Kandy - Nanu Oya)', cost: 12000, unitPrice: 12000, unitPriceUsd: 39, qty: 1, showInQuotation: true, showPriceInQuotation: true, isTicket: true }
    ]);

    setItinerary({
      greeting: IT_GREET,
      closing: IT_CLOSE,
      days: [
        {
          title: 'Arrival CMB Airport & Transfer to Sigiriya Cultural Triangle',
          acts: 'Warm welcome by Voya Lanka Tours representative with fresh orchid garlands. Scenic drive to Sigiriya through Kurunegala coconut plantations. Evening visit to Dambulla Golden Cave Temple UNESCO complex.',
          stay: 'Aliya Resort & Spa, Sigiriya'
        },
        {
          title: 'Sigiriya Lion Rock Fortress & Village Culinary Experience',
          acts: 'Early morning climb of the iconic 5th-century Sigiriya Rock Fortress. Traditional bullock cart and catamaran lake ride in Hiriwadunna village with authentic Sri Lankan clay-pot lunch. Afternoon relax by the pool overlooking rock views.',
          stay: 'Heritance Kandalama, Dambulla'
        },
        {
          title: 'Dambulla to Sacred City of Kandy via Spice Sanctuary',
          acts: 'Drive south to Kandy via Matale spice gardens. Visit the Temple of the Sacred Tooth Relic (Sri Dalada Maligawa) and stroll around the scenic Kandy Lake. Witness an evening Kandyan traditional drumming and fire-walking cultural show.',
          stay: 'Cinnamon Citadel, Kandy'
        },
        {
          title: 'Scenic Highlands Journey: Kandy to Nuwara Eliya "Little England"',
          acts: 'Breathtaking drive or scenic train journey winding through emerald tea valleys and Ramboda Falls. Guided tour of a functioning colonial tea factory with pure Ceylon tea tasting. Stroll through Gregory Lake and Victoria Park.',
          stay: 'Grand Hotel, Nuwara Eliya'
        },
        {
          title: 'Highlands to Tropical Golden Beaches of Bentota',
          acts: 'Descend through Kitulgala white-water river valleys to the Indian Ocean coast. Check-in at luxury beach resort. Afternoon river safari along the Madu River mangrove tunnels and visit to Kosgoda Sea Turtle Conservation project.',
          stay: 'Cinnamon Bentota Beach, Bentota'
        },
        {
          title: 'Colombo City Tour & Bandaranaike International Airport Departure',
          acts: 'Leisurely beachfront breakfast. Scenic drive to Colombo via Southern Expressway. Brief city orientation tour: Independence Square, Gangaramaya Temple, and shopping at Barefoot/ODEL. Transfer to CMB airport for return flight.',
          stay: 'Departure'
        }
      ]
    });

    showToast('Demo tour itinerary loaded!');
  };

  // Handler: Reset to Empty Details
  const handleReset = () => {
    setCustomer({
      qno: generateQuoteId(),
      custName: '',
      custEmail: '',
      custPhone: '',
      custCountry: '',
      custNationality: '',
      travelDate: '',
      custNotes: ''
    });
    setPax({ adults: 0, child12: 0, child5: 0, days: 0, isGroup: false });
    setNights([]);
    setTransport({
      vehicleType: '',
      vRate: 0,
      fuelKm: 0,
      fuelAvg: 0,
      fuelPrice: 0,
      drvDay: 0,
      driverRoom: 0,
      enablePerDay: true,
      enablePerKm: false,
      kmRate: 0,
      pricingMode: 'auto_lowest'
    });
    setGuide({
      guideType: '',
      guideFee: 0,
      crewRoom: 0
    });
    setPricing(prev => ({
      ...prev,
      toll: 0,
      waterQty: 0,
      markup: 0,
      discType: 'pct',
      discVal: 0,
      showUsd: true,
      showLkr: true
    }));
    setOthers([]);
    setTerms(DEFAULT_TERMS);
    setItinerary({ greeting: '', closing: '', days: [] });
    setVconf({});
    setVoucherNotes({});
    try {
      localStorage.removeItem('voya_lanka_draft_v2');
    } catch (_) {}
    showToast('Quotation details cleared to empty state.');
  };

  // Handler: Save Quotation Record
  const handleSaveQuote = async () => {
    const existingQuote = savedQuotes.find(q => q.id === customer.qno);
    const isExisting = !!existingQuote;
    const record: SavedQuotation = {
      id: customer.qno,
      savedAt: new Date().toISOString(),
      customer: { ...customer },
      pax: { ...pax },
      transport: { ...transport },
      guide: { ...guide },
      pricing: { ...pricing },
      others: JSON.parse(JSON.stringify(others)),
      nights: JSON.parse(JSON.stringify(nights)),
      terms: { ...terms },
      itinerary: JSON.parse(JSON.stringify(itinerary)),
      vconf: { ...vconf },
      isConfirmed: existingQuote?.isConfirmed,
      confirmedAt: existingQuote?.confirmedAt,
      checklist: existingQuote?.checklist,
      finLKR: formatLKR(breakdown.fin),
      finUSD: formatUSD(breakdown.usd),
      finLKRn: Math.round(breakdown.fin),
      finUSDn: Math.round(breakdown.usd * 100) / 100
    };

    setSyncStatus('syncing');

    if (isSupabaseConfigured()) {
      const cloudRes = await saveQuotationToCloud(record, currentUser);
      if (!cloudRes.success) {
        showToast(cloudRes.message);
        setSyncStatus('error');
        return;
      }
    }

    const updated = saveSingleQuote(record);
    setSavedQuotes(updated);

    // Refresh customers list state
    setCustomers(loadCustomers());
    setSyncStatus('connected');

    // Audit Logging
    logActivity({
      action: isExisting ? 'UPDATE_QUOTATION' : 'CREATE_QUOTATION',
      entity_type: 'quotation',
      entity_id: record.id,
      summary: `${isExisting ? 'Updated' : 'Created'} quotation ${record.id} for "${record.customer.custName || 'Valued Guest'}" (${record.pax.adults} Adults, ${record.nights.length} Nights - ${record.finUSD} / ${record.finLKR})`,
      details: {
        quotation_id: record.id,
        customer_name: record.customer.custName,
        customer_email: record.customer.custEmail,
        customer_country: record.customer.custCountry,
        travel_date: record.customer.travelDate,
        adults: record.pax.adults,
        children: record.pax.child12 + record.pax.child5,
        nights_count: record.nights.length,
        total_usd: record.finUSD,
        total_lkr: record.finLKR,
        vehicle_type: record.transport.vehicleType
      },
      user: currentUser
    });

    showToast(`Quotation ${record.id} saved to cloud repository!`);
  };

  // Handler: Save Customer Directly to CRM Database
  const handleSaveCustomerToCRM = async () => {
    if (!customer.custName?.trim()) {
      showToast('Please enter a Customer Full Name before saving to CRM.');
      return;
    }
    upsertCustomerFromQuote(customer, customer.qno);
    setCustomers(loadCustomers());

    logActivity({
      action: 'CREATE_CUSTOMER',
      entity_type: 'customer',
      entity_id: customer.custEmail || customer.custPhone || customer.qno,
      summary: `Saved customer "${customer.custName.trim()}" to CRM directory`,
      details: {
        customer_name: customer.custName,
        email: customer.custEmail,
        phone: customer.custPhone,
        country: customer.custCountry,
        source_quote: customer.qno
      },
      user: currentUser
    });

    showToast(`Customer "${customer.custName.trim()}" saved to CRM Database!`);
  };

  // Handler: Load Saved Quote
  const handleLoadSavedQuote = (saved: SavedQuotation) => {
    setCustomer(saved.customer);
    setPax(saved.pax);
    setTransport(saved.transport);
    setGuide(saved.guide);
    setPricing(saved.pricing);
    setOthers(saved.others || []);
    setNights(saved.nights || []);
    if (saved.terms) setTerms(saved.terms);
    if (saved.itinerary) setItinerary(saved.itinerary);
    if (saved.vconf) setVconf(saved.vconf);
    setVoucherNotes({});
    setActiveChecklistQuote(null);
    setIsSavedModalOpen(false);
    showToast(`Loaded quotation ${saved.id}`);
  };

  // Handler: Save Checklist & Profit Calculation for a Saved Quotation
  const handleSaveChecklist = async (updatedQuote: SavedQuotation) => {
    setSyncStatus('syncing');

    if (isSupabaseConfigured()) {
      const cloudRes = await saveQuotationToCloud(updatedQuote, currentUser);
      if (!cloudRes.success) {
        showToast(cloudRes.message);
        setSyncStatus('error');
        return;
      }
    }

    const updatedList = savedQuotes.some(q => q.id === updatedQuote.id)
      ? savedQuotes.map(q => (q.id === updatedQuote.id ? updatedQuote : q))
      : [updatedQuote, ...savedQuotes];

    setSavedQuotes(updatedList);
    saveQuotesList(updatedList);
    setActiveChecklistQuote(updatedQuote);
    setSyncStatus('connected');

    logActivity({
      action: 'UPDATE_QUOTATION',
      entity_type: 'quotation',
      entity_id: updatedQuote.id,
      summary: `Updated checklist & profit calculation for quotation ${updatedQuote.id} (${updatedQuote.customer?.custName || 'Valued Guest'})`,
      details: {
        quotation_id: updatedQuote.id,
        itinerary_sent: updatedQuote.checklist?.itinerarySent,
        quotation_sent: updatedQuote.checklist?.quotationSent,
        advance_received: updatedQuote.checklist?.advanceReceived,
        advance_currency: updatedQuote.checklist?.advanceCurrency,
        actual_usd_rate: updatedQuote.checklist?.actualUsdRate
      },
      user: currentUser
    });

    showToast(`Checklist & profit calculation saved for ${updatedQuote.id}!`);
  };

  // Handler: Toggle Confirmed status for a Saved Quotation
  const handleToggleConfirmedTour = async (quote: SavedQuotation) => {
    const nextConfirmed = !quote.isConfirmed;
    const updatedQuote: SavedQuotation = {
      ...quote,
      isConfirmed: nextConfirmed,
      confirmedAt: nextConfirmed ? quote.confirmedAt || new Date().toISOString() : undefined
    };

    setSyncStatus('syncing');

    if (isSupabaseConfigured()) {
      const cloudRes = await saveQuotationToCloud(updatedQuote, currentUser);
      if (!cloudRes.success) {
        showToast(cloudRes.message);
        setSyncStatus('error');
        return;
      }
    }

    const updatedList = savedQuotes.some(q => q.id === updatedQuote.id)
      ? savedQuotes.map(q => (q.id === updatedQuote.id ? updatedQuote : q))
      : [updatedQuote, ...savedQuotes];

    setSavedQuotes(updatedList);
    saveQuotesList(updatedList);
    if (activeChecklistQuote?.id === updatedQuote.id) {
      setActiveChecklistQuote(updatedQuote);
    }
    setSyncStatus('connected');

    logActivity({
      action: 'UPDATE_QUOTATION',
      entity_type: 'quotation',
      entity_id: updatedQuote.id,
      summary: `${nextConfirmed ? 'Confirmed' : 'Unconfirmed'} tour ${updatedQuote.id} (${updatedQuote.customer?.custName || 'Valued Guest'})`,
      details: {
        quotation_id: updatedQuote.id,
        is_confirmed: nextConfirmed
      },
      user: currentUser
    });

    showToast(
      nextConfirmed
        ? `Tour ${updatedQuote.id} marked as Confirmed and added to Overall Profit!`
        : `Tour ${updatedQuote.id} unmarked as Confirmed.`
    );
  };

  // Handler: Delete Saved Quote
  const handleDeleteSavedQuote = async (id: string) => {
    if (currentUser && currentUser.role !== 'ADMIN') {
      showToast('Permission denied: Only administrators can delete quotation records.');
      return;
    }

    setSyncStatus('syncing');
    if (isSupabaseConfigured()) {
      const res = await deleteQuotationFromCloud(id);
      if (!res.success) {
        showToast(res.message);
        setSyncStatus('error');
        return;
      }
    }

    const updated = deleteSavedQuote(id);
    setSavedQuotes(updated);
    setSyncStatus('connected');

    logActivity({
      action: 'DELETE_QUOTATION',
      entity_type: 'quotation',
      entity_id: id,
      summary: `Deleted quotation record ${id}`,
      details: { quotation_id: id },
      user: currentUser
    });

    showToast('Quotation deleted.');
  };

  // Handler: Clear All Saved Quotes
  const handleClearAllQuotes = async () => {
    if (currentUser && currentUser.role !== 'ADMIN') {
      showToast('Permission denied: Only administrators can clear quotations history.');
      return;
    }

    setSyncStatus('syncing');
    if (isSupabaseConfigured()) {
      await clearAllQuotationsFromCloud();
    }

    clearAllSavedQuotes();
    setSavedQuotes([]);
    setSyncStatus('connected');

    logActivity({
      action: 'CLEAR_QUOTATIONS',
      entity_type: 'quotation',
      summary: 'Admin cleared all saved quotation records history',
      user: currentUser
    });

    showToast('Saved history cleared.');
  };

  // Handler: Refresh Overnight Stays in Itinerary
  const handleRefreshOvernightStays = () => {
    setItinerary(prev => {
      const updatedDays = prev.days.map((day, idx) => {
        const isLast = idx === prev.days.length - 1;
        if (isLast) return { ...day, stay: 'Departure' };
        const targetRoom = nights[idx]?.rooms?.[0];
        const hotelName = targetRoom ? targetRoom.hotel.replace(/\s+-\s+/, ', ') : '';
        return {
          ...day,
          stay: hotelName || day.stay || 'Partner Hotel'
        };
      });
      return {
        ...prev,
        days: updatedDays
      };
    });
    showToast('Overnight stays refreshed from Accommodation cards!');
  };

  // Handler: Export Quotation PDF
  const handleDownloadPDF = () => {
    try {
      showToast('Generating quotation PDF...');
      const exportData: QuoteExportData = {
        customer,
        pax,
        nights,
        transport,
        guide,
        pricing,
        others,
        terms,
        pricingBreakdown: breakdown,
        company,
        logo,
        generatedBy: formatGeneratedByLabel(currentUser)
      };
      const blob = generateQuotationPDF(exportData);
      const filename = `Voya_Lanka_Quotation_${customer.qno || 'Draft'}.pdf`;
      downloadBlob(blob, filename);

      logActivity({
        action: 'EXPORT_PDF',
        entity_type: 'export',
        entity_id: customer.qno,
        summary: `Exported quotation PDF for ${customer.qno || 'Draft'} (${customer.custName || 'Valued Guest'})`,
        details: { quotation_id: customer.qno, filename, customer: customer.custName },
        user: currentUser
      });

      showToast(`Quotation PDF saved: ${filename}`);
    } catch (err) {
      console.error('PDF generation error:', err);
      showToast('Could not generate PDF. Please try again.');
    }
  };

  // Handler: Export Excel Workbook
  const handleExportExcel = async () => {
    try {
      showToast('Generating Excel workbook (.xlsx)...');
      const exportData: QuoteExportData = {
        customer,
        pax,
        nights,
        transport,
        guide,
        pricing,
        others,
        terms,
        pricingBreakdown: breakdown,
        company,
        logo
      };
      const blob = await buildExcelWorkbookBlob(
        exportData,
        itinerary,
        vconf,
        savedQuotes
      );
      const filename = `Voya_Lanka_Quotation_${customer.qno || 'Draft'}.xlsx`;
      downloadBlob(blob, filename);

      logActivity({
        action: 'EXPORT_EXCEL',
        entity_type: 'export',
        entity_id: customer.qno,
        summary: `Exported multi-sheet Excel workbook for ${customer.qno || 'Draft'}`,
        details: { quotation_id: customer.qno, filename },
        user: currentUser
      });

      showToast(`Excel workbook saved: ${filename}`);
    } catch (err) {
      console.error('Excel export error:', err);
      showToast('Could not generate Excel file.');
    }
  };

  // Handler: Export Room Voucher PDF (supports both base quotation and 5/4/3-Star category options)
  const handleExportVoucher = (nightNumbers: number[], confirmedBy: string, specialNote: string) => {
    if (!activeVoucherNight) return;
    try {
      const sourceNights = voucherOverrideContext ? voucherOverrideContext.nights : nights;
      const activeIdx = activeVoucherNight - 1;
      const targetNight = sourceNights[activeIdx];
      const activeRoom = targetNight?.rooms?.[0];
      const hotelRaw = activeRoom ? activeRoom.hotel : 'Hotel Partner';

      const voucherNightsData: VoucherNightData[] = nightNumbers.map(num => ({
        nightNumber: num,
        rooms: sourceNights[num - 1]?.rooms || []
      }));

      const totalNightsCount = Math.max(0, pax.days - 1);

      const blob = generateVoucherPDF(
        hotelRaw,
        voucherNightsData,
        totalNightsCount,
        customer,
        pax,
        company,
        confirmedBy,
        logo,
        pricing.usdRate || 305,
        formatGeneratedByLabel(currentUser),
        specialNote
      );

      const starTag = voucherOverrideContext ? `_${voucherOverrideContext.star}` : '';
      const filename = `Voya_Lanka_Reservation_Voucher${starTag}_Nights_${nightNumbers.join('_')}_${customer.qno || 'Draft'}.pdf`;
      downloadBlob(blob, filename);

      if (!voucherOverrideContext) {
        setVconf(prev => {
          const updated = { ...prev };
          nightNumbers.forEach(n => {
            updated[n] = confirmedBy;
          });
          return updated;
        });

        setVoucherNotes(prev => {
          const updated = { ...prev };
          nightNumbers.forEach(n => {
            updated[n] = specialNote;
          });
          return updated;
        });
      }

      setIsVoucherModalOpen(false);
      setVoucherOverrideContext(null);

      logActivity({
        action: 'EXPORT_VOUCHER',
        entity_type: 'export',
        entity_id: customer.qno,
        summary: `Generated${voucherOverrideContext ? ` (${voucherOverrideContext.star} option)` : ''} reservation voucher for "${hotelRaw}" (Nights: ${nightNumbers.join(', ')} - Confirmed by: ${confirmedBy})`,
        details: {
          hotel: hotelRaw,
          star_option: voucherOverrideContext?.star || 'base',
          nights: nightNumbers,
          confirmed_by: confirmedBy,
          quotation_id: customer.qno
        },
        user: currentUser
      });

      const toastMsg =
        nightNumbers.length > 1
          ? `Consolidated Reservation Voucher (${nightNumbers.length} Nights) downloaded: ${filename}`
          : `Reservation Voucher downloaded: ${filename}`;

      showToast(toastMsg);
    } catch (err) {
      console.error('Voucher export error:', err);
      showToast('Could not generate voucher PDF.');
    }
  };

  // Handler: Export Selected 5-Star / 4-Star / 3-Star Quotation PDFs
  const handleExportSelectedCategoryQuotations = async (selected: StarCategoryOptionBundle[]) => {
    if (!selected.length) return;
    try {
      showToast(`Exporting ${selected.length} category quotation PDF(s)...`);
      for (let i = 0; i < selected.length; i++) {
        const bundle = selected[i];
        const exportData: QuoteExportData = {
          customer,
          pax,
          nights: bundle.variant.nights,
          transport,
          guide,
          pricing,
          others,
          terms,
          pricingBreakdown: bundle.pricingBreakdown,
          company,
          logo,
          generatedBy: formatGeneratedByLabel(currentUser),
          starCategoryLabel: bundle.variant.targetCategoryLabel
        };
        const blob = generateQuotationPDF(exportData);
        const filename = `Voya_Lanka_Quotation_${customer.qno || 'Draft'}_${bundle.star}.pdf`;
        downloadBlob(blob, filename);
        if (i < selected.length - 1) {
          await new Promise(res => setTimeout(res, 220));
        }
      }

      logActivity({
        action: 'EXPORT_PDF',
        entity_type: 'export',
        entity_id: customer.qno,
        summary: `Exported category quotation PDFs (${selected.map(s => s.star).join(', ')}) for ${customer.qno || 'Draft'}`,
        details: { quotation_id: customer.qno, categories: selected.map(s => s.star) },
        user: currentUser
      });

      showToast(`Downloaded ${selected.length} quotation PDF(s): ${selected.map(s => s.star).join(', ')}`);
    } catch (err) {
      console.error('Category quotation export error:', err);
      showToast('Could not generate category quotation PDF(s).');
    }
  };

  // Handler: Load Preferred Star Category Option into active quotation
  const handleLoadPreferredCategoryOption = (bundle: StarCategoryOptionBundle) => {
    setNights(bundle.variant.nights);
    setItinerary(prev => applyNightsHotelsToItinerary(prev, bundle.variant.nights));
    setIsCategoryOptionsOpen(false);
    showToast(`Loaded ${bundle.variant.targetCategoryLabel} hotels & rates as preferred quotation!`);
  };

  // Handler: Export Itinerary PDF (supports 5-Star, 4-Star, 3-Star, or Current Quotation)
  const handleExportItineraryPDF = async (selections: ItineraryExportSelection[]) => {
    const targets: ItineraryExportSelection[] =
      selections && selections.length > 0 ? selections : ['CURRENT'];
    const partnerHotels = getAllPartnerHotels();

    try {
      showToast(
        targets.length > 1
          ? `Generating ${targets.length} Itinerary PDFs...`
          : 'Generating Itinerary PDF...'
      );

      for (let i = 0; i < targets.length; i++) {
        const sel = targets[i];
        let targetItinerary = itinerary;
        let targetNights = nights;
        let targetStarLabel: string | undefined;
        let filenameSuffix = '';

        if (sel !== 'CURRENT') {
          const variant = buildStarCategoryVariant(
            nights,
            sel,
            hotelRateCards,
            partnerHotels,
            customer.travelDate,
            pricing.usdRate || 305
          );
          targetNights = variant.nights;
          targetItinerary = applyNightsHotelsToItinerary(itinerary, variant.nights);
          targetStarLabel = variant.targetCategoryLabel;
          filenameSuffix = `_${sel}`;
        }

        const exportData: QuoteExportData = {
          customer,
          pax,
          nights: targetNights,
          transport,
          guide,
          pricing,
          others,
          terms,
          pricingBreakdown: breakdown,
          company,
          logo,
          generatedBy: formatGeneratedByLabel(currentUser),
          starCategoryLabel: targetStarLabel
        };

        const blob = await generateItineraryPDF(targetItinerary, exportData);
        const filename = `Voya_Lanka_Itinerary_${customer.qno || 'Draft'}${filenameSuffix}.pdf`;
        downloadBlob(blob, filename);

        if (i < targets.length - 1) {
          await new Promise(res => setTimeout(res, 220));
        }
      }

      logActivity({
        action: 'EXPORT_PDF',
        entity_type: 'export',
        entity_id: customer.qno,
        summary: `Exported tour itinerary PDF (${targets.join(', ')}) for ${customer.qno || 'Draft'}`,
        details: { quotation_id: customer.qno, days_count: itinerary.days.length, options: targets },
        user: currentUser
      });

      showToast(
        targets.length > 1
          ? `Downloaded ${targets.length} Tour Itinerary PDFs (${targets.join(', ')})!`
          : 'Tour Itinerary PDF saved!'
      );
    } catch (err) {
      console.error('Itinerary PDF error:', err);
      showToast('Could not generate Itinerary PDF.');
    }
  };

  const handleSaveTermsAsDefault = () => {
    saveTermsConfig(terms);
    showToast('Terms & Payment conditions saved as default for future quotations.');
  };

  const handleResetTermsToStandard = () => {
    setTerms(DEFAULT_TERMS);
    saveTermsConfig(DEFAULT_TERMS);
    showToast('Standard terms restored.');
  };

  // Compute active night data for Room Voucher modal (respects active category option override)
  const activeNightData = useMemo(() => {
    if (!activeVoucherNight) return { hotelName: '', sameHotelNights: [] as number[] };
    const sourceNights = voucherOverrideContext ? voucherOverrideContext.nights : nights;
    const activeIdx = activeVoucherNight - 1;
    const targetNight = sourceNights[activeIdx];
    const activeRoom = targetNight?.rooms?.[0];
    const hotelName = activeRoom ? activeRoom.hotel : '';

    const sameHotelNights: number[] = [];
    sourceNights.forEach(n => {
      const r = n.rooms[0];
      if (r && r.hotel.trim().toLowerCase() === hotelName.trim().toLowerCase()) {
        sameHotelNights.push(n.nightNumber);
      }
    });

    return { hotelName, sameHotelNights };
  }, [activeVoucherNight, nights, voucherOverrideContext]);

  // If viewing online client proposal via shared link
  if (sharedProposalData) {
    return (
      <OnlineProposalView
        data={sharedProposalData}
        fallbackLogo={logo}
        onBackToEditor={() => {
          setSharedProposalData(null);
          if (window.location.hash.includes('quote=')) {
            window.history.replaceState(null, '', window.location.pathname);
          }
        }}
        showToast={showToast}
      />
    );
  }

  // 2. If session is being verified on initial load
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-300 select-none">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-sky-700 to-teal-600 flex items-center justify-center text-white shadow-xl shadow-sky-950/60 mb-4 animate-pulse">
          <Plane className="w-8 h-8 -rotate-45" />
        </div>
        <h2 className="text-lg font-bold text-slate-100">Voya Lanka Tours (Pvt) Ltd.</h2>
        <p className="text-xs text-amber-400 font-semibold italic tracking-wider mt-0.5">
          MORE THAN A DESTINATION
        </p>
        <div className="flex items-center gap-2 mt-6 text-xs text-slate-400">
          <span className="w-4 h-4 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
          <span>Verifying security session...</span>
        </div>
      </div>
    );
  }

  // 3. If user is not authenticated, show login page and credentials box first!
  if (!currentUser) {
    return (
      <LoginPage
        logo={logo}
        onSuccess={user => {
          setCurrentUser(user);
          loadAllDataFromCloud();
        }}
        showToast={showToast}
      />
    );
  }

  // 4. If previewing online proposal view from generator
  if (isPreviewProposalOpen) {
    return (
      <OnlineProposalView
        data={currentShareableData}
        fallbackLogo={logo}
        onBackToEditor={() => setIsPreviewProposalOpen(false)}
        showToast={showToast}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-sky-500 selection:text-white pb-24">
      {/* Top Navigation & Controls */}
      <Header
        logo={logo}
        savedCount={savedQuotes.length}
        confirmedCount={savedQuotes.filter(q => q.isConfirmed).length}
        customerCount={customers.length}
        currentUser={currentUser}
        syncStatus={syncStatus}
        hotelRatesCount={hotelRateCards.length}
        onOpenHotelRates={() => setIsHotelRatesModalOpen(true)}
        onOpenOverallProfit={() => setIsOverallProfitOpen(true)}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onSignOut={handleSignOut}
        onOpenChangePassword={() => setIsChangePasswordOpen(true)}
        onOpenUserManagement={() => setIsUserManagementOpen(true)}
        onOpenActivityLogs={() => setIsActivityLogsOpen(true)}
        onOpenItinerary={() => setIsItineraryModalOpen(true)}
        onOpenSaved={() => setIsSavedModalOpen(true)}
        onOpenCustomers={() => setIsCustomerDbModalOpen(true)}
        onOpenBackup={() => setIsBackupModalOpen(true)}
        onOpenWhatsAppShare={() => setIsWhatsAppModalOpen(true)}
        onPreviewOnlineProposal={() => setIsPreviewProposalOpen(true)}
        onLoadDemo={handleLoadDemo}
        onReset={handleReset}
        onOpenCompany={() => setIsCompanyModalOpen(true)}
        onDownloadPDF={handleDownloadPDF}
        onExportExcel={handleExportExcel}
        onPrint={() => setIsPrintModalOpen(true)}
        onLogoUpload={async newLogo => {
          if (currentUser && currentUser.role !== 'ADMIN') {
            showToast('Permission denied: Only administrators can update the company logo.');
            return;
          }
          if (isSupabaseConfigured()) {
            const res = await updateCompanySettings(company, newLogo, terms, hotelRateCards);
            if (!res.success) {
              showToast(`Failed to save logo to cloud: ${res.message}`);
              return;
            }
          }
          setLogo(newLogo);
          saveLogo(newLogo);
          logActivity({
            action: 'UPDATE_LOGO',
            entity_type: 'company',
            summary: 'Updated official company logo header asset',
            user: currentUser
          });
          showToast('Company logo updated and synced for all users & PDFs!');
        }}
        onLogoRemove={async () => {
          if (currentUser && currentUser.role !== 'ADMIN') {
            showToast('Permission denied: Only administrators can remove the company logo.');
            return;
          }
          if (isSupabaseConfigured()) {
            const res = await updateCompanySettings(company, null, terms, hotelRateCards);
            if (!res.success) {
              showToast(`Failed to remove logo from cloud: ${res.message}`);
              return;
            }
          }
          setLogo(null);
          saveLogo(null);
          logActivity({
            action: 'REMOVE_LOGO',
            entity_type: 'company',
            summary: 'Removed company logo header asset',
            user: currentUser
          });
          showToast('Company logo removed for all users.');
        }}
      />

      {/* Main Workspace Layout */}
      <main className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Form Sections (8 Cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Section 1: Customer & Traveler Details */}
          <CustomerSection
            customer={customer}
            usdRate={pricing.usdRate}
            customerCount={customers.length}
            onCustomerChange={fields => setCustomer(prev => ({ ...prev, ...fields }))}
            onUsdRateChange={handleUsdRateChange}
            onRegenerateId={handleRegenerateId}
            onOpenCustomerDb={() => setIsCustomerDbModalOpen(true)}
            onSaveToDatabase={handleSaveCustomerToCRM}
            onShareWhatsApp={() => setIsWhatsAppModalOpen(true)}
          />

          {/* Section 2: Pax, Group Size & Tour Duration */}
          <PaxSection
            pax={pax}
            onPaxChange={fields => setPax(prev => ({ ...prev, ...fields }))}
            onDaysChange={handleDaysChange}
          />

          {/* Section 3: Accommodation Breakdown & Room Vouchers */}
          <AccommodationSection
            nights={nights}
            days={pax.days}
            travelDate={customer.travelDate}
            usdRate={pricing.usdRate || 305}
            rateCards={hotelRateCards}
            onOpenRateCardsModal={() => setIsHotelRatesModalOpen(true)}
            onNightsChange={handleNightsChange}
            onOpenVoucher={nightNum => {
              setVoucherOverrideContext(null);
              setActiveVoucherNight(nightNum);
              setIsVoucherModalOpen(true);
            }}
            onSetAllHalfBoard={handleSetAllHalfBoard}
            showToast={showToast}
          />

          {/* Section 4: Vehicle, Mileage & Transport Costing */}
          <TransportationSection
            transport={transport}
            days={pax.days}
            onTransportChange={fields => setTransport(prev => ({ ...prev, ...fields }))}
          />

          {/* Section 5: Guide Services */}
          <GuideSection
            guide={guide}
            days={pax.days}
            onGuideChange={fields => setGuide(prev => ({ ...prev, ...fields }))}
          />

          {/* Section 6: Toll & Other Charges */}
          <ChargesSection
            pricing={pricing}
            others={others}
            onPricingChange={fields => {
              if (fields.usdRate !== undefined) {
                handleUsdRateChange(fields.usdRate);
              } else {
                setPricing(prev => ({ ...prev, ...fields }));
              }
            }}
            onOthersChange={updatedOthers => setOthers(updatedOthers)}
            showToast={showToast}
          />

          {/* Section 7: Terms, Inclusions & Payment */}
          <TermsSection
            terms={terms}
            templateVars={templateVars}
            onTermsChange={fields => setTerms(prev => ({ ...prev, ...fields }))}
            onResetStandard={handleResetTermsToStandard}
            onSaveAsDefault={handleSaveTermsAsDefault}
          />
        </div>

        {/* Right Column: Sticky Pricing Engine (4 Cols) */}
        <div className="lg:col-span-4">
          <PricingSidebar
            pricing={pricing}
            breakdown={breakdown}
            isGroup={pax.isGroup}
            onPricingChange={fields => {
              if (fields.usdRate !== undefined) {
                handleUsdRateChange(fields.usdRate);
              } else {
                setPricing(prev => ({ ...prev, ...fields }));
              }
            }}
            onSaveQuote={handleSaveQuote}
            onDownloadPDF={handleDownloadPDF}
            onPrintQuote={() => setIsPrintModalOpen(true)}
            onExportExcel={handleExportExcel}
            onShareWhatsApp={() => setIsWhatsAppModalOpen(true)}
            onPreviewOnlineProposal={() => setIsPreviewProposalOpen(true)}
            onOpenCategoryOptions={() => setIsCategoryOptionsOpen(true)}
          />
        </div>
      </main>

      {/* Modals */}
      <SavedModal
        isOpen={isSavedModalOpen}
        savedQuotes={savedQuotes}
        currentUser={currentUser}
        onClose={() => setIsSavedModalOpen(false)}
        onOpenChecklist={quote => setActiveChecklistQuote(quote)}
        onToggleConfirmed={handleToggleConfirmedTour}
        onOpenOverallProfit={() => {
          setIsSavedModalOpen(false);
          setIsOverallProfitOpen(true);
        }}
        onLoadQuote={handleLoadSavedQuote}
        onDeleteQuote={handleDeleteSavedQuote}
        onClearAll={handleClearAllQuotes}
      />

      <OverallProfitModal
        isOpen={isOverallProfitOpen}
        savedQuotes={savedQuotes}
        onClose={() => setIsOverallProfitOpen(false)}
        onOpenChecklist={quote => setActiveChecklistQuote(quote)}
        onToggleConfirmed={handleToggleConfirmedTour}
        onOpenSavedModal={() => {
          setIsOverallProfitOpen(false);
          setIsSavedModalOpen(true);
        }}
      />

      <QuotationChecklistModal
        isOpen={!!activeChecklistQuote}
        quote={activeChecklistQuote}
        onClose={() => setActiveChecklistQuote(null)}
        onSaveChecklist={handleSaveChecklist}
        onLoadQuote={handleLoadSavedQuote}
      />

      <CustomerDatabaseModal
        isOpen={isCustomerDbModalOpen}
        currentUser={currentUser}
        onClose={() => setIsCustomerDbModalOpen(false)}
        onSelectCustomer={selectedFields => {
          setCustomer(prev => ({ ...prev, ...selectedFields }));
        }}
        showToast={showToast}
      />

      <DatabaseBackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        showToast={showToast}
      />

      <WhatsAppShareModal
        isOpen={isWhatsAppModalOpen}
        quoteData={currentShareableData}
        onClose={() => setIsWhatsAppModalOpen(false)}
        showToast={showToast}
      />

      <CompanyModal
        isOpen={isCompanyModalOpen}
        company={company}
        currentUser={currentUser}
        onClose={() => setIsCompanyModalOpen(false)}
        onSave={async updatedCo => {
          if (currentUser && currentUser.role !== 'ADMIN') {
            showToast('Permission denied: Only administrators can modify company settings.');
            return;
          }
          setCompany(updatedCo);
          saveCompanyDetails(updatedCo);
          if (isSupabaseConfigured()) {
            await updateCompanySettings(updatedCo, logo, terms, hotelRateCards);
          }
          logActivity({
            action: 'UPDATE_COMPANY',
            entity_type: 'company',
            summary: `Updated company profile details for "${updatedCo.name || 'Voya Lanka Tours'}"`,
            details: {
              company_name: updatedCo.name,
              phone: updatedCo.phone,
              email: updatedCo.email,
              reg_no: updatedCo.reg
            },
            user: currentUser
          });
          showToast('Company details saved to database!');
        }}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={() => {
          loadAllDataFromCloud();
        }}
        showToast={showToast}
      />

      <UserManagementModal
        isOpen={isUserManagementOpen}
        currentUser={currentUser}
        onClose={() => setIsUserManagementOpen(false)}
        showToast={showToast}
      />

      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        currentUser={currentUser}
        onClose={() => setIsChangePasswordOpen(false)}
        showToast={showToast}
      />

      <PasswordRecoveryModal
        isOpen={isPasswordRecoveryOpen}
        onClose={() => setIsPasswordRecoveryOpen(false)}
        showToast={showToast}
      />

      <HotelRatesModal
        isOpen={isHotelRatesModalOpen}
        onClose={() => setIsHotelRatesModalOpen(false)}
        rateCards={hotelRateCards}
        onRateCardsChange={async (cards) => {
          setHotelRateCards(cards);
          saveHotelRatesToLocal(cards);
          if (isSupabaseConfigured()) {
            setSyncStatus('syncing');
            const cloudRes = await saveHotelRatesToCloud(cards, company, terms, logo);
            setSyncStatus(cloudRes.success ? 'connected' : 'error');
            if (!cloudRes.success) {
              showToast(`Saved locally, but cloud sync failed: ${cloudRes.message}`);
            }
          }
          // Automatically sync hotel categories and rates for any already-selected hotels
          if (nights.length > 0 && cards.length > 0) {
            let synced = false;
            const updatedNights = nights.map((night, nIdx) => {
              let nightDate: Date;
              if (customer.travelDate) {
                nightDate = new Date(customer.travelDate + 'T00:00:00');
                if (isNaN(nightDate.getTime())) nightDate = new Date();
              } else {
                nightDate = new Date();
              }
              nightDate.setDate(nightDate.getDate() + ((night.nightNumber || nIdx + 1) - 1));

              return {
                ...night,
                rooms: night.rooms.map(room => {
                  if (!room.hotel) return room;
                  const calc = calculateRoomRate(room, cards, pricing.usdRate || 305, nightDate);
                  if (calc.hotelMatched) {
                    const nextCat = calc.rateCard?.hotelCategory || room.category;
                    if (nextCat !== room.category || (calc.totalUsd > 0 && calc.totalUsd !== room.costUsd)) {
                      synced = true;
                      return {
                        ...room,
                        category: nextCat,
                        ...(calc.totalUsd > 0 ? { costUsd: calc.totalUsd, cost: calc.totalLkr } : {})
                      };
                    }
                  }
                  return room;
                })
              };
            });
            if (synced) {
              handleNightsChange(updatedNights);
            }
          }
        }}
        onApplyToNights={() => {
          let updatedCount = 0;
          const updated = nights.map((night, nIdx) => {
            let nightDate: Date;
            if (customer.travelDate) {
              nightDate = new Date(customer.travelDate + 'T00:00:00');
              if (isNaN(nightDate.getTime())) nightDate = new Date();
            } else {
              nightDate = new Date();
            }
            nightDate.setDate(nightDate.getDate() + ((night.nightNumber || nIdx + 1) - 1));

            return {
              ...night,
              rooms: night.rooms.map(room => {
                if (!room.hotel) return room;
                const calc = calculateRoomRate(room, hotelRateCards, pricing.usdRate || 305, nightDate);
                if (calc.hotelMatched) {
                  updatedCount++;
                  return {
                    ...room,
                    category: calc.rateCard?.hotelCategory || room.category,
                    ...(calc.totalUsd > 0 ? { costUsd: calc.totalUsd, cost: calc.totalLkr } : {})
                  };
                }
                return room;
              })
            };
          });
          handleNightsChange(updated);
          showToast(`Applied hotel rates & categories to ${updatedCount} room(s)!`);
        }}
        showToast={showToast}
      />

      <ActivityLogsModal
        isOpen={isActivityLogsOpen}
        onClose={() => setIsActivityLogsOpen(false)}
        currentUser={currentUser}
        showToast={showToast}
      />

      <ItineraryModal
        isOpen={isItineraryModalOpen}
        itinerary={itinerary}
        customer={customer}
        pax={pax}
        nights={nights}
        onClose={() => setIsItineraryModalOpen(false)}
        onItineraryChange={updatedItin => setItinerary(updatedItin)}
        onRefreshOvernightStays={handleRefreshOvernightStays}
        onSaveWithQuotation={handleSaveQuote}
        onExportItineraryPDF={handleExportItineraryPDF}
      />

      <HotelCategoryOptionsModal
        isOpen={isCategoryOptionsOpen}
        customer={customer}
        pax={pax}
        nights={nights}
        transport={transport}
        guide={guide}
        pricing={pricing}
        others={others}
        rateCards={hotelRateCards}
        onClose={() => setIsCategoryOptionsOpen(false)}
        onExportSelectedQuotations={handleExportSelectedCategoryQuotations}
        onOpenVariantVoucher={(star, variantNights, nightNumber) => {
          setVoucherOverrideContext({ nights: variantNights, star });
          setActiveVoucherNight(nightNumber);
          setIsVoucherModalOpen(true);
        }}
        onLoadPreferredOption={handleLoadPreferredCategoryOption}
        onOpenHotelRatesModal={() => setIsHotelRatesModalOpen(true)}
      />

      <VoucherModal
        isOpen={isVoucherModalOpen}
        nightNumber={activeVoucherNight}
        hotelName={activeNightData.hotelName}
        nightsWithSameHotel={activeNightData.sameHotelNights}
        initialConfirmedBy={
          !voucherOverrideContext && activeVoucherNight ? vconf[activeVoucherNight] || '' : ''
        }
        initialSpecialNote={
          !voucherOverrideContext &&
          activeVoucherNight &&
          voucherNotes[activeVoucherNight] !== undefined
            ? voucherNotes[activeVoucherNight]
            : undefined
        }
        travelDate={customer.travelDate}
        onClose={() => {
          setIsVoucherModalOpen(false);
          setVoucherOverrideContext(null);
        }}
        onExport={handleExportVoucher}
      />

      <PrintModal
        isOpen={isPrintModalOpen}
        customer={customer}
        pax={pax}
        nights={nights}
        transport={transport}
        guide={guide}
        pricing={pricing}
        others={others}
        breakdown={breakdown}
        company={company}
        logo={logo}
        generatedBy={formatGeneratedByLabel(currentUser)}
        onClose={() => setIsPrintModalOpen(false)}
        onTriggerPrint={() => {
          window.print();
        }}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-2xl z-[70] text-xs font-bold animate-in fade-in slide-in-from-bottom-2 duration-200">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
