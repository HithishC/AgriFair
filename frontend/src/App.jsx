
import React, { useEffect, useRef, useState } from 'react';
import {
  Sprout,
  ShoppingBasket,
  ShieldCheck,
  MapPin,
  ArrowUpRight,
  BarChart3,
  Check,
  RotateCcw,
  AlertCircle,
  Plus,
  X,
  Menu,
  Globe2,
} from 'lucide-react';

import {
  checkPriceFairness,
  getMlOptions,
  getCurrentUser,
  logoutAccount,
  getMarketplaceProducts,
  getCart,
  addCartItem
} from './services/api';
import { AccountPage, MarketplacePage, FarmerPage, BuyerCartPage, BuyerOrdersPage, BuyerDashboardPage, ProfilePage } from './RolePages.jsx';
import HistoricalPricesPage from './HistoricalPricesPage.jsx';
import HomeExperience from './HomeExperience.jsx';

const CROP_ALIASES = {
  tomato: 'Tomato',
  tomatoes: 'Tomato',
  onion: 'Onion',
  onions: 'Onion',
  potato: 'Potato',
  potatoes: 'Potato',
  brinjal: 'Brinjal',
  brinjals: 'Brinjal',
  'green chilli': 'Green Chilli',
  'green chillies': 'Green Chilli',
  'green chili': 'Green Chilli',
  'green chilies': 'Green Chilli'
};

const emptyMlOptions = {
  supported_crops: [],
  districts: [],
  markets: [],
  varieties: [],
  grades: []
};

function normalizeCropName(value) {
  const cleaned = String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

  return CROP_ALIASES[cleaned] || String(value || '').trim();
}

const normalizeCrop = (value) => {
  const cropAliases = {
    tomatoes: 'Tomato',
    tomato: 'Tomato',
    onions: 'Onion',
    onion: 'Onion',
    potatoes: 'Potato',
    potato: 'Potato',
    brinjals: 'Brinjal',
    brinjal: 'Brinjal',
    'green chillies': 'Green Chilli',
    'green chili': 'Green Chilli',
    'green chilies': 'Green Chilli',
    'green chilli': 'Green Chilli'
  };

  return cropAliases[value.trim().toLowerCase()] || value.trim();
};  

