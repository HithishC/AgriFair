
const DEFAULT_API_BASE = typeof window === 'undefined'
  ? 'http://127.0.0.1:8000/api'
  : `${window.location.protocol}//${window.location.hostname}:8000/api`;
const API_BASE = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, '');
let currentUserRequest = null;
const inFlightRequests = new Map();

const unauthenticatedResult = () => ({ authenticated: false, user: null });

/**
 * Common API request handler
 */
async function performApiRequest(endpoint, options = {}) {
  let response;
  const multipart = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const method = (options.method || 'GET').toUpperCase();
  const { timeoutMs = 20000, ...requestOptions } = options;

  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...requestOptions,
      credentials: 'include',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        ...(!multipart ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new Error('The backend took too long to respond. Please try again.');
    }
    throw new Error(
      'Cannot connect to the backend. Please check whether the FastAPI server is running.'
    );
  }

  const isSessionProbe = method === 'GET' && endpoint === '/auth/me';
  if (isSessionProbe && response.status === 401) {
    return unauthenticatedResult();
  }

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error('The server returned an invalid response.');
  }

  if (!response.ok) {
    const error = new Error(
      data?.detail ||
      data?.message ||
      `API request failed with status ${response.status}`
    );
    error.status = response.status;
    const protectedRequest = !endpoint.startsWith('/auth/') || (method === 'PATCH' && endpoint === '/auth/me');
    if (response.status === 401 && protectedRequest) {
      window.dispatchEvent(new Event('agrifair:session-expired'));
    }
    throw error;
  }

  return data;
}

function apiRequest(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET') return performApiRequest(endpoint, options);

  const requestKey = `GET:${endpoint}`;
  if (inFlightRequests.has(requestKey)) return inFlightRequests.get(requestKey);
  const request = performApiRequest(endpoint, options)
    .finally(() => inFlightRequests.delete(requestKey));
  inFlightRequests.set(requestKey, request);
  return request;
}

