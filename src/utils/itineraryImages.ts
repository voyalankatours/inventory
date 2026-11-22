import heroBannerImg from '../assets/images/sri_lanka_hero_1795367443901.jpg';
import colomboCityImg from '../assets/images/colombo_city_1795367443551.jpg';
import kandyPinnawalaImg from '../assets/images/kandy_pinnawala_1795367443462.jpg';
import kandyCulturalImg from '../assets/images/kandy_cultural_1795367443466.jpg';
import nuwaraEliyaTeaImg from '../assets/images/nuwara_eliya_tea_1795367443791.jpg';
import ellaNineArchImg from '../assets/images/ella_nine_arch_1795367443506.jpg';
import wildlifeSafariImg from '../assets/images/wildlife_safari_1795367442887.jpg';
import bentotaBeachImg from '../assets/images/bentota_beach_1795367443453.jpg';
import airportDepartureImg from '../assets/images/airport_departure_1795367443171.jpg';
import { ItineraryDay } from '../types';

export interface DestinationPhotoPreset {
  id: string;
  label: string;
  url: string;
  keywords: string[];
}

export const HERO_BANNER_IMAGE_URL = heroBannerImg;

export const DESTINATION_PHOTO_PRESETS: DestinationPhotoPreset[] = [
  {
    id: 'colombo_city',
    label: 'Colombo Skyline & Coast',
    url: colomboCityImg,
    keywords: ['colombo', 'lotus tower', 'galle face', 'arrival', 'bia', 'negombo', 'city tour']
  },
  {
    id: 'kandy_pinnawala',
    label: 'Pinnawala Elephants & River',
    url: kandyPinnawalaImg,
    keywords: ['pinnawala', 'orphanage', 'elephant bathing', 'ma oya']
  },
  {
    id: 'kandy_cultural',
    label: 'Kandyan Cultural Dance & Heritage',
    url: kandyCulturalImg,
    keywords: ['kandy', 'tooth', 'cultural', 'dance', 'peradeniya', 'temple', 'explore kandy']
  },
  {
    id: 'nuwara_eliya_tea',
    label: 'Nuwara Eliya Tea Hills & Waterfalls',
    url: nuwaraEliyaTeaImg,
    keywords: ['nuwara eliya', 'tea', 'ramboda', 'gregory', 'horton', 'single tree', 'nanu oya', 'hatton', 'waterfall', 'hill country']
  },
  {
    id: 'ella_nine_arch',
    label: 'Ella Nine Arch Bridge & Train',
    url: ellaNineArchImg,
    keywords: ['ella', 'nine arch', 'demodara', 'ravana', 'little adam', 'haputale', 'train']
  },
  {
    id: 'wildlife_safari',
    label: 'Wildlife Safari (Udawalawe / Yala)',
    url: wildlifeSafariImg,
    keywords: ['udawalawe', 'yala', 'safari', 'minneriya', 'kaudulla', 'wilpattu', 'transit home', 'wildlife', 'national park']
  },
  {
    id: 'bentota_beach',
    label: 'Bentota / Southern Coast & Beach',
    url: bentotaBeachImg,
    keywords: ['bentota', 'kosgoda', 'galle', 'mirissa', 'unawatuna', 'weligama', 'hikkaduwa', 'madu', 'turtle', 'beach', 'coastal', 'trinco', 'pasikudah', 'arugam']
  },
  {
    id: 'sri_lanka_hero',
    label: 'Sigiriya & Cultural Triangle Montage',
    url: heroBannerImg,
    keywords: ['sigiriya', 'dambulla', 'polonnaruwa', 'anuradhapura', 'lion rock', 'pidurangala', 'cultural triangle']
  },
  {
    id: 'airport_departure',
    label: 'Airport Departure Sunset',
    url: airportDepartureImg,
    keywords: ['departure', 'airport', 'fly', 'flight schedule', 'farewell', 'homebound']
  }
];

const FALLBACK_CYCLE_IDS = [
  'colombo_city',
  'kandy_pinnawala',
  'kandy_cultural',
  'nuwara_eliya_tea',
  'ella_nine_arch',
  'wildlife_safari',
  'bentota_beach'
];

export function matchPresetForDay(
  day: Pick<ItineraryDay, 'title' | 'acts' | 'stay' | 'photoPresetId'>,
  dayIndex: number,
  totalDays: number
): DestinationPhotoPreset {
  if (day.photoPresetId) {
    const explicit = DESTINATION_PHOTO_PRESETS.find(p => p.id === day.photoPresetId);
    if (explicit) return explicit;
  }

  const hay = `${day.title || ''} ${day.acts || ''} ${day.stay || ''}`.toLowerCase();
  const isLastDay = totalDays > 1 && dayIndex === totalDays - 1;

  if (
    isLastDay ||
    /\b(departure|airport departure|departure flight|depart sri lanka|fly back)\b/.test(hay)
  ) {
    return DESTINATION_PHOTO_PRESETS.find(p => p.id === 'airport_departure')!;
  }

  // Priority-ordered matching so specific experiences match cleanly
  const priorityOrder = [
    'kandy_pinnawala',
    'ella_nine_arch',
    'nuwara_eliya_tea',
    'wildlife_safari',
    'kandy_cultural',
    'bentota_beach',
    'sri_lanka_hero',
    'colombo_city'
  ];

  // For Day 1 Colombo arrival or explicit Explore Colombo, pick Colombo
  if (dayIndex === 0 && /\b(arrival|colombo|bia)\b/.test(hay) && !/\b(kandy|sigiriya|dambulla)\b/.test(hay)) {
    return DESTINATION_PHOTO_PRESETS.find(p => p.id === 'colombo_city')!;
  }

  for (const presetId of priorityOrder) {
    const preset = DESTINATION_PHOTO_PRESETS.find(p => p.id === presetId);
    if (!preset) continue;
    if (preset.keywords.some(kw => hay.includes(kw))) {
      return preset;
    }
  }

  const fallbackId = FALLBACK_CYCLE_IDS[dayIndex % FALLBACK_CYCLE_IDS.length];
  return DESTINATION_PHOTO_PRESETS.find(p => p.id === fallbackId) || DESTINATION_PHOTO_PRESETS[0];
}