function App() {
  const [page, setPage] = useState('Home');
  const [homepageProducts, setHomepageProducts] = useState([]);
  const [homepageProductsLoading, setHomepageProductsLoading] = useState(false);
  const [homepageProductsError, setHomepageProductsError] = useState('');
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBootstrapError, setAuthBootstrapError] = useState('');
  const [authRole, setAuthRole] = useState('buyer');
  const [authMode, setAuthMode] = useState('login');
  const [cartVersion, setCartVersion] = useState(0);
  const [serverCartCount, setServerCartCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const authCheckGeneration = useRef(0);
  const hasNavigatedRef = useRef(false);

  const [price, setPrice] = useState('');
  const [crop, setCrop] = useState('');
  const [location, setLocation] = useState('');

  const [district, setDistrict] = useState('');
  const [market, setMarket] = useState('');
  const [variety, setVariety] = useState('');
  const [grade, setGrade] = useState('');

  const [mlOptions, setMlOptions] = useState(emptyMlOptions);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState('');

  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [recentlyAdded, setRecentlyAdded] = useState(null);

  // Let the hero copy and page shell paint before fetching the large 3D scene.
  useEffect(() => {
    const generation = ++authCheckGeneration.current;
    let active = true;
    getCurrentUser().then((data) => {
      if (!active || authCheckGeneration.current !== generation) return;
      const account = data?.authenticated ? data.user : null;
      setUser(account);
      setAuthBootstrapError('');
      if (!account) return;
      setPage((currentPage) => !hasNavigatedRef.current && currentPage === 'Home' ? 'Dashboard' : currentPage);
    }).catch((error) => {
      if (active && authCheckGeneration.current === generation) {
        setUser(null);
        setAuthBootstrapError(`Your existing session could not be checked. You can still sign in or browse. ${error.message}`);
      }
    }).finally(() => {
      if (active && authCheckGeneration.current === generation) setAuthReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authReady || page !== 'Home') return undefined;

    let active = true;
    setHomepageProductsLoading(true);
    setHomepageProductsError('');
    getMarketplaceProducts()
      .then((data) => {
        if (active) setHomepageProducts(data.products || []);
      })
      .catch((error) => {
        if (active) {
          setHomepageProducts([]);
          setHomepageProductsError(error.message);
        }
      })
      .finally(() => {
        if (active) setHomepageProductsLoading(false);
      });

    return () => { active = false; };
  }, [authReady, page]);

  const acceptLogin = (account, destination) => {
    authCheckGeneration.current += 1;
    setAuthBootstrapError('');
    setUser(account);
    setAuthReady(true);
    setPage(destination);
    setCartVersion((version) => version + 1);
  };

  const handleLogout = async () => {
    try {
      await logoutAccount();
      authCheckGeneration.current += 1;
      setUser(null);
      setAuthBootstrapError('');
      setAuthReady(true);
      setPage('Home');
      setServerCartCount(0);
    } catch (err) {
      window.alert(`Unable to sign out. Please try again. ${err.message}`);
    }
  };

  useEffect(() => {
    if (!user) return undefined;
    const expireSession = () => {
      authCheckGeneration.current += 1;
      setUser(null);
      setAuthReady(true);
      setAuthRole('buyer');
      setAuthMode('login');
      setPage('Account');
      setServerCartCount(0);
    };
    window.addEventListener('agrifair:session-expired', expireSession);
    return () => window.removeEventListener('agrifair:session-expired', expireSession);
  }, [user]);
  useEffect(() => {
    if (user?.role !== 'buyer') { setServerCartCount(0); return; }
    let active = true;
    getCart().then((data) => { if (active) setServerCartCount((data.items || []).length); }).catch(() => { if (active) setServerCartCount(0); });
    return () => { active = false; };
  }, [user, cartVersion]);

  // Load cascading ML dropdown options whenever a parent selection changes.
  useEffect(() => {
    if (user?.role !== 'farmer' || page !== 'Fair Price Analysis') {
      setMlOptions(emptyMlOptions);
      setOptionsLoading(false);
      setOptionsError('');
      return undefined;
    }

    let active = true;

    async function loadOptions() {
      setOptionsLoading(true);
      setOptionsError('');
      setMlOptions((current) => ({
        ...current,
        districts: [],
        markets: [],
        varieties: [],
        grades: []
      }));

      try {
        const data = await getMlOptions(
          crop || undefined,
          district || undefined,
          market || undefined,
          variety || undefined,
          undefined,
        );

        if (!active) return;

        const crops = Array.isArray(data?.supported_crops)
          ? data.supported_crops
          : [];

        setMlOptions({
          supported_crops: crops,
          districts: Array.isArray(data?.districts) ? data.districts : [],
          markets: Array.isArray(data?.markets) ? data.markets : [],
          varieties: Array.isArray(data?.varieties) ? data.varieties : [],
          grades: Array.isArray(data?.grades) ? data.grades : []
        });
      } catch (err) {
        if (active) {
          setOptionsError(
            err?.message || 'Unable to load matching market options. Please check the backend.'
          );
          setMlOptions((current) => ({
            ...current,
            districts: [],
            markets: [],
            varieties: [],
            grades: []
          }));
        }
      } finally {
        if (active) {
          setOptionsLoading(false);
        }
      }
    }

    loadOptions();

    return () => {
      active = false;
    };
  }, [crop, district, market, variety, user, page]);

  useEffect(() => {
    if (recentlyAdded === null) return undefined;

    const timeoutId = window.setTimeout(
      () => setRecentlyAdded(null),
      1400
    );

    return () => window.clearTimeout(timeoutId);
  }, [recentlyAdded]);

  const cartCount = user?.role === 'buyer' ? serverCartCount : 0;

  const navigate = (destination) => {
    hasNavigatedRef.current = true;
    let nextDestination = destination;
    if (destination === 'Profile' && !user) {
      setAuthRole('buyer');
      setAuthMode('login');
      nextDestination = 'Account';
    } else if (['Fair Price Analysis', 'My Products'].includes(destination) && user?.role !== 'farmer') {
      if (user?.role === 'buyer') {
        nextDestination = 'Marketplace';
      } else {
        setAuthRole('farmer');
        setAuthMode('login');
        nextDestination = 'Account';
      }
    }
    setPage(nextDestination);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (user?.role === 'buyer' && ['Fair Price Analysis', 'My Products'].includes(page)) {
      setPage('Marketplace');
    } else if (authReady && !user && page === 'Fair Price Analysis') {
      setAuthRole('farmer');
      setAuthMode('login');
      setPage('Account');
    }
  }, [page, user, authReady]);

  const openMarketplace = () => navigate('Marketplace');

  const addToCart = (product) => {
    if (!user) {
      setAuthRole('buyer');
      setAuthMode('login');
      navigate('Account');
      return;
    }
    if (user.role !== 'buyer') return;
    if (!product.id) return openMarketplace();
    addCartItem(product.id, 1)
      .then(() => {
        setCartVersion((version) => version + 1);
        setRecentlyAdded(product.id);
      })
      .catch((err) => window.alert(err.message));
  };

  const runCheck = async (event) => {
  event.preventDefault();

  const cleanCrop = normalizeCrop(crop);
  const cleanLocation = location.trim();
  const listedPrice = Number(price);

  if (!mlOptions.supported_crops.includes(cleanCrop)) {
    setError('This crop does not have sufficiently recent mandi data for a live fairness check.');
    return;
  }

  if (
    !cleanLocation ||
    !district ||
    !market ||
    !variety ||
    !grade ||
    !Number.isFinite(listedPrice) ||
    listedPrice <= 0
  ) {
    setError('Please complete all crop details and enter a valid price.');
    return;
  }

  setBusy(true);
  setError('');
  setResult(null);

  try {
    const response = await checkPriceFairness({
      crop: cleanCrop,
      location: cleanLocation,
      district: district.trim(),
      market: market.trim(),
      variety: variety.trim(),
      grade: grade.trim(),
      listed_price: listedPrice,
      unit: 'kg'
    });

    setResult(response);
  } catch (err) {
    setError(
      err?.message ||
      'Unable to check the price. Please make sure the backend is running.'
    );
  } finally {
    setBusy(false);
  }
};

const resetPriceCheck = () => {
    setCrop('');
    setLocation('');
    setPrice('');
    setDistrict('');
    setMarket('');
    setVariety('');
    setGrade('');
    setResult(null);
    setError('');
  };

  const selectExampleCrop = (item) => {
    setCrop(item);
    setDistrict('');
    setMarket('');
    setVariety('');
    setGrade('');
    setResult(null);
    setError('');
  };

  const roleNavigation = user?.role === 'farmer'
    ? ['Dashboard', 'Marketplace', 'Fair Price Analysis', 'Historical Prices', 'My Products', 'Profile']
    : user?.role === 'buyer'
      ? ['Dashboard', 'Marketplace', 'Historical Prices', 'Cart', 'My Orders', 'Profile']
      : ['Marketplace', 'Historical Prices'];
  const renderNavigation = () => (
    roleNavigation.map((item) => (
      <button
        key={item}
        className={page === item ? 'active' : ''}
        aria-current={page === item ? 'page' : undefined}
        onClick={() =>
          item === 'Marketplace'
            ? openMarketplace()
            : navigate(item)
        }
      >
        {item}
      </button>
    ))
  );

  return (
    <div className="app">
      <header className="topbar">
        <button
          className="brand"
          onClick={() => navigate('Home')}
          aria-label="AgriFair home"
        >
          <span className="brand-mark">
            <Sprout size={23} />
          </span>
          <span className="brand-word">agri<span>fair.</span></span>
        </button>

        <nav className={`nav-links ${mobileMenuOpen ? 'nav-open' : ''}`}>
          {renderNavigation()}
        </nav>

        <div className="header-actions">
          {user?.role !== 'farmer' && <button
            className="cart-nav"
            onClick={() => {
              if (!user) { setAuthRole('buyer'); setAuthMode('login'); navigate('Account'); }
              else navigate('Cart');
            }}
            aria-label={`Shopping cart with ${cartCount} items`}
          >
            <ShoppingBasket size={18} />
            <span>Basket</span>
            <b>{cartCount}</b>
          </button>}
          {user ? <button className="account-header-button" onClick={handleLogout}>Sign out</button> : <button className="account-header-button" onClick={() => { setAuthRole('buyer'); setAuthMode('login'); navigate('Account'); }}>Sign in</button>}

          <button
            className="mobile-menu-button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      <main className="main-content">
        {authBootstrapError && <div className="auth-bootstrap-notice" role="status"><span>{authBootstrapError}</span><button onClick={() => setAuthBootstrapError('')} aria-label="Dismiss session status">Dismiss</button></div>}
        {page === 'Home' && <HomeExperience
          products={homepageProducts}
          productsLoading={homepageProductsLoading}
          productsError={homepageProductsError}
          user={user}
          onNavigate={navigate}
          onSignIn={() => {
            setAuthRole('buyer');
            setAuthMode('login');
            navigate('Account');
          }}
          onStart={(role = 'buyer') => {
            if (user) { navigate('Dashboard'); return; }
            setAuthRole(role);
            setAuthMode('register');
            navigate('Account');
          }}
        />}

        {page === 'Account' && <AccountPage role={authRole} onRole={setAuthRole} mode={authMode} onMode={setAuthMode} onLogin={(account) => acceptLogin(account, 'Dashboard')} onCancel={() => navigate('Home')} />}

        {page === 'Marketplace' && <MarketplacePage user={user} onNeedBuyer={() => { setAuthRole('buyer'); setAuthMode('login'); navigate('Account'); }} onCartChanged={() => setCartVersion((v) => v + 1)} />}
        {page === 'Fair Price Analysis' && user?.role === 'farmer' && (
          <section className="inner-page price-page compact-price-page">
            <div className="inner-page-intro price-intro"><span className="section-kicker">PRICE TRANSPARENCY / FARMER TOOLS</span><h1>Know the value.<br/><em>Trust the reference.</em></h1><p>Compare your entered selling price with the saved model's mandi benchmark and the latest recorded market observations. The fairness band remains the backend's existing plus or minus ten percent.</p></div>
            <div className="price-check-layout">
              <form className="price-form" onSubmit={runCheck}>
                <div className="price-form-heading"><span className="form-kicker">FAIR PRICE CHECK</span><span className="price-step-number">01</span></div>
                <p className="price-form-description">Choose an exact crop and mandi combination, then enter your farm location and selling price in INR/kg.</p>
                <label><span>Crop</span><select value={crop} onChange={(event) => selectExampleCrop(event.target.value)} required disabled={optionsLoading || !mlOptions.supported_crops.length}><option value="">{optionsLoading ? 'Loading crops?' : 'Select crop'}</option>{mlOptions.supported_crops.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label><span>District</span><select value={district} onChange={(event) => { setDistrict(event.target.value); setMarket(''); setVariety(''); setGrade(''); setResult(null); }} required disabled={!crop || optionsLoading}><option value="">Select district</option>{mlOptions.districts.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label><span>Market / APMC</span><select value={market} onChange={(event) => { setMarket(event.target.value); setVariety(''); setGrade(''); setResult(null); }} required disabled={!district || optionsLoading}><option value="">Select market</option>{mlOptions.markets.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label><span>Variety</span><select value={variety} onChange={(event) => { setVariety(event.target.value); setGrade(''); setResult(null); }} required disabled={!market || optionsLoading}><option value="">Select variety</option>{mlOptions.varieties.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label><span>Grade</span><select value={grade} onChange={(event) => { setGrade(event.target.value); setResult(null); }} required disabled={!variety || optionsLoading}><option value="">Select grade</option>{mlOptions.grades.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label><span>Farm location</span><input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Village, district" required/></label>
                <label><span>Your selling price (INR/kg)</span><input type="number" min="0.01" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="Enter price" required/></label>
                {optionsError && <p className="role-error" role="alert">{optionsError}</p>}
                {!optionsLoading && !mlOptions.supported_crops.length && <p className="price-options-message" role="status">{optionsError || 'No eligible recent mandi combinations are available for fairness analysis.'}</p>}
                <button type="submit" className="yellow-button full price-submit" disabled={busy || optionsLoading || !!optionsError}>{busy ? 'ANALYSING?' : 'CHECK FAIR PRICE'} <ArrowUpRight size={17}/></button>
                {error && <p className="role-error" role="alert">{error}</p>}
                <p className="price-form-footnote"><ShieldCheck size={15}/>The result is an experimental historical mandi reference, not a live quote or guaranteed selling price.</p>
              </form>
              <div className="price-result price-report-panel" aria-live="polite"><div className="price-report-top"><span className="form-kicker">AGRIFAIR / FAIR PRICE REPORT</span><span className="report-indicator"><span/> PRICE FAIRNESS</span></div>{busy ? <div className="result-placeholder"><div className="result-loader"/><h3>Comparing market references.</h3><p>Checking the selected mandi combination?</p></div> : result ? <PriceResult result={result} onReset={resetPriceCheck}/> : <div className="result-placeholder"><div className="result-graphic"><BarChart3 size={38}/></div><span>YOUR PRICE REPORT</span><h3>Your analysis appears here.</h3><p>Enter your proposed price to see the backend benchmark, tolerance range and recommendation.</p><div className="report-placeholder-bottom"><span>LISTED PRICE</span><span>HISTORICAL REFERENCE</span><span>FAIRNESS BAND</span></div></div>}</div>
            </div>
          </section>
        )}

        {page === 'Dashboard' && user?.role === 'farmer' && <FarmerPage user={user} onNavigate={navigate} />}
        {page === 'My Products' && user?.role === 'farmer' && <FarmerPage user={user} view="products" onNavigate={navigate} />}
        {page === 'Dashboard' && user?.role === 'buyer' && <BuyerDashboardPage user={user} onNavigate={navigate} />}
        {page === 'Historical Prices' && <HistoricalPricesPage user={user} />}
        {page === 'Profile' && user && <ProfilePage user={user} onUpdated={setUser} />}
        {authReady && page === 'Dashboard' && !user && <AccountPage role="farmer" onRole={setAuthRole} mode={authMode} onMode={setAuthMode} onLogin={(account) => acceptLogin(account, 'Dashboard')} onCancel={() => navigate('Home')} />}
        {page === 'Cart' && user?.role === 'buyer' && <BuyerCartPage user={user} cartVersion={cartVersion} onCartChanged={() => setCartVersion((v) => v + 1)} onContinue={openMarketplace} onOrders={() => navigate('My Orders')} />}
        {authReady && page === 'Cart' && !user && <AccountPage role="buyer" onRole={setAuthRole} mode={authMode} onMode={setAuthMode} onLogin={(account) => acceptLogin(account, 'Cart')} onCancel={() => navigate('Marketplace')} />}
        {page === 'Cart' && user?.role === 'farmer' && <section className="inner-page"><div className="inner-page-intro"><span className="section-kicker">FARMER ACCOUNT</span><h1>Buyer basket<br/><em>not available.</em></h1><p>Shopping and checkout are available to buyer accounts.</p></div></section>}
        {page === 'My Orders' && user?.role === 'buyer' && <BuyerOrdersPage />}
        {authReady && page === 'My Orders' && !user && <AccountPage role="buyer" onRole={setAuthRole} mode={authMode} onMode={setAuthMode} onLogin={(account) => acceptLogin(account, 'My Orders')} onCancel={() => navigate('Home')} />}
        {page === 'My Orders' && user?.role === 'farmer' && <section className="inner-page"><div className="inner-page-intro"><span className="section-kicker">BUYER ACCOUNT</span><h1>Order history<br/><em>is separate.</em></h1><p>Buyer order history is available after signing in with a buyer account.</p></div></section>}
      </main>

      <footer className="footer">
        <div className="footer-main">
          <div className="footer-brand">
            <button className="brand footer-logo" onClick={() => navigate('Home')}>
              <span className="brand-mark"><Sprout size={23} /></span>
              <span className="brand-word">agri<span>fair.</span></span>
            </button>
            <p>
              A little more fairness in every field.
              A little more connection in every market.
            </p>
          </div>

          <div className="footer-nav">
            <span>EXPLORE</span>
            <button onClick={() => navigate('Home')}>Home</button>
            <button onClick={openMarketplace}>Marketplace</button>
            {authReady && user?.role !== 'buyer' && <button onClick={() => navigate('Fair Price Analysis')}>Fair Price Analysis</button>}
            {user?.role === 'farmer' && <button onClick={() => navigate('Dashboard')}>Dashboard</button>}
          </div>

          <div className="footer-note">
            <span>OUR PROMISE</span>
            <strong>Good food.<br />Fairer futures.</strong>
            <span className="footer-leaf"><Globe2 size={25} /></span>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© 2026 AGRIFAIR. PROJECT DEMONSTRATION.</span>
          <span>MADE FOR A FAIRER AGRICULTURAL FUTURE.</span>
        </div>
      </footer>
    </div>
  );
}

function ProductGrid({ products, addToCart, recentlyAdded }) {
  return (
    <div className="product-grid">
      {products.map((product, index) => (
        <article className="product-card" key={product.id}>
          <div className="product-image">
            <img
              src={product.image}
              alt={product.name}
              loading="lazy"
              onError={(event) => {
                event.currentTarget.hidden = true;
                event.currentTarget.parentElement.classList.add('image-fallback');
              }}
            />

            <span className="product-image-fallback" aria-hidden="true">
              {product.emoji}
            </span>

            <span className="product-category">{product.category}</span>
            <span className="product-index">
              {String(index + 1).padStart(2, '0')}
            </span>
          </div>

          <div className="product-info">
            <div className="product-info-top">
              <span>FROM {product.location.toUpperCase()}</span>
              <span>{product.emoji}</span>
            </div>

            <h3>{product.name}</h3>

            <div className="product-farmer">
              <span>{product.farmer}</span>
              <span>
                <MapPin size={13} /> {product.location}
              </span>
            </div>

            <div className="product-bottom">
              <div className="product-price">
                <strong>₹{product.price}</strong>
                <span>/{product.unit}</span>
              </div>

              <button
                className={`add-button ${
                  recentlyAdded === product.id ? 'added' : ''
                }`}
                onClick={() => addToCart(product)}
                aria-label={`Add ${product.name} to cart`}
              >
                {recentlyAdded === product.id ? (
                  <><Check size={15} /> ADDED</>
                ) : (
                  <><Plus size={15} /> ADD</>
                )}
              </button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function Step({ number, icon, title, description }) {
  return (
    <article className="step-card">
      <div className="step-card-top">
        <span>{number}</span>
        <span className="step-icon">{icon}</span>
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      <span className="step-card-line" />
    </article>
  );
}

function PriceResult({ result, onReset }) {
  const isUnavailable =
    result?.prediction_available === false ||
    String(result?.status || '').toUpperCase() === 'UNAVAILABLE';

  const rawStatus =
    result?.status ??
    result?.price_status ??
    result?.fairness_status ??
    '';

  const normalizedStatus = String(rawStatus).toLowerCase();

  let statusType = 'unknown';
  let statusLabel = 'STATUS UNAVAILABLE';

  if (isUnavailable) {
    statusType = 'unavailable';
    statusLabel = 'DATA UNAVAILABLE';
  } else if (normalizedStatus.includes('over')) {
    statusType = 'overpriced';
    statusLabel = 'OVERPRICED';
  } else if (normalizedStatus.includes('under')) {
    statusType = 'underpriced';
    statusLabel = 'UNDERPRICED';
  } else if (normalizedStatus.includes('fair')) {
    statusType = 'fair';
    statusLabel = 'FAIR';
  }

  return (
    <div className={`price-result-content status-${statusType}`}>
      <div className={`price-status-banner status-${statusType}`}>
        <div className="price-status-icon">
          {statusType === 'fair' ? (
            <Check size={24} />
          ) : (
            <AlertCircle size={24} />
          )}
        </div>

        <div>
          <span>PRICE FAIRNESS RESULT</span>
          <h2>{statusLabel}</h2>
        </div>
      </div>

      {!isUnavailable && result?.prediction_available && <div className="fairness-comparison" aria-label="Price comparison">
        <div><span>Your listed price</span><strong>{formatResultValue(result.listed_price_per_kg)}</strong><small>INR per kg</small></div>
        <div className="fairness-reference"><span>AgriFair reference</span><strong>{formatResultValue(result.reference_price_per_kg)}</strong><small>INR per kg</small></div>
        <div><span>Latest mandi observed</span><strong>{formatResultValue(result.latest_observed_price_per_kg)}</strong><small>{result.latest_observation_date || 'INR per kg'}</small></div>
      </div>}

      <div className="result-heading-row">
        <div>
          <span className="form-kicker">PRICE CHECK RESULT</span>
          <h2>
            {isUnavailable ? 'No reliable prediction.' : 'Analysis complete.'}
          </h2>
        </div>

        <span className={`result-check-icon status-${statusType}`}>
          {statusType === 'fair' ? (
            <Check size={20} />
          ) : (
            <AlertCircle size={20} />
          )}
        </span>
      </div>

      {isUnavailable && (
        <p className="price-form-description">
          {result?.message ||
            'The model cannot provide a reliable comparison for this crop and market right now.'}
        </p>
      )}

      {result?.prediction_available || isUnavailable ? (
        <div className="result-fields">
          {[
            ['Crop', result.crop],
            ['District', result.district],
            ['Market', result.market],
            ['Variety', result.variety],
            ['Grade', result.grade],
            ["Farmer's listed price (INR/kg)", result.listed_price_per_kg],
            ['Predicted reference price (INR/kg)', result.reference_price_per_kg],
            ['Latest observed mandi price (INR/kg)', result.latest_observed_price_per_kg],
            ['Latest observation date', result.latest_observation_date],
            ['Difference from reference (INR/kg)', result.difference_per_kg],
            ['Percentage deviation', result.difference_percent == null ? null : `${result.difference_percent}%`],
            ['Lower acceptable threshold (INR/kg)', result.lower_price_per_kg],
            ['Upper acceptable threshold (INR/kg)', result.upper_price_per_kg],
            ['Final fairness status', statusLabel]
          ].map(([label, value]) => (
            <div className="result-field" key={label}>
              <span>{label}</span>
              <strong>{formatResultValue(value)}</strong>
            </div>
          ))}
        </div>
      ) : null}

      <p className="price-form-description">
        {result?.explanation || result?.message || 'The backend did not provide a fairness explanation.'}
      </p>
      {result?.recommendation && <div className="fairness-recommendation"><span>RECOMMENDATION</span><p>{result.recommendation}</p></div>}

      <button className="result-reset" onClick={onReset}>
        <RotateCcw size={15} />
        CHECK ANOTHER PRICE
      </button>
    </div>
  );
}

function formatResultLabel(value) {
  return String(value)
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (character) => character.toUpperCase());
}

function formatResultValue(value) {
  if (value === null || value === undefined) return '—';

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (Array.isArray(value)) {
    return value.join(', ');
  }

  if (typeof value === 'object') {
    return JSON.stringify(value);
  }

  return String(value);
}

export default App;