export async function registerAccount(role, payload) {
  return apiRequest(`/auth/register/${role}`, { method: 'POST', body: JSON.stringify(payload) });
}
export async function loginAccount(role, payload) {
  return apiRequest(`/auth/login/${role}`, { method: 'POST', body: JSON.stringify(payload) });
}
export async function logoutAccount() {
  return apiRequest('/auth/logout', { method: 'POST' });
}
export function getCurrentUser() {
  if (!currentUserRequest) {
    currentUserRequest = apiRequest('/auth/me').then((data) => ({
      authenticated: Boolean(data?.user),
      user: data?.user || null,
    })).finally(() => {
      currentUserRequest = null;
    });
  }
  return currentUserRequest;
}
export async function getMarketplaceProducts(query = '') {
  return apiRequest(`/products${query ? `?${query}` : ''}`);
}
export async function updateProfile(payload) {
  return apiRequest('/auth/me', { method: 'PATCH', body: JSON.stringify(payload) });
}
export async function getHistoricalSummary() { return apiRequest('/historical/summary'); }
export async function getHistoricalOptions(filters = {}) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return apiRequest(`/historical/options${params.size ? `?${params}` : ''}`);
}
export async function getHistoricalPrices(filters = {}) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return apiRequest(`/historical/prices${params.size ? `?${params}` : ''}`);
}
export async function uploadHistoricalCsv(file, priceUnit, onProgress) {
  const form = new FormData();
  form.append('file', file);
  form.append('price_unit', priceUnit);
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `${API_BASE}/historical/upload`);
    request.withCredentials = true;
    request.timeout = 120000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error('Cannot connect to the backend. Please check whether the FastAPI server is running.'));
    request.ontimeout = () => reject(new Error('The upload took too long. Please try again.'));
    request.onload = () => {
      let data;
      try { data = JSON.parse(request.responseText); } catch { reject(new Error('The server returned an invalid response.')); return; }
      if (request.status < 200 || request.status >= 300) { reject(new Error(data?.detail || `Upload failed with status ${request.status}`)); return; }
      resolve(data);
    };
    request.send(form);
  });
}
export function mediaUrl(path) {
  if (!path) return '';
  if (/^https:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}
export async function getFarms() { return apiRequest('/farms'); }
export async function getFarm(id) { return apiRequest(`/farms/${id}`); }
export async function getFarmerFarm() { return apiRequest('/farmer/farm-profile'); }
export async function saveFarmerFarm(payload) {
  return apiRequest('/farmer/farm-profile', { method: 'PUT', body: JSON.stringify(payload) });
}
async function uploadImage(endpoint, file) {
  const body = new FormData();
  body.append('file', file);
  return apiRequest(endpoint, { method: 'POST', body });
}
export async function uploadProductImage(id, file) {
  return uploadImage(`/farmer/products/${id}/image`, file);
}
export async function uploadFarmCover(file) {
  return uploadImage('/farmer/farm-profile/cover-image', file);
}
export async function deleteFarmCover() {
  return apiRequest('/farmer/farm-profile/cover-image', { method: 'DELETE' });
}
export async function uploadFarmPhoto(file) {
  return uploadImage('/farmer/farm-profile/photos', file);
}
export async function deleteFarmPhoto(id) {
  return apiRequest(`/farmer/farm-profile/photos/${id}`, { method: 'DELETE' });
}
export async function getFarmerProducts() { return apiRequest('/farmer/products'); }
export async function createFarmerProduct(payload) {
  return apiRequest('/farmer/products', { method: 'POST', body: JSON.stringify(payload) });
}
export async function updateFarmerProduct(id, payload) {
  return apiRequest(`/farmer/products/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
}
export async function deleteFarmerProduct(id) {
  return apiRequest(`/farmer/products/${id}`, { method: 'DELETE' });
}
export async function getFarmerSummary() { return apiRequest('/farmer/summary'); }
export async function getFarmerOrders() { return apiRequest('/farmer/orders'); }
export async function getFarmerMarketInsights() { return apiRequest('/farmer/market-insights'); }
export async function setFarmerOrderStatus(id, status) {
  return apiRequest(`/farmer/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
}
export async function getCart() { return apiRequest('/cart'); }
export async function addCartItem(product_id, quantity_kg) {
  return apiRequest('/cart/items', { method: 'POST', body: JSON.stringify({ product_id, quantity_kg }) });
}
export async function updateCartItem(id, quantity_kg) {
  return apiRequest(`/cart/items/${id}`, { method: 'PUT', body: JSON.stringify({ quantity_kg }) });
}
export async function removeCartItem(id) { return apiRequest(`/cart/items/${id}`, { method: 'DELETE' }); }
export async function checkoutOrder(delivery_address, payment_method = 'COD_DEMO') {
  return apiRequest('/orders', { method: 'POST', body: JSON.stringify({ delivery_address, payment_method }) });
}
export async function getBuyerOrders() { return apiRequest('/orders'); }

/**
 * Check price fairness
 */
export async function checkPriceFairness(payload) {
  return apiRequest('/prices/fairness-check', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Get marketplace products
 */
export async function getProducts() {
  return apiRequest('/products');
}

/**
 * Get dynamic ML dropdown options.
 *
 * Dropdown sequence:
 * Crop -> District -> Market -> Variety -> Grade
 */
export async function getMlOptions(
  crop = '',
  district = '',
  market = '',
  variety = '',
  grade = ''
) {
  const params = new URLSearchParams();

  if (crop) params.append('crop', crop);
  if (district) params.append('district', district);
  if (market) params.append('market', market);
  if (variety) params.append('variety', variety);
  if (grade) params.append('grade', grade);

  const query = params.toString();

  const requestKey = `/ml/options${query ? `?${query}` : ''}`;
  return apiRequest(requestKey, { timeoutMs: 120000 });
}
