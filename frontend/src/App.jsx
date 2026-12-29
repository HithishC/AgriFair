
import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sprout,
  ShoppingBasket,
  TrendingUp,
  ShieldCheck,
  MapPin,
  Search,
  ArrowUpRight,
  Trash2,
  Store,
  BarChart3,
  Tractor,
  Check,
  SlidersHorizontal,
  RotateCcw,
  AlertCircle,
  Minus,
  Plus,
  X,
  Menu,
  ArrowDown,
  Globe2,
  PackageCheck,
  HeartHandshake
} from 'lucide-react';

import {
  checkPriceFairness,
  getMlOptions,
  getHistoricalPrediction,
  getCurrentUser,
  logoutAccount,
  getCart,
  addCartItem
} from './services/api';
import { AccountPage, MarketplacePage, FarmerPage, BuyerCartPage, BuyerOrdersPage } from './RolePages.jsx';

const FarmScene = lazy(() => import('./FarmScene.jsx'));
const HistoricalPriceChart = lazy(() => import('./HistoricalPriceChart.jsx'));

const demoProducts = [
  {
    id: 1,
    name: 'Fresh Tomatoes',
    farmer: 'Ravi Farm',
    location: 'Mysuru, Karnataka',
    price: 22,
    unit: 'kg',
    category: 'Vegetables',
    emoji: '🍅',
    image: 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=900'
  },
  {
    id: 2,
    name: 'Red Onions',
    farmer: 'Lakshmi Farms',
    location: 'Mandya, Karnataka',
    price: 28,
    unit: 'kg',
    category: 'Vegetables',
    emoji: '🧅',
    image: 'https://images.unsplash.com/photo-1508747703725-719777637510?w=900'
  },
  {
    id: 3,
    name: 'Green Bananas',
    farmer: 'Namma Thota',
    location: 'Hunsur, Karnataka',
    price: 36,
    unit: 'kg',
    category: 'Fruits',
    emoji: '🍌',
    image: 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=900'
  },
  {
    id: 4,
    name: 'Potatoes',
    farmer: 'Sri Sai Farm',
    location: 'Nanjangud, Karnataka',
    price: 25,
    unit: 'kg',
    category: 'Vegetables',
    emoji: '🥔',
    image: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=900'
  },
  {
    id: 5,
    name: 'Fresh Carrots',
    farmer: 'Green Valley Farm',
    location: 'Hassan, Karnataka',
    price: 32,
    unit: 'kg',
    category: 'Vegetables',
    emoji: '🥕',
    image: 'https://images.unsplash.com/photo-1445282768818-728615cc910a?w=900'
  },
  {
    id: 6,
    name: 'Sweet Oranges',
    farmer: 'Mango Grove',
    location: 'Chikkaballapur, Karnataka',
    price: 45,
    unit: 'kg',
    category: 'Fruits',
    emoji: '🍊',
    image: 'https://images.unsplash.com/photo-1547514701-42782101795e?w=900'
  },
  {
    id: 7,
    name: 'Fresh Brinjal',
    farmer: 'Anand Farms',
    location: 'Tumakuru, Karnataka',
    price: 30,
    unit: 'kg',
    category: 'Vegetables',
    emoji: '🍆',
    image: 'https://images.unsplash.com/photo-1604321272882-07c73743be32?w=900&auto=format&fit=crop'
  },
  {
    id: 8,
    name: 'Ripe Papaya',
    farmer: 'Namma Thota',
    location: 'Mysuru, Karnataka',
    price: 40,
    unit: 'kg',
    category: 'Fruits',
    emoji: '🍈',
    image: 'https://images.unsplash.com/photo-1517282009859-f000ec3b26fe?w=900'
  }
];

