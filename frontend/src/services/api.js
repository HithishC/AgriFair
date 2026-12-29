
const DEFAULT_API_BASE = typeof window === 'undefined'
  ? 'http://127.0.0.1:8000/api'
  : `${window.location.protocol}//${window.location.hostname}:8000/api`;
const API_BASE = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, '');
let currentUserRequest = null;

/**
 * Common API request handler
 */
async function apiRequest(endpoint, options = {}) {
  let response;
  const multipart = typeof FormData !== 'undefined' && options.body instanceof FormData;

  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
      headers: {
        ...(!multipart ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    throw new Error(
      'Cannot connect to the backend. Please check whether the FastAPI server is running.'
    );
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
    if (
      response.status === 401 &&
      !endpoint.startsWith('/auth/')
    ) {
      window.dispatchEvent(new Event('agrifair:session-expired'));
    }
    throw error;
  }

  return data;
}

export async function registerAccount(role, payload) {
  return apiRequest(`/auth/register/${role}`, { method: 'POST', body: JSON.stringify(payload) });
}
export async function loginAccount(role, payload) {
  return apiRequest(`/auth/login/${role}`, { method: 'POST', body: JSON.stringify(payload) });
}
export async function logoutAccount() { return apiRequest('/auth/logout', { method: 'POST' }); }
export function getCurrentUser() {
  if (!currentUserRequest) {
    currentUserRequest = apiRequest('/auth/me').finally(() => {
      currentUserRequest = null;
    });
  }
  return currentUserRequest;
}
export async function getMarketplaceProducts(query = '') {
  return apiRequest(`/products${query ? `?${query}` : ''}`);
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
 * Get historical price prediction
 */
export async function getHistoricalPrediction(payload) {
  return apiRequest('/ml/historical-prediction', {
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
  grade = '',
  historical = false
) {
  const params = new URLSearchParams();

  if (crop) params.append('crop', crop);
  if (district) params.append('district', district);
  if (market) params.append('market', market);
  if (variety) params.append('variety', variety);
  if (grade) params.append('grade', grade);

  const query = params.toString();

  const endpoint = historical ? '/ml/historical-options' : '/ml/options';
  return apiRequest(`${endpoint}${query ? `?${query}` : ''}`);
}