export function resolveDayPhotoUrl(
  day: Pick<ItineraryDay, 'title' | 'acts' | 'stay' | 'photoUrl' | 'photoPresetId'>,
  dayIndex: number,
  totalDays: number
): string {
  if (day.photoUrl && day.photoUrl.trim()) {
    return day.photoUrl.trim();
  }
  return matchPresetForDay(day, dayIndex, totalDays).url;
}

export interface RenderedPdfImage {
  dataUrl: string;
  width: number;
  height: number;
}

const imageRenderCache = new Map<string, RenderedPdfImage>();

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = err => reject(err);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export async function renderDayThumbnailForPdf(
  src: string,
  targetW = 420,
  targetH = 315
): Promise<RenderedPdfImage | null> {
  const cacheKey = `thumb:${targetW}x${targetH}:${src}`;
  const cached = imageRenderCache.get(cacheKey);
  if (cached) return cached;

  try {
    const img = await loadHtmlImage(src);
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White card backing around rounded corners
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);

    // Clip to crisp rounded thumbnail
    ctx.save();
    drawRoundedRectPath(ctx, 2, 2, targetW - 4, targetH - 4, 22);
    ctx.clip();

    // Cover-fit preserving aspect ratio
    const imgRatio = (img.naturalWidth || 4) / (img.naturalHeight || 3);
    const boxRatio = targetW / targetH;
    let drawW = targetW;
    let drawH = targetH;
    let dx = 0;
    let dy = 0;
    if (imgRatio > boxRatio) {
      drawW = targetH * imgRatio;
      dx = (targetW - drawW) / 2;
    } else {
      drawH = targetW / imgRatio;
      dy = (targetH - drawH) / 2;
    }
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();

    // Subtle crisp frame border
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    drawRoundedRectPath(ctx, 2, 2, targetW - 4, targetH - 4, 22);
    ctx.stroke();

    const result: RenderedPdfImage = {
      dataUrl: canvas.toDataURL('image/jpeg', 0.86),
      width: targetW,
      height: targetH
    };
    imageRenderCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn('Could not render day thumbnail for PDF:', err);
    return null;
  }
}

export async function renderHeroBannerForPdf(
  targetW = 1488,
  targetH = 420
): Promise<RenderedPdfImage | null> {
  const cacheKey = `hero:${targetW}x${targetH}:${heroBannerImg}`;
  const cached = imageRenderCache.get(cacheKey);
  if (cached) return cached;

  try {
    const img = await loadHtmlImage(heroBannerImg);
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Soft sky-tinted background
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, targetW, targetH);

    // Shift scenic hero slightly right so left headline sits in open bright sky
    const imgRatio = (img.naturalWidth || 16) / (img.naturalHeight || 9);
    const drawW = Math.max(targetW * 0.82, targetH * imgRatio);
    const drawH = drawW / imgRatio;
    const dx = targetW - drawW;
    const dy = (targetH - drawH) * 0.32;

    ctx.drawImage(img, dx, dy, drawW, drawH);

    // Smooth left-to-right fade into bright sky/white for bold headline readability
    const leftFade = ctx.createLinearGradient(0, 0, targetW * 0.56, 0);
    leftFade.addColorStop(0, 'rgba(248, 250, 252, 1)');
    leftFade.addColorStop(0.55, 'rgba(248, 250, 252, 0.92)');
    leftFade.addColorStop(0.82, 'rgba(248, 250, 252, 0.45)');
    leftFade.addColorStop(1, 'rgba(248, 250, 252, 0)');
    ctx.fillStyle = leftFade;
    ctx.fillRect(0, 0, targetW * 0.58, targetH);

    // Gentle bottom fade into page canvas
    const bottomFade = ctx.createLinearGradient(0, targetH * 0.72, 0, targetH);
    bottomFade.addColorStop(0, 'rgba(248, 250, 252, 0)');
    bottomFade.addColorStop(1, 'rgba(248, 250, 252, 1)');
    ctx.fillStyle = bottomFade;
    ctx.fillRect(0, targetH * 0.72, targetW, targetH * 0.28);

    const result: RenderedPdfImage = {
      dataUrl: canvas.toDataURL('image/jpeg', 0.88),
      width: targetW,
      height: targetH
    };
    imageRenderCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn('Could not render hero banner for PDF:', err);
    return null;
  }
}

export function compressUploadedDayPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxW = 720;
        const maxH = 540;
        const scale = Math.min(1, maxW / (img.naturalWidth || maxW), maxH / (img.naturalHeight || maxH));
        const w = Math.max(1, Math.round((img.naturalWidth || maxW) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || maxH) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
