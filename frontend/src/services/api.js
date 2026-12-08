
const API_BASE =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api';

/**
 * Common API request handler
 */
async function apiRequest(endpoint, options = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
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
    throw new Error(
      data?.detail ||
      data?.message ||
      `API request failed with status ${response.status}`
    );
  }

  return data;
}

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
  grade = ''
) {
  const params = new URLSearchParams();

  if (crop) params.append('crop', crop);
  if (district) params.append('district', district);
  if (market) params.append('market', market);
  if (variety) params.append('variety', variety);
  if (grade) params.append('grade', grade);

  const query = params.toString();

  return apiRequest(`/ml/options${query ? `?${query}` : ''}`);
}