const navigationItems = [
  'Home',
  'Marketplace',
  'Price Fairness',
  'Farmer Dashboard'
];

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
  const [farmSceneReady, setFarmSceneReady] = useState(false);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authRole, setAuthRole] = useState('buyer');
  const [authMode, setAuthMode] = useState('login');
  const [cartVersion, setCartVersion] = useState(0);
  const [serverCartCount, setServerCartCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const authCheckGeneration = useRef(0);

  const [cart, setCart] = useState([]);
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
  const [predictionMode, setPredictionMode] = useState('live');
  const [predictionDate, setPredictionDate] = useState('');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [recentlyAdded, setRecentlyAdded] = useState(null);
  const [checkoutComplete, setCheckoutComplete] = useState(false);

  const [customer, setCustomer] = useState({
    name: '',
    phone: '',
    address: ''
  });

  // Let the hero copy and page shell paint before fetching the large 3D scene.
  useEffect(() => {
    const generation = ++authCheckGeneration.current;
    let active = true;
    getCurrentUser().then((data) => {
      if (!active || authCheckGeneration.current !== generation) return;
      setUser(data.user);
      setPage(data.user.role === 'farmer' ? 'Farmer Dashboard' : 'Marketplace');
    }).catch(() => {
      if (active && authCheckGeneration.current === generation) setUser(null);
    }).finally(() => {
      if (active && authCheckGeneration.current === generation) setAuthReady(true);
    });
    return () => { active = false; };
  }, []);

  const acceptLogin = (account, destination) => {
    authCheckGeneration.current += 1;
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
    getCart().then((data) => { if (active) setServerCartCount((data.items || []).reduce((sum, item) => sum + Number(item.quantity_kg), 0)); }).catch(() => { if (active) setServerCartCount(0); });
    return () => { active = false; };
  }, [user, cartVersion]);

  // Load cascading ML dropdown options whenever a parent selection changes.
  useEffect(() => {
    if (user?.role !== 'farmer') {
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
          predictionMode === 'historical'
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
  }, [crop, district, market, variety, predictionMode, user]);

  useEffect(() => {
    if (recentlyAdded === null) return undefined;

    const timeoutId = window.setTimeout(
      () => setRecentlyAdded(null),
      1400
    );

    return () => window.clearTimeout(timeoutId);
  }, [recentlyAdded]);

  const cartCount = user?.role === 'buyer' ? serverCartCount : cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const cartTotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  const navigate = (destination) => {
    let nextDestination = destination;
    if (['Price Fairness', 'Farmer Dashboard'].includes(destination) && user?.role !== 'farmer') {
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
    if (user?.role === 'buyer' && ['Price Fairness', 'Farmer Dashboard'].includes(page)) {
      setPage('Marketplace');
    } else if (authReady && !user && page === 'Price Fairness') {
      setAuthRole('farmer');
      setAuthMode('login');
      setPage('Account');
    }
  }, [page, user, authReady]);

  const openMarketplace = () => {
    setSearch('');
    setCategory('All');
    navigate('Marketplace');
  };

  const addToCart = (product) => {
    if (!user) {
      setAuthRole('buyer');
      setAuthMode('login');
      navigate('Account');
      return;
    }
    if (user.role !== 'buyer') return;
    if (!product.farmer_id) {
      openMarketplace();
      return;
    }
    if (product.id && !String(product.id).startsWith('demo-')) {
      addCartItem(product.id, 1)
        .then(() => setCartVersion((version) => version + 1))
        .catch((err) => window.alert(err.message));
      return;
    }
    setCart((current) => {
      const existing = current.find(
        (item) => item.id === product.id
      );

      if (existing) {
        return current.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...current, { ...product, quantity: 1 }];
    });

    setRecentlyAdded(product.id);
    setCheckoutComplete(false);
  };

  const updateQuantity = (productId, change) => {
    setCart((current) =>
      current
        .map((item) =>
          item.id === productId
            ? { ...item, quantity: item.quantity + change }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (productId) => {
    setCart((current) =>
      current.filter((item) => item.id !== productId)
    );
  };

  const handleCheckout = (event) => {
    event.preventDefault();
    if (!cart.length) return;

    setCheckoutComplete(true);
    setCart([]);
    setCustomer({ name: '', phone: '', address: '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Updated ML price-check function.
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

  const runHistoricalCheck = async (event) => {
  event.preventDefault();

  const cleanCrop = normalizeCrop(crop);

  if (
    !mlOptions.supported_crops.includes(cleanCrop) ||
    !district ||
    !market ||
    !variety ||
    !grade ||
    !predictionDate
  ) {
    setError('Please complete all crop and market details and select a past prediction date.');
    return;
  }

  const selectedDate = new Date(`${predictionDate}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (Number.isNaN(selectedDate.getTime()) || selectedDate >= today) {
    setError('Choose a date before today. Historical prediction does not accept today or future dates.');
    return;
  }

  setBusy(true);
  setError('');
  setResult(null);

  try {
    const response = await getHistoricalPrediction({
      crop: cleanCrop,
      district: district.trim(),
      market: market.trim(),
      variety: variety.trim(),
      grade: grade.trim(),
      prediction_date: predictionDate
    });

    setResult(response);
  } catch (err) {
    setError(err?.message || 'Unable to generate the historical prediction. Please check the backend.');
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
    setPredictionDate('');
    setResult(null);
    setError('');
  };

  const switchPredictionMode = (nextMode) => {
    if (nextMode === predictionMode) return;
    setPredictionMode(nextMode);
    setCrop('');
    setDistrict('');
    setMarket('');
    setVariety('');
    setGrade('');
    setMlOptions(emptyMlOptions);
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

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return demoProducts.filter((product) => {
      const matchesSearch = [
        product.name,
        product.farmer,
        product.location,
        product.category
      ].join(' ').toLowerCase().includes(query);

      const matchesCategory =
        category === 'All' || product.category === category;

      return matchesSearch && matchesCategory;
    });
  }, [search, category]);

  const roleNavigation = user?.role === 'farmer'
    ? ['Home', 'Marketplace', 'Price Fairness', 'Farmer Dashboard']
    : user?.role === 'buyer'
      ? ['Home', 'Marketplace', 'My Orders']
      : ['Home', 'Marketplace'];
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
        {page === 'Home' && (
          <>
            <section className="home-hero">
              <div className="hero-topline">
                <span>GOOD FOOD. GOOD PEOPLE. GOOD BUSINESS.</span>
                <span className="hero-location">
                  <MapPin size={13} /> MADE FOR INDIAN AGRICULTURE
                </span>
              </div>

              <div className="hero-title-wrap">
                <h1>
                  A fair deal
                  <br />
                  <span>for every</span>
                  <br />
                  <em>harvest.</em>
                </h1>

                <div className="hero-side-note">
                  <span className="side-note-star">✳</span>
                  <p>
                    The marketplace that brings the people who grow
                    food closer to the people who enjoy it.
                  </p>
                  <button
                    className="round-arrow"
                    onClick={() => document.getElementById('our-story')?.scrollIntoView({ behavior: 'smooth' })}
                    aria-label="Scroll to our story"
                  >
                    <ArrowDown size={20} />
                  </button>
                </div>
              </div>

              <div className="hero-image-stage">
                <div className="hero-image-copy">
                  <span>01 / FROM THE FIELD</span>
                  <strong>Freshness has<br />a starting point.</strong>
                </div>

                <div className="hero-image-main" onPointerEnter={() => setFarmSceneReady(true)}>
                  {farmSceneReady ? (
                    <Suspense fallback={<div className="farm-scene-loading" aria-label="Loading farm scene" />}>
                      <FarmScene />
                    </Suspense>
                  ) : (
                    <div className="farm-scene-loading" aria-label="Loading farm scene" />
                  )}
                </div>

                <div className="hero-sticker">
                  <span>GROWN WITH CARE</span>
                  <Sprout size={27} />
                  <strong>FAIR BY<br />NATURE.</strong>
                </div>

                <div className="hero-image-bottom">
                  <span>FARM TO MARKET</span>
                  <span>TRANSPARENCY IN EVERY TRANSACTION ↗</span>
                </div>
              </div>

              <div className="hero-bottom-row">
                <p>Better connections. Fairer prices. Stronger farms.</p>
                <button className="text-link" onClick={openMarketplace}>
                  EXPLORE THE MARKETPLACE <ArrowUpRight size={16} />
                </button>
              </div>
            </section>

            <section className="ticker-strip" aria-label="AgriFair values">
              <div className="ticker-track">
                {Array.from({ length: 2 }).map((_, index) => (
                  <div className="ticker-group" key={index}>
                    <span>FAIR PRICES</span><i>✳</i>
                    <span>FRESH PRODUCE</span><i>✳</i>
                    <span>FARMER FIRST</span><i>✳</i>
                    <span>BETTER CONNECTIONS</span><i>✳</i>
                  </div>
                ))}
              </div>
            </section>

            <section className="story-section" id="our-story">
              <div className="section-kicker">
                <span>02 / WHY AGRIFAIR</span>
                <span>OUR POINT OF VIEW</span>
              </div>

              <div className="story-layout">
                <h2>
                  Food connects us.
                  <br />
                  <em>Fairness should too.</em>
                </h2>

                <div className="story-copy">
                  <span className="story-symbol">✳</span>
                  <p>
                    The journey from a farm to a kitchen should create
                    value for everyone. AgriFair is built to make that
                    journey more transparent — helping farmers reach
                    buyers and helping buyers understand the value
                    behind every harvest.
                  </p>
                  {authReady && user?.role !== 'buyer' && <button className="dark-link" onClick={() => navigate('Price Fairness')}>
                    DISCOVER PRICE FAIRNESS <ArrowUpRight size={16} />
                  </button>}
                </div>
              </div>

              <div className="story-photo-grid">
                <div className="story-photo story-photo-large">
                  <img
                    src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1200"
                    alt="Green agricultural fields"
                    loading="lazy"
                  />
                  <span>IT STARTS WITH THE LAND.</span>
                </div>

                <div className="story-photo story-photo-small">
                  <img
                    src="https://images.unsplash.com/photo-1595855759920-86582396756a?w=900"
                    alt="Freshly harvested vegetables"
                    loading="lazy"
                  />
                  <span>IT ENDS WITH BETTER CONNECTIONS.</span>
                </div>
              </div>
            </section>

            <section className="manifesto-section">
              <div className="manifesto-decoration">✳</div>
              <span className="section-kicker">03 / WHAT WE BELIEVE</span>
              <h2>
                The people behind
                <br />
                our food deserve
                <br />
                <em>a fair share.</em>
              </h2>
              <p>
                Less distance between the grower and the buyer.
                More clarity in the price. More value in every harvest.
              </p>
            </section>

            <section className="produce-section">
              <div className="section-kicker">
                <span>04 / STRAIGHT FROM THE SOURCE</span>
                <span>THE MARKETPLACE</span>
              </div>

              <div className="produce-heading">
                <h2>
                  Good things
                  <br />
                  <em>are growing.</em>
                </h2>
                <div>
                  <p>
                    Discover a selection of fresh produce from our
                    sample farmer listings.
                  </p>
                  <button className="dark-link" onClick={openMarketplace}>
                    VIEW ALL PRODUCE <ArrowUpRight size={16} />
                  </button>
                </div>
              </div>

              <ProductGrid
                products={demoProducts.slice(0, 3)}
                addToCart={addToCart}
                recentlyAdded={recentlyAdded}
              />

              <div className="produce-footnote">
                <span>FRESH PICKS / 001—003</span>
                <span>DEMO LISTINGS · NOT LIVE INVENTORY</span>
              </div>
            </section>

            {authReady && user?.role !== 'buyer' && <section className="fairness-feature">
              <div className="fairness-feature-image">
                <img
                  src="https://images.unsplash.com/photo-1542838132-92c53300491e?w=1200"
                  alt="Fresh produce arranged at a market"
                  loading="lazy"
                />
                <span className="image-stamp">KNOW<br />YOUR<br />PRICE.</span>
              </div>

              <div className="fairness-feature-copy">
                <span className="section-kicker">05 / THE FAIR PRICE PROJECT</span>
                <h2>
                  A price
                  <br />
                  should tell
                  <br />
                  <em>the truth.</em>
                </h2>
                <p>
                  A fair market starts with better information.
                  Check a crop's listed price against the AgriFair
                  price-check service and make more informed decisions.
                </p>
                <button className="yellow-button" onClick={() => navigate('Price Fairness')}>
                  CHECK PRICE FAIRNESS <ArrowUpRight size={18} />
                </button>
                <div className="fairness-feature-note">
                  <ShieldCheck size={18} />
                  <span>TRANSPARENCY IS GOOD FOR EVERYONE.</span>
                </div>
              </div>
            </section>}

            <section className="steps-section">
              <div className="section-kicker">
                <span>06 / THE AGRIFAIR WAY</span>
                <span>THREE SIMPLE STEPS</span>
              </div>

              <h2>From field to fair deal.</h2>

              <div className="steps-grid">
                <Step
                  number="01"
                  icon={<Store size={25} />}
                  title="Find your produce"
                  description="Explore produce listed by farmers and local sellers."
                />
                {user?.role === 'buyer' ? <Step
                  number="02"
                  icon={<ShoppingBasket size={25} />}
                  title="Build your basket"
                  description="Choose fresh produce and place your order directly with farmers."
                /> : authReady && <Step
                  number="02"
                  icon={<BarChart3 size={25} />}
                  title="Know the price"
                  description="Use price intelligence to understand the value of a crop."
                />}
                <Step
                  number="03"
                  icon={<HeartHandshake size={25} />}
                  title="Make a connection"
                  description="Build your basket and support a more connected food system."
                />
              </div>
            </section>

            <section className="closing-section">
              <div className="closing-mark">✳</div>
              <span>GROWING A BETTER WAY FORWARD</span>
              <h2>
                Let's make
                <br />
                fairness <em>grow.</em>
              </h2>
              <button className="closing-button" onClick={openMarketplace}>
                COME ON IN <ArrowUpRight size={18} />
              </button>
              <div className="closing-bottom">
                <span>FARMERS FIRST. ALWAYS.</span>
                <span>AGRIFAIR / INDIA</span>
              </div>
            </section>
          </>
        )}

        {authReady && page === 'Account' && <AccountPage role={authRole} onRole={setAuthRole} mode={authMode} onMode={setAuthMode} onLogin={(account) => acceptLogin(account, account.role === 'farmer' ? 'Farmer Dashboard' : 'Marketplace')} onCancel={() => navigate('Marketplace')} />}

        {page === 'Marketplace' && <MarketplacePage user={user} onNeedBuyer={() => { setAuthRole('buyer'); setAuthMode('login'); navigate('Account'); }} onCartChanged={() => setCartVersion((v) => v + 1)} />}
        {page === 'Marketplace' && false && (
          <section className="inner-page marketplace-page">
            <div className="inner-page-intro">
              <span className="section-kicker">07 / THE AGRIFAIR MARKET</span>
              <h1>
                Fresh from
                <br />
                <em>the source.</em>
              </h1>
              <p>
                Discover produce from our sample farmer listings.
                Search, explore and add your favourites to the basket.
              </p>
            </div>

            <div className="marketplace-count-line">
              <span>{filteredProducts.length} LISTINGS FOUND</span>
              <span>FRESH PRODUCE / INDIA</span>
            </div>

            <div className="marketplace-toolbar">
              <div className="marketplace-search">
                <Search size={18} />
                <input
                  type="search"
                  placeholder="Search produce, farmers or locations..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search marketplace"
                />
                {search && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <div className="marketplace-filter-label">
                <SlidersHorizontal size={16} /> FILTER BY
              </div>
            </div>

            <div className="category-filters">
              {['All', 'Vegetables', 'Fruits'].map((item) => (
                <button
                  key={item}
                  className={category === item ? 'category-filter selected' : 'category-filter'}
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>

            {filteredProducts.length > 0 ? (
              <ProductGrid
                products={filteredProducts}
                addToCart={addToCart}
                recentlyAdded={recentlyAdded}
              />
            ) : (
              <div className="marketplace-empty">
                <Search size={30} />
                <h3>No produce found.</h3>
                <p>Try another search or select a different category.</p>
                <button
                  className="yellow-button"
                  onClick={() => {
                    setSearch('');
                    setCategory('All');
                  }}
                >
                  <RotateCcw size={15} /> CLEAR FILTERS
                </button>
              </div>
            )}

            <p className="marketplace-note">
              These are sample listings for the AgriFair demonstration.
              They do not represent verified live inventory.
            </p>
          </section>
        )}

        {page === 'Price Fairness' && user?.role === 'farmer' && (
          <section className="inner-page price-page">
            <div className="inner-page-intro price-intro">
              <span className="section-kicker">08 / PRICE TRANSPARENCY</span>
              <h1>
                Know the value.
                <br />
                <em>Trust the price.</em>
              </h1>
              <p>
                Every harvest has a value. Check a listed crop price
                against the AgriFair price-check service and make
                more informed decisions.
              </p>
            </div>

            <div className="price-trust-strip">
              <div>
                <ShieldCheck size={20} />
                <span>TRANSPARENT PRICE CHECKS</span>
              </div>
              <div>
                <MapPin size={20} />
                <span>LOCATION-BASED INPUT</span>
              </div>
              <div>
                <BarChart3 size={20} />
                <span>DATA-DRIVEN ANALYSIS</span>
              </div>
            </div>

            <div className="price-check-layout">
              <form className="price-form" onSubmit={predictionMode === 'live' ? runCheck : runHistoricalCheck}>
                <div className="price-form-heading">
                  <span className="form-kicker">YOUR CROP DETAILS / 01</span>
                  <span className="price-step-number">01</span>
                </div>

                <h2>Let's look at the numbers.</h2>
                <p className="price-form-description">
                  Choose a live fairness check or replay a prediction for a past market date. Market options update based on your previous selections.
                </p>

                <div className="price-quick-picks price-mode-switch" role="group" aria-label="Price analysis mode">
                  <div>
                  <button
                    type="button"
                    className={predictionMode === 'live' ? 'quick-pick active' : 'quick-pick'}
                    aria-pressed={predictionMode === 'live'}
                    onClick={() => switchPredictionMode('live')}
                  >
                    Live Fairness Check
                  </button>
                  <button
                    type="button"
                    className={predictionMode === 'historical' ? 'quick-pick active' : 'quick-pick'}
                    aria-pressed={predictionMode === 'historical'}
                    onClick={() => switchPredictionMode('historical')}
                  >
                    Historical Prediction
                  </button>
                  </div>
                </div>

                <div className="price-quick-picks">
                  <span>TRY AN EXAMPLE</span>
                  <div>
                    {mlOptions.supported_crops.map((item) => (
                      <button
                        type="button"
                        key={item}
                        className={crop === item ? 'quick-pick active' : 'quick-pick'}
                        onClick={() => selectExampleCrop(item)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <label>
                  <span>Crop</span>
                  <select
                    value={crop}
                    onChange={(event) => selectExampleCrop(event.target.value)}
                    required
                    disabled={optionsLoading || mlOptions.supported_crops.length === 0}
                  >
                    <option value="">
                      {optionsLoading ? 'Loading crops...' : mlOptions.supported_crops.length ? 'Select crop' : 'No eligible crop data'}
                    </option>
                    {mlOptions.supported_crops.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>

                {!optionsLoading && !mlOptions.supported_crops.length && (
                  <p className="price-options-message" role="status">
                    {optionsError || (predictionMode === 'live'
                      ? 'Recent mandi data is unavailable for a price check. Please try again when newer market observations are available.'
                      : 'No historical mandi observations are available for a prediction.')}
                  </p>
                )}

                <label>
                  <span>District</span>
                  <select
                    value={district}
                    onChange={(event) => {
                      setDistrict(event.target.value);
                      setMarket('');
                      setVariety('');
                      setGrade('');
                      setResult(null);
                      setError('');
                    }}
                    required
                    disabled={!crop || optionsLoading || mlOptions.districts.length === 0}
                  >
                    <option value="">Select district</option>
                    {mlOptions.districts.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>

                {!optionsLoading && crop && !mlOptions.districts.length && (
                  <p className="price-options-message" role="status">
                    {optionsError || (predictionMode === 'live'
                      ? 'No recent mandi data is available for this crop.'
                      : 'No historical market combinations are available for this crop.')}
                  </p>
                )}

                <label>
                  <span>Market / APMC</span>
                  <select
                    value={market}
                    onChange={(event) => {
                      setMarket(event.target.value);
                      setVariety('');
                      setGrade('');
                      setResult(null);
                      setError('');
                    }}
                    required
                    disabled={!district || optionsLoading || mlOptions.markets.length === 0}
                  >
                    <option value="">Select market</option>
                    {mlOptions.markets.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>

                {!optionsLoading && district && !mlOptions.markets.length && (
                  <p className="price-options-message" role="status">
                    {optionsError || 'No eligible market options are available for this crop and district.'}
                  </p>
                )}

                <label>
                  <span>Variety</span>
                  <select
                    value={variety}
                    onChange={(event) => {
                      setVariety(event.target.value);
                      setGrade('');
                      setResult(null);
                      setError('');
                    }}
                    required
                    disabled={!market || optionsLoading || mlOptions.varieties.length === 0}
                  >
                    <option value="">Select variety</option>
                    {mlOptions.varieties.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>

                {!optionsLoading && market && !mlOptions.varieties.length && (
                  <p className="price-options-message" role="status">
                    {optionsError || 'No eligible variety options are available for this market.'}
                  </p>
                )}

                <label>
                  <span>Grade</span>
                  <select
                    value={grade}
                    onChange={(event) => {
                      setGrade(event.target.value);
                      setResult(null);
                      setError('');
                    }}
                    required
                    disabled={!variety || optionsLoading || mlOptions.grades.length === 0}
                  >
                    <option value="">Select grade</option>
                    {mlOptions.grades.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>

                {!optionsLoading && variety && !mlOptions.grades.length && (
                  <p className="price-options-message" role="status">
                    {optionsError || 'No eligible grade options are available for this selection.'}
                  </p>
                )}

                {predictionMode === 'live' ? (
                  <>
                    <label>
                      <span>Location description</span>
                      <input
                        value={location}
                        onChange={(event) => setLocation(event.target.value)}
                        placeholder="e.g. Kolar, Karnataka"
                        autoComplete="address-level2"
                        required
                      />
                    </label>

                    <label>
                      <span>Listed price (per kg)</span>
                      <div className="price-input-wrap">
                        <span>₹</span>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={price}
                          onChange={(event) => setPrice(event.target.value)}
                          placeholder="Enter price"
                          required
                        />
                        <span className="price-unit">PER KG</span>
                      </div>
                    </label>
                  </>
                ) : (
                  <label>
                    <span>Historical prediction date</span>
                    <input
                      type="date"
                      value={predictionDate}
                      max={new Date(Date.now() - 86400000).toISOString().slice(0, 10)}
                      onChange={(event) => {
                        setPredictionDate(event.target.value);
                        setResult(null);
                        setError('');
                      }}
                      required
                    />
                    <small className="price-form-description">
                      Select a past date. The model uses only observations recorded before that date.
                    </small>
                  </label>
                )}

                {optionsLoading && (
                  <p className="price-form-description" role="status">
                    Loading crop and market options...
                  </p>
                )}

                {optionsError && (
                  <div className="error-message" role="alert">
                    <AlertCircle size={17} />
                    {optionsError}
                  </div>
                )}

                <button
                  type="submit"
                  className="yellow-button full price-submit"
                  disabled={busy || optionsLoading || !!optionsError}
                >
                  {busy ? 'ANALYSING...' : predictionMode === 'live' ? 'ANALYSE THIS PRICE' : 'GENERATE HISTORICAL PREDICTION'}
                  {!busy && <ArrowUpRight size={18} />}
                </button>

                {error && (
                  <div className="error-message" role="alert">
                    <AlertCircle size={17} />
                    {error}
                  </div>
                )}

                <p className="price-form-footnote">
                  <ShieldCheck size={15} />
                  Your inputs are sent to the AgriFair price-check service.
                </p>
              </form>

              <div className="price-result price-report-panel" aria-live="polite">
                <div className="price-report-top">
                  <span className="form-kicker">AGRIFAIR / PRICE REPORT</span>
                  <span className="report-indicator">
                    <span /> {predictionMode === 'live' ? 'ML PRICE CHECK' : 'HISTORICAL REPLAY'}
                  </span>
                </div>

                {busy ? (
                  <div className="result-placeholder">
                    <div className="result-loader" />
                    <h3>Reading the market.</h3>
                    <p>
                      Connecting to the AgriFair price-check service...
                    </p>
                  </div>
                ) : result !== null ? (
                  <PriceResult result={result} onReset={resetPriceCheck} />
                ) : (
                  <div className="result-placeholder">
                    <div className="result-graphic">
                      <BarChart3 size={42} />
                    </div>
                    <span>YOUR PRICE REPORT</span>
                    <h3>Your insights start here.</h3>
                    <p>
                      Complete the crop details and run your selected analysis.
                      The backend result will appear in this space.
                    </p>
                    <div className="report-placeholder-bottom">
                      <span>01 — CROP</span>
                      <span>02 — MARKET</span>
                      <span>03 — PRICE</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="price-page-bottom">
              <span>AGRIFAIR / FAIRNESS THROUGH TRANSPARENCY</span>
              <span>BETTER INFORMATION. BETTER DECISIONS.</span>
            </div>
          </section>
        )}

        {page === 'Farmer Dashboard' && user?.role === 'farmer' && <FarmerPage user={user} />}
        {authReady && page === 'Farmer Dashboard' && !user && <AccountPage role="farmer" onRole={setAuthRole} mode={authMode} onMode={setAuthMode} onLogin={(account) => acceptLogin(account, 'Farmer Dashboard')} onCancel={() => navigate('Home')} />}
        {page === 'Farmer Dashboard' && user?.role === 'buyer' && <section className="inner-page"><div className="inner-page-intro"><span className="section-kicker">FARMER ACCOUNT</span><h1>Farmer tools<br/><em>are separate.</em></h1><p>Sign out and use a farmer account to manage listings and orders.</p></div></section>}
        {page === 'Farmer Dashboard' && false && (
          <section className="inner-page dashboard-page">
            <div className="dashboard-heading-row">
              <div className="inner-page-intro">
                <span className="section-kicker">09 / THE FARMER CENTRE</span>
                <h1>
                  Your farm.
                  <br />
                  <em>Your future.</em>
                </h1>
                <p>
                  A simple overview of your AgriFair farmer experience.
                  Track your activity and explore the marketplace.
                </p>
              </div>

              <div className="dashboard-demo-tag">
                <span />
                DEMO DASHBOARD
              </div>
            </div>

            <div className="dashboard-section-heading">
              <div>
                <span className="section-kicker">YOUR OVERVIEW / 01</span>
                <h2>A snapshot of AgriFair.</h2>
              </div>
              <span className="dashboard-updated">DEMONSTRATION DATA</span>
            </div>

            <div className="dashboard-stats">
              <Stat
                icon={<Sprout size={22} />}
                label="Sample products"
                value={demoProducts.length}
              />
              <Stat
                icon={<ShoppingBasket size={22} />}
                label="Units in current cart"
                value={cartCount}
              />
              <Stat
                icon={<TrendingUp size={22} />}
                label="Current cart value"
                value={`₹${cartTotal.toFixed(2)}`}
              />
              <Stat
                icon={<Tractor size={22} />}
                label="Platform"
                value="AgriFair"
              />
            </div>

            <div className="dashboard-main-grid">
              <div className="dashboard-panel">
                <span className="section-kicker">THE NEXT CHAPTER</span>

                <div className="dashboard-panel-decoration">
                  <Sprout size={35} />
                </div>

                <h2>
                  Bring your farm
                  <br />
                  to the marketplace.
                </h2>

                <p>
                  Connect with buyers and explore how AgriFair can help
                  make agricultural trade more transparent. Start by
                  exploring the sample produce marketplace.
                </p>

                <button
                  className="yellow-button"
                  onClick={openMarketplace}
                >
                  EXPLORE MARKETPLACE <ArrowUpRight size={18} />
                </button>

                <div className="dashboard-panel-footer">
                  <span>FARMERS FIRST. ALWAYS.</span>
                  <span>AGRIFAIR / INDIA</span>
                </div>
              </div>

              <aside className="dashboard-side-panel">
                <span className="section-kicker">EXPLORE / 02</span>
                <h3>What would you like to do?</h3>

                <button
                  className="dashboard-action"
                  onClick={openMarketplace}
                >
                  <span className="dashboard-action-icon">
                    <Store size={21} />
                  </span>
                  <span>
                    <strong>Explore produce</strong>
                    <small>Browse available sample listings</small>
                  </span>
                  <ArrowUpRight size={18} />
                </button>

                <button
                  className="dashboard-action"
                  onClick={() => navigate('Price Fairness')}
                >
                  <span className="dashboard-action-icon">
                    <BarChart3 size={21} />
                  </span>
                  <span>
                    <strong>Check price fairness</strong>
                    <small>Understand crop price comparisons</small>
                  </span>
                  <ArrowUpRight size={18} />
                </button>

                <div className="dashboard-side-note">
                  <ShieldCheck size={19} />
                  <p>
                    Better information helps create a fairer
                    agricultural marketplace.
                  </p>
                </div>
              </aside>
            </div>

            <div className="dashboard-upcoming">
              <div className="dashboard-section-heading">
                <div>
                  <span className="section-kicker">COMING NEXT / 03</span>
                  <h2>More for your farm.</h2>
                </div>
                <span className="dashboard-updated">PLANNED FEATURES</span>
              </div>

              <div className="dashboard-feature-grid">
                <div className="dashboard-feature-card">
                  <span><Sprout size={21} /></span>
                  <h3>My products</h3>
                  <p>Create and manage your own produce listings.</p>
                  <small>COMING SOON</small>
                </div>

                <div className="dashboard-feature-card">
                  <span><BarChart3 size={21} /></span>
                  <h3>Sales insights</h3>
                  <p>Understand sales performance and earnings.</p>
                  <small>COMING SOON</small>
                </div>

                <div className="dashboard-feature-card">
                  <span><PackageCheck size={21} /></span>
                  <h3>Order management</h3>
                  <p>Keep track of buyer orders and deliveries.</p>
                  <small>COMING SOON</small>
                </div>
              </div>
            </div>

            <p className="dashboard-disclaimer">
              This dashboard currently uses demonstration data.
              Farmer registration, product management, sales records
              and persistent orders are not connected yet.
            </p>
          </section>
        )}

        {page === 'Cart' && user?.role === 'buyer' && <BuyerCartPage user={user} cartVersion={cartVersion} onCartChanged={() => setCartVersion((v) => v + 1)} onContinue={openMarketplace} onOrders={() => navigate('My Orders')} />}
        {authReady && page === 'Cart' && !user && <AccountPage role="buyer" onRole={setAuthRole} mode={authMode} onMode={setAuthMode} onLogin={(account) => acceptLogin(account, 'Cart')} onCancel={() => navigate('Marketplace')} />}
        {page === 'Cart' && user?.role === 'farmer' && <section className="inner-page"><div className="inner-page-intro"><span className="section-kicker">FARMER ACCOUNT</span><h1>Buyer basket<br/><em>not available.</em></h1><p>Shopping and checkout are available to buyer accounts.</p></div></section>}
        {page === 'My Orders' && user?.role === 'buyer' && <BuyerOrdersPage />}
        {authReady && page === 'My Orders' && !user && <AccountPage role="buyer" onRole={setAuthRole} mode={authMode} onMode={setAuthMode} onLogin={(account) => acceptLogin(account, 'My Orders')} onCancel={() => navigate('Home')} />}
        {page === 'My Orders' && user?.role === 'farmer' && <section className="inner-page"><div className="inner-page-intro"><span className="section-kicker">BUYER ACCOUNT</span><h1>Order history<br/><em>is separate.</em></h1><p>Buyer order history is available after signing in with a buyer account.</p></div></section>}
        {page === 'Cart' && false && (
          <section className="inner-page checkout-page">
            <div className="inner-page-intro">
              <span className="section-kicker">10 / YOUR AGRIFAIR BASKET</span>
              <h1>
                Good things
                <br />
                <em>coming your way.</em>
              </h1>
              <p>Review your fresh produce before placing your demo order.</p>
            </div>

            {checkoutComplete ? (
              <div className="checkout-success">
                <div className="success-icon"><PackageCheck size={40} /></div>
                <span className="section-kicker">ORDER CONFIRMED</span>
                <h2>Thank you for choosing local.</h2>
                <p>
                  Your demo order has been submitted successfully.
                  No payment was collected and no real order was placed.
                </p>
                <button
                  className="yellow-button"
                  onClick={() => {
                    setCheckoutComplete(false);
                    openMarketplace();
                  }}
                >
                  CONTINUE SHOPPING <ArrowUpRight size={18} />
                </button>
              </div>
            ) : cart.length > 0 ? (
              <div className="checkout-layout">
                <div className="cart-list">
                  <div className="cart-section-heading">
                    <h2>Your selected produce</h2>
                    <span>{cart.length} product types · {cartCount} units</span>
                  </div>

                  {cart.map((product) => (
                    <div className="cart-item checkout-cart-item" key={product.id}>
                      <img src={product.image} alt={product.name} className="cart-product-image" />

                      <div className="cart-product-details">
                        <b>{product.name}</b>
                        <small>{product.farmer}</small>
                        <small>₹{product.price} / {product.unit}</small>
                        <button
                          className="remove-cart-item"
                          onClick={() => removeFromCart(product.id)}
                          aria-label={`Remove ${product.name} from cart`}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      </div>

                      <div className="quantity-control" aria-label={`${product.name} quantity`}>
                        <button onClick={() => updateQuantity(product.id, -1)} aria-label={`Decrease ${product.name} quantity`}>
                          <Minus size={13} />
                        </button>
                        <span>{product.quantity}</span>
                        <button onClick={() => updateQuantity(product.id, 1)} aria-label={`Increase ${product.name} quantity`}>
                          <Plus size={13} />
                        </button>
                      </div>

                      <strong className="cart-line-total">
                        ₹{(product.price * product.quantity).toFixed(2)}
                      </strong>
                    </div>
                  ))}

                  <button className="continue-shopping" onClick={openMarketplace}>
                    ← CONTINUE SHOPPING
                  </button>
                </div>

                <div className="checkout-sidebar">
                  <div className="checkout-summary">
                    <span className="form-kicker">ORDER SUMMARY</span>
                    <h2>Your total</h2>

                    {cart.map((product) => (
                      <div className="summary-line" key={product.id}>
                        <span>{product.name} × {product.quantity}</span>
                        <b>₹{(product.price * product.quantity).toFixed(2)}</b>
                      </div>
                    ))}

                    <div className="summary-divider" />
                    <div className="summary-total">
                      <span>Estimated total</span>
                      <strong>₹{cartTotal.toFixed(2)}</strong>
                    </div>
                    <small className="checkout-disclaimer">
                      Demo pricing only. Delivery charges and payment are not included.
                    </small>
                  </div>

                  <form className="checkout-form" onSubmit={handleCheckout}>
                    <span className="form-kicker">DELIVERY DETAILS</span>
                    <h2>Where should we deliver?</h2>

                    <label>
                      Full name
                      <input
                        type="text"
                        placeholder="Enter your name"
                        value={customer.name}
                        onChange={(event) => setCustomer({ ...customer, name: event.target.value })}
                        autoComplete="name"
                        required
                      />
                    </label>

                    <label>
                      Phone number
                      <input
                        type="tel"
                        placeholder="Enter your 10-digit phone number"
                        value={customer.phone}
                        onChange={(event) => setCustomer({
                          ...customer,
                          phone: event.target.value.replace(/\D/g, '').slice(0, 10)
                        })}
                        autoComplete="tel"
                        inputMode="numeric"
                        pattern="[0-9]{10}"
                        maxLength={10}
                        required
                      />
                    </label>

                    <label>
                      Delivery address
                      <textarea
                        placeholder="House number, street, city and PIN code"
                        value={customer.address}
                        onChange={(event) => setCustomer({ ...customer, address: event.target.value })}
                        autoComplete="street-address"
                        rows={3}
                        required
                      />
                    </label>

                    <button type="submit" className="yellow-button full">
                      PLACE DEMO ORDER <ArrowUpRight size={18} />
                    </button>
                    <p className="demo-checkout-note">
                      <ShieldCheck size={15} />
                      Demo checkout only. No payment will be taken.
                    </p>
                  </form>
                </div>
              </div>
            ) : (
              <div className="empty-cart-panel">
                <ShoppingBasket size={40} />
                <h2>Your basket is waiting.</h2>
                <p>Explore the marketplace to discover fresh produce.</p>
                <button className="yellow-button" onClick={openMarketplace}>
                  BROWSE MARKETPLACE <ArrowUpRight size={18} />
                </button>
              </div>
            )}
          </section>
        )}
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
            {authReady && user?.role !== 'buyer' && <button onClick={() => navigate('Price Fairness')}>Price Fairness</button>}
            {user?.role === 'farmer' && <button onClick={() => navigate('Farmer Dashboard')}>Farmer Dashboard</button>}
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

function Stat({ icon, label, value }) {
  return (
    <div className="stat-card">
      <span className="stat-icon">{icon}</span>
      <span className="stat-label">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function PriceResult({ result, onReset }) {
  if (String(result?.status || '').toUpperCase() === 'HISTORICAL_PREDICTION') {
    return <HistoricalPriceResult result={result} onReset={onReset} />;
  }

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

      <button className="result-reset" onClick={onReset}>
        <RotateCcw size={15} />
        CHECK ANOTHER PRICE
      </button>
    </div>
  );
}

function HistoricalPriceResult({ result, onReset }) {
  const metrics = result?.test_metrics || {};
  const baseline = result?.test_baseline_metrics?.last_observed_price || {};

  const money = (value) =>
    Number.isFinite(Number(value)) ? `₹${Number(value).toFixed(2)}` : '—';
  const metric = (value) =>
    Number.isFinite(Number(value)) ? Number(value).toFixed(2) : '—';

  return (
    <div className="price-result-content status-unknown">
      <div className="price-status-banner status-unknown">
        <div className="price-status-icon"><BarChart3 size={24} /></div>
        <div>
          <span>EXPERIMENTAL HISTORICAL REPLAY</span>
          <h2>{result?.prediction_available ? 'Prediction generated' : 'Prediction unavailable'}</h2>
        </div>
      </div>

      {result?.prediction_available ? (
        <>
          <div className="result-heading-row">
            <div>
              <span className="form-kicker">PREDICTED MODAL PRICE</span>
              <h2>{money(result.predicted_price_per_kg)} / kg</h2>
              <p className="price-form-description">
                {result.crop} · {result.market}, {result.district} · {result.prediction_date}
              </p>
            </div>
          </div>

          <div className="result-fields">
            <div className="result-field"><span>Predicted price per quintal</span><strong>{money(result.predicted_modal_price_per_quintal)}</strong></div>
            <div className="result-field"><span>Latest observed price per kg</span><strong>{money(result.latest_observed_price_per_kg)}</strong></div>
            <div className="result-field"><span>Latest observation date</span><strong>{result.latest_observation_date || '—'}</strong></div>
            <div className="result-field"><span>History age</span><strong>{result.history_age_days ?? '—'} days</strong></div>
            <div className="result-field"><span>Previous observations used</span><strong>{result.previous_observations ?? '—'}</strong></div>
            <div className="result-field"><span>Price conversion</span><strong>Quintal ÷ 100 = kg</strong></div>
          </div>

          <div className="result-fields">
            <div className="result-field"><span>Actual price on selected date</span><strong>{money(result.actual_price_for_prediction_date_per_kg)}</strong></div>
            <div className="result-field"><span>Prediction error (predicted minus actual)</span><strong>{money(result.prediction_error_per_kg)}</strong></div>
            <div className="result-field"><span>Absolute prediction error</span><strong>{money(result.prediction_error_absolute_per_kg)}</strong></div>
          </div>

          {Array.isArray(result.chart_data) && result.chart_data.length > 0 ? (
            <>
              <div className="result-heading-row">
                <div><span className="form-kicker">HISTORICAL PRICE SERIES</span><h2>Actual and predicted prices</h2></div>
              </div>
              <div role="img" aria-label="Historical actual and model-predicted mandi prices by date" style={{ width: '100%', height: 300, margin: '12px 0 24px' }}>
                <Suspense fallback={<div className="historical-chart-loading" aria-label="Loading historical price chart" />}>
                  <HistoricalPriceChart data={result.chart_data} />
                </Suspense>
              </div>
            </>
          ) : (
            <p className="price-form-description">A chart cannot be shown because no valid walk-forward predictions are available for this date range.</p>
          )}

          <div className="result-heading-row">
            <div><span className="form-kicker">MODEL TEST METRICS</span><h2>Performance context</h2></div>
          </div>
          <div className="result-fields">
            <div className="result-field"><span>Random Forest MAE (₹/quintal)</span><strong>{metric(metrics.MAE)}</strong></div>
            <div className="result-field"><span>Random Forest RMSE</span><strong>{metric(metrics.RMSE)}</strong></div>
            <div className="result-field"><span>Random Forest R²</span><strong>{metric(metrics.R2)}</strong></div>
            <div className="result-field"><span>Random Forest SMAPE</span><strong>{metric(metrics.SMAPE)}%</strong></div>
            <div className="result-field"><span>Last-observed baseline MAE</span><strong>{metric(baseline.MAE)}</strong></div>
            <div className="result-field"><span>Last-observed baseline SMAPE</span><strong>{metric(baseline.SMAPE)}%</strong></div>
          </div>
        </>
      ) : (
        <p className="price-form-description">
          {result?.message || 'The model could not generate a historical prediction for this selection.'}
        </p>
      )}

      <p className="price-form-description">
        {result?.disclaimer || 'Experimental historical replay. This is not an independently validated backtest.'}
      </p>
      <button className="result-reset" onClick={onReset}>
        <RotateCcw size={15} /> CHECK ANOTHER PRICE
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
