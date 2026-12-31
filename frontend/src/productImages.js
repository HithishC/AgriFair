import { mediaUrl } from './services/api';

const PHOTO_IDS = {
  tomato: 'photo-1546094096-0df4bcaaa337',
  onion: 'photo-1508747703725-719777637510',
  potato: 'photo-1518977676601-b53f82aba655',
  'green chilli': 'photo-1588252303782-cb80119abd6d',
  'green chili': 'photo-1588252303782-cb80119abd6d',
  brinjal: 'photo-1651339674958-e6e4d5675d35',
  beans: 'photo-1594282486552-05b4d80fbb9f',
  banana: 'photo-1571771894821-ce9b6c11b08e',
  mango: 'photo-1553279768-865429fa0078',
};
const FALLBACK_PHOTO = 'photo-1542838132-92c53300491e';

export function cropImageUrl(crop, fallback = false) {
  const normalized = String(crop || '').trim().toLowerCase().replace(/s$/, '');
  const id = fallback ? FALLBACK_PHOTO : PHOTO_IDS[normalized] || FALLBACK_PHOTO;
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=78`;
}

export function productImage(product) {
  const source = product?.image_url || product?.image;
  return source ? mediaUrl(source) : cropImageUrl(product?.crop);
}

export function handleProductImageError(event, crop) {
  const image = event.currentTarget;
  if (!image.dataset.genericFallback) {
    image.dataset.genericFallback = 'true';
    image.src = cropImageUrl(crop, true);
    return;
  }
  image.hidden = true;
  image.parentElement?.classList.add('image-unavailable');
}

