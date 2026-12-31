import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, Eye, EyeOff, Mail, LockKeyhole, Phone, UserRound, MapPin, ShoppingBasket, Tractor, Sprout, Search} from 'lucide-react';
import {
  addCartItem, checkoutOrder, createFarmerProduct, deleteFarmerProduct,
  getBuyerOrders, getCart, getFarmerOrders, getFarmerProducts,
  getFarmerMarketInsights, getFarmerSummary, getMarketplaceProducts, loginAccount, registerAccount,
  removeCartItem, setFarmerOrderStatus, updateCartItem, updateFarmerProduct,
  deleteFarmCover, deleteFarmPhoto, getFarm, getFarms, getFarmerFarm, mediaUrl,
  saveFarmerFarm, updateProfile, uploadFarmCover, uploadFarmPhoto, uploadProductImage
} from './services/api';
import { cropImageUrl, handleProductImageError, productImage } from './productImages';

const money = (value) => `₹${Number(value || 0).toFixed(2)}`;

export function AccountPage({ role, onRole, mode, onMode, onLogin, onCancel }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', location: '', delivery_address: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const selectRole = (nextRole) => { if (busy || nextRole === role) return; setError(''); onRole(nextRole); };
  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    const selectedRole = role;
    const common = { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), password: form.password };
    const registration = selectedRole === 'farmer' ? { ...common, location: form.location.trim() } : { ...common, delivery_address: form.delivery_address.trim() };
    try {
      const data = mode === 'register' ? await registerAccount(selectedRole, registration) : await loginAccount(selectedRole, { email: form.email.trim(), password: form.password });
      if (data.user.role !== selectedRole) throw new Error('The account role did not match the selected account type. Please try again.');
      onLogin(data.user);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const accountRoles = [
    { id: 'farmer', label: 'Farmer', description: 'Sell produce, manage listings and orders.', Icon: Tractor },
    { id: 'buyer', label: 'Buyer', description: 'Browse fresh produce and place orders.', Icon: ShoppingBasket }
  ];
  return <section className="inner-page account-page account-split">
    <aside className="account-visual"><div className="account-visual-image"/><div className="account-visual-shade"/><button className="account-brand" onClick={onCancel}><span className="brand-mark"><Sprout size={22}/></span><span>agri<span>fair.</span></span></button><div className="account-visual-copy"><span>GROWN WITH CARE. CONNECTED WITH TRUST.</span><h1>Good things<br/>grow <em>together.</em></h1><p>Local harvests deserve clear connections and fair opportunities.</p></div><span className="account-visual-foot">FROM THE FIELD TO THE TABLE</span></aside>
    <div className="account-content"><button className="account-return-link" onClick={onCancel}>Continue browsing</button><div className="account-card"><div className="account-selection-heading"><span className="section-kicker">AGRIFAIR / YOUR ACCOUNT</span><span className="account-selected-label">{mode === 'register' ? 'CREATE ACCOUNT' : 'WELCOME BACK'}</span></div><h2 className="account-form-title">{mode === 'register' ? 'Join the AgriFair market' : 'Sign in to AgriFair'}</h2><p className="account-form-subtitle">{mode === 'register' ? 'Choose how you would like to take part.' : 'Your farm and marketplace are ready when you are.'}</p>
      <div className="account-mode" role="tablist" aria-label="Account access"><button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'selected' : ''} onClick={() => { setError(''); onMode('login'); }}>Sign in</button><button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'selected' : ''} onClick={() => { setError(''); onMode('register'); }}>Create account</button></div>
      <span className="account-small-label">{mode === 'register' ? 'I AM HERE TO' : 'SIGN IN AS'}</span><div className="account-role-grid" role="group" aria-label="Choose account type">{accountRoles.map(({ id, label, description, Icon }) => <button key={id} type="button" className={`account-role-card${role === id ? ' is-selected' : ''}`} aria-pressed={role === id} disabled={busy} onClick={() => selectRole(id)}><span className="account-role-icon"><Icon size={21}/></span><span className="account-role-copy"><strong>{label}</strong><span>{description}</span></span><span className="account-role-check" aria-hidden="true">{role === id && <Check size={15}/>}</span></button>)}</div>
      <form className="role-form account-auth-form" onSubmit={submit}>
        {mode === 'register' && <label>{role === 'farmer' ? 'Farmer' : 'Buyer'} name<span className="auth-input-wrap"><UserRound size={17}/><input required minLength={2} maxLength={100} value={form.name} onChange={set('name')} autoComplete="name" placeholder="Your name"/></span></label>}
        <label>Email address<span className="auth-input-wrap"><Mail size={17}/><input type="email" required value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com"/></span></label>
        {mode === 'register' && <label>Phone number<span className="auth-input-wrap"><Phone size={17}/><input type="tel" required minLength={7} maxLength={24} pattern="[0-9+(). -]{7,24}" value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="+91" title="Use 7 to 15 digits, with optional +, spaces, parentheses, periods or hyphens." onInput={(event) => { const digits = event.currentTarget.value.replace(/\D/g, '').length; event.currentTarget.setCustomValidity(digits < 7 || digits > 15 ? 'Enter a phone number containing 7 to 15 digits.' : ''); }}/></span></label>}
        <label>Password<span className="auth-input-wrap"><LockKeyhole size={17}/><input type={showPassword ? 'text' : 'password'} required minLength={mode === 'register' ? 10 : 1} value={form.password} onChange={set('password')} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} placeholder={mode === 'register' ? 'At least 10 characters' : 'Enter your password'}/><button type="button" className="auth-password-toggle" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
        {mode === 'register' && role === 'farmer' && <label>Farm location<span className="auth-input-wrap"><MapPin size={17}/><input required value={form.location} onChange={set('location')} placeholder="Village, district"/></span></label>}
        {mode === 'register' && role === 'buyer' && <label>Delivery address<textarea required minLength={5} value={form.delivery_address} onChange={set('delivery_address')} placeholder="Street, town or village"/></label>}
        {error && <p className="role-error" role="alert">{error}</p>}
        <button className="yellow-button account-submit" disabled={busy}>{busy ? <><span className="button-spinner"/> {mode === 'register' ? 'CREATING ACCOUNT...' : 'SIGNING IN...'}</> : mode === 'register' ? `CREATE ${role.toUpperCase()} ACCOUNT` : 'SIGN IN'}</button>
      </form><p className="account-auth-foot">By continuing, you access AgriFair farmer and buyer marketplace.</p>
    </div></div>
  </section>;
}

export function MarketplacePage({ user, onNeedBuyer, onCartChanged }) {
  const [products, setProducts] = useState([]); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [loading, setLoading] = useState(true); const [detail, setDetail] = useState(null); const [qty, setQty] = useState('1'); const [recentlyAdded, setRecentlyAdded] = useState(null);
  const [search, setSearch] = useState(''); const [category, setCategory] = useState('All'); const [cropFilter, setCropFilter] = useState(''); const [location, setLocation] = useState(''); const [grade, setGrade] = useState(''); const [minPrice, setMinPrice] = useState(''); const [maxPrice, setMaxPrice] = useState(''); const [sort, setSort] = useState('newest');
  useEffect(() => { let active = true; setLoading(true); getMarketplaceProducts().then((data) => { if (active) { setProducts(data.products || []); setError(''); } }).catch((err) => { if (active) { setProducts([]); setError(err.message); } }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  const crops = useMemo(() => [...new Set(products.map((product) => product.crop).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [products]);
  const grades = useMemo(() => [...new Set(products.map((product) => product.grade).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [products]);
  const visibleProducts = useMemo(() => products.filter((product) => {
    const query = search.trim().toLowerCase();
    const price = Number(product.price_per_kg);
    return (category === 'All' || product.category === category) && (!cropFilter || product.crop === cropFilter) && (!grade || product.grade === grade)
      && (!location.trim() || `${product.location} ${product.market || ''}`.toLowerCase().includes(location.trim().toLowerCase()))
      && (!minPrice || price >= Number(minPrice)) && (!maxPrice || price <= Number(maxPrice))
      && (!query || [product.name, product.crop, product.farmer, product.location, product.market, product.grade].join(' ').toLowerCase().includes(query));
  }).sort((a, b) => {
    if (sort === 'price_asc') return Number(a.price_per_kg) - Number(b.price_per_kg);
    if (sort === 'price_desc') return Number(b.price_per_kg) - Number(a.price_per_kg);
    if (sort === 'quantity_desc') return Number(b.quantity_kg) - Number(a.quantity_kg);
    const left = new Date(a.created_at || 0).getTime(); const right = new Date(b.created_at || 0).getTime();
    return sort === 'oldest' ? left - right : right - left;
  }), [products, search, category, cropFilter, location, grade, minPrice, maxPrice, sort]);
  const add = async (product, quantity = Number(qty)) => {
    if (!user) return onNeedBuyer(); if (user.role !== 'buyer') return setError('Shopping cart is available to buyer accounts.');
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > Number(product.quantity_kg)) return setError(`Choose a quantity above 0 and up to ${product.quantity_kg} kg.`);
    setError(''); setNotice(''); try { await addCartItem(product.id, quantity); setDetail(null); setQty('1'); setRecentlyAdded(product.id); setNotice(`${product.name} added to your basket.`); onCartChanged(); window.setTimeout(() => setRecentlyAdded(null), 1400); } catch (err) { setError(err.message); }
  };
  const clearFilters = () => { setSearch(''); setCategory('All'); setCropFilter(''); setLocation(''); setGrade(''); setMinPrice(''); setMaxPrice(''); setSort('newest'); };
  const spotlight = products.find((product) => product.available && Number(product.quantity_kg) > 0);
  return <section className="inner-page marketplace-page ecommerce-marketplace">
    <div className="marketplace-store-head"><div className="marketplace-title-wrap"><span className="section-kicker">FRESH FROM LOCAL GROWERS</span><h1>Today's <em>harvest.</em></h1><p>Browse farmer-listed produce, compare details and order by kilogram.</p></div><div className="marketplace-live-summary"><span className="live-dot"/> LIVE MARKETPLACE<strong>{loading ? 'Loading listings...' : `${products.length} available listings`}</strong><small>Current farmer inventory - prices per kg</small></div></div>
    <div className="market-category-nav" aria-label="Shop by category">{['All','Vegetables','Fruits','Grains','Pulses','Dairy','Other'].map((item) => <button key={item} className={category === item ? 'is-active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>
    {spotlight && <aside className="marketplace-promo"><div className="marketplace-promo-image" data-crop={spotlight.crop}><img src={productImage(spotlight)} alt="" loading="lazy" onError={(event) => handleProductImageError(event, spotlight.crop)}/></div><div><span className="section-kicker">FRESHLY LISTED BY A LOCAL FARMER</span><h2>{spotlight.name}<em> - {spotlight.location}</em></h2><p>{spotlight.description || `${spotlight.crop} - Grade ${spotlight.grade || 'farmer listed'} - ${spotlight.quantity_kg} kg available`}</p></div><button className="market-promo-action" onClick={() => { setDetail(spotlight); setQty('1'); }}>Explore listing <ArrowUpRight size={17}/></button></aside>}
    {error && <p className="role-error" role="alert">{error}</p>}{notice && <p className="role-notice" role="status">{notice}</p>}
    <div className="marketplace-filter-panel"><label className="market-search-field"><Search size={18}/><input className="marketplace-search" type="search" placeholder="Search produce, farmer or market" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search marketplace"/></label><select value={cropFilter} onChange={(event) => setCropFilter(event.target.value)} aria-label="Filter by crop"><option value="">All crops</option>{crops.map((crop) => <option key={crop}>{crop}</option>)}</select><input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Location / APMC" aria-label="Filter by location"/><select value={grade} onChange={(event) => setGrade(event.target.value)} aria-label="Filter by grade"><option value="">All grades</option>{grades.map((item) => <option key={item}>{item}</option>)}</select><div className="market-price-range"><input type="number" min="0" step="0.01" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} placeholder="Min ?/kg" aria-label="Minimum price"/><input type="number" min="0" step="0.01" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="Max ?/kg" aria-label="Maximum price"/></div><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort marketplace">{[['newest','Newest'],['price_asc','Price: low to high'],['price_desc','Price: high to low'],['quantity_desc','Most available'],['oldest','Oldest']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="market-clear-filters" onClick={clearFilters}>Clear</button></div>
    <div className="market-result-heading"><h2>{category === 'All' ? 'Available produce' : category}</h2><span>{visibleProducts.length} {visibleProducts.length === 1 ? 'listing' : 'listings'}</span></div>
    {!visibleProducts.length ? <div className="marketplace-empty"><h3>{loading ? 'Loading fresh produce...' : error ? 'Marketplace could not be loaded.' : products.length ? 'No listings match those filters.' : 'No farmer listings are available yet.'}</h3><p>{loading ? 'Fetching current farmer listings.' : error || (products.length ? 'Try adjusting your search or filters.' : 'Listings appear here as farmers publish their harvest.')}</p>{products.length > 0 && !loading && <button className="market-clear-filters" onClick={clearFilters}>Clear all filters</button>}</div> : <div className="product-grid ecommerce-product-grid">{visibleProducts.map((product) => <article className="product-card ecommerce-product-card" key={product.id}><button className="role-product-image product-image" data-crop={product.crop} onClick={() => { setDetail(product); setQty('1'); }} aria-label={`View ${product.name}`}><img src={productImage(product)} alt={product.name} loading="lazy" onError={(event) => handleProductImageError(event, product.crop)}/>{product.is_demo && <span className="product-demo-overlay">DEMO</span>}<span className="product-view-overlay">View details <ArrowUpRight size={15}/></span></button><div className="product-card-content product-info">{product.is_demo && <span className="demo-record-badge">DEMO FARMER</span>}<div className="market-product-title"><span>{product.category}</span><span>{product.grade || 'Farm fresh'}</span></div><h3>{product.name}</h3><p className="market-product-farmer">{product.farmer}</p><p className="market-product-location">{product.location}{product.market ? ` ? ${product.market}` : ''}</p><div className="market-product-bottom"><strong>{money(product.price_per_kg)} <small>/ kg</small></strong><span>{Number(product.quantity_kg).toLocaleString()} kg available</span></div><div className="market-product-actions"><button className="market-details-button" onClick={() => { setDetail(product); setQty('1'); }}>Details</button><button className={`add-button${recentlyAdded === product.id ? ' added' : ''}`} onClick={() => add(product, 1)}>{recentlyAdded === product.id ? 'ADDED' : 'ADD TO BASKET'}</button></div></div></article>)}</div>}
    <FarmDiscoverySection onAdd={(product) => add(product, 1)} />
    {detail && <div className="role-modal-backdrop product-detail-backdrop" role="presentation" onClick={() => setDetail(null)}><section className="role-modal product-detail-modal" role="dialog" aria-modal="true" aria-label="Product details" onClick={(event) => event.stopPropagation()}><button className="role-modal-close" onClick={() => setDetail(null)} aria-label="Close product details">Close</button><div className="product-detail-photo" data-crop={detail.crop}><img src={productImage(detail)} alt={detail.name} onError={(event) => handleProductImageError(event, detail.crop)}/></div><div className="product-detail-copy">{detail.is_demo && <span className="demo-record-badge">DEMO LISTING</span>}<span className="section-kicker">{detail.category} - {detail.grade || 'Farm fresh'}</span><h2>{detail.name}</h2><p>{detail.description || `${detail.crop} grown by ${detail.farmer}.`}</p><div className="product-detail-price">{money(detail.price_per_kg)} <small>/ kg</small></div><div className="product-detail-facts"><span>Available<strong>{Number(detail.quantity_kg).toLocaleString()} kg</strong></span><span>Farmer<strong>{detail.farmer}</strong></span><span>Location<strong>{detail.location}</strong></span>{detail.market && <span>Market<strong>{detail.market}</strong></span>}{detail.farmer_contact && <span>Demo contact<strong>{detail.farmer_contact}</strong></span>}</div><label className="detail-quantity-label">Quantity in kg<input type="number" min="0.001" max={detail.quantity_kg} step="0.001" value={qty} onChange={(event) => setQty(event.target.value)}/></label><button className="yellow-button" onClick={() => add(detail)}>ADD TO BASKET - {money(Number(detail.price_per_kg) * Number(qty || 0))}</button></div></section></div>}
  </section>;
}

function FarmDiscoverySection({ onAdd }) {
  const [farms, setFarms] = useState([]);
  const [farm, setFarm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getFarms().then((result) => { if (active) setFarms(result.farms || []); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const openFarm = async (id) => {
    setError('');
    try { setFarm(await getFarm(id)); } catch (err) { setError(err.message); }
  };
  return <section className="farm-discovery" aria-labelledby="farm-discovery-title">
    <div className="farm-discovery-heading"><div><span className="section-kicker">MEET THE GROWERS</span><h2 id="farm-discovery-title">Explore our farms.</h2></div><p>Get to know the people and places behind the produce.</p></div>
    {error && <p className="role-error" role="alert">{error}</p>}
    {farm ? <div className="farm-detail-view">
      <button className="farm-back-button" onClick={() => setFarm(null)}>← All farms</button>
      <div className="farm-detail-header">
        <div className="farm-detail-cover">{farm.cover_image ? <><img src={mediaUrl(farm.cover_image)} alt={`${farm.farm_name} farm`} onError={(event) => { event.currentTarget.hidden = true; event.currentTarget.nextElementSibling.hidden = false; }} /><span className="role-product-fallback" hidden>🌾</span></> : <span aria-hidden="true">🌾</span>}</div>
        <div><span className="section-kicker">FARM PROFILE</span><h2>{farm.farm_name}</h2><p>{farm.farmer_name} · {farm.location}</p><p>{farm.description || 'A local farm sharing its current harvest on AgriFair.'}</p><b>Main crops</b><p>{farm.crops_grown?.length ? farm.crops_grown.join(' · ') : 'Crop details not provided'}</p>{farm.farming_practices && <><b>Farming practices</b><p>{farm.farming_practices}</p></>}</div>
      </div>
      {!!farm.photos?.length && <div className="farm-gallery" aria-label="Farm photographs">{farm.photos.map((photo) => <img key={photo.id} src={mediaUrl(photo.image_url)} alt={`${farm.farm_name} gallery`} loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />)}</div>}
      <div className="farm-products-heading"><h3>Available from this farm</h3><span>{farm.products?.length || 0} active listings</span></div>
      {farm.products?.length ? <div className="product-grid">{farm.products.map((product) => <article className="product-card" key={product.id}><div className="role-product-image product-image">{product.image_url ? <img src={mediaUrl(product.image_url)} alt={product.name} loading="lazy" onError={(event) => { event.currentTarget.hidden = true; event.currentTarget.nextElementSibling.hidden = false; }} /> : null}<span className="role-product-fallback" hidden={Boolean(product.image_url)}>🌱</span></div><div className="product-card-content product-info"><span className="section-kicker">{product.category}</span><h3>{product.name}</h3><p>{product.crop} · {product.quantity_kg} kg available</p><p>{product.location}</p><strong>{money(product.price_per_kg)} <small>/ kg</small></strong><button className="add-button" onClick={() => onAdd(product)}>ADD TO CART</button></div></article>)}</div> : <p className="farm-empty">This farm has no active listings right now.</p>}
    </div> : loading ? <p className="farm-empty">Loading farm profiles…</p> : farms.length ? <div className="farm-card-grid">{farms.map((item) => <article className="farm-card" key={item.id}><div className="farm-card-image">{item.cover_image ? <img src={mediaUrl(item.cover_image)} alt={`${item.farm_name} farm`} loading="lazy" onError={(event) => { event.currentTarget.hidden = true; event.currentTarget.nextElementSibling.hidden = false; }} /> : null}<span className="role-product-fallback" hidden={Boolean(item.cover_image)}>🌾</span></div><div className="farm-card-content"><span className="section-kicker">{item.district}, {item.state}</span><h3>{item.farm_name}</h3><p className="farm-card-farmer">Farmer {item.farmer_name}</p><p>{item.description || 'A local farm sharing its current harvest on AgriFair.'}</p><div className="farm-crop-list">{item.crops_grown?.length ? item.crops_grown.map((crop) => <span key={crop}>{crop}</span>) : <span>Crop details not provided</span>}</div><button className="yellow-button" onClick={() => openFarm(item.id)}>EXPLORE FARM</button></div></article>)}</div> : <div className="farm-empty"><h3>No farm profiles yet.</h3><p>Farmer profiles will appear here after farmers create them.</p></div>}
  </section>;
}

const MAX_PHOTO_SIZE = 8 * 1024 * 1024;
const PHOTO_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
const emptyFarm = { farm_name: '', village: '', district: '', state: '', description: '', crops_grown: '', farming_practices: '' };

function validatePhoto(file) {
  return file && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= MAX_PHOTO_SIZE;
}

function FarmProfileEditor({ user }) {
  const [form, setForm] = useState(emptyFarm);
  const [farm, setFarm] = useState(null);
  const [cover, setCover] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refresh = async () => {
    const result = await getFarmerFarm();
    const profile = result.farm;
    setFarm(profile);
    if (profile) setForm({ farm_name: profile.farm_name, village: profile.village, district: profile.district, state: profile.state, description: profile.description, crops_grown: (profile.crops_grown || []).join(', '), farming_practices: profile.farming_practices || '' });
  };
  useEffect(() => { refresh().catch((err) => setError(err.message)).finally(() => setLoading(false)); }, []);
  const save = async (event) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const saved = await saveFarmerFarm({ ...form, crops_grown: form.crops_grown.split(',').map((crop) => crop.trim()).filter(Boolean) });
      if (cover) { await uploadFarmCover(cover); setCover(null); }
      if (photos.length) { const pendingPhotos = [...photos]; for (const photo of pendingPhotos) { await uploadFarmPhoto(photo); setPhotos((current) => current.slice(1)); } }
      await refresh();
      setNotice(saved.farm ? 'Farm profile saved.' : 'Farm profile saved.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const chooseCover = (event) => {
    const file = event.target.files?.[0];
    if (file && !validatePhoto(file)) { setError('Choose a JPG, PNG or WEBP image no larger than 8 MB.'); event.target.value = ''; return; }
    setError(''); setCover(file || null);
  };
  const choosePhotos = (event) => {
    const selected = [...(event.target.files || [])];
    if (selected.some((file) => !validatePhoto(file))) { setError('Each farm photo must be JPG, PNG or WEBP and no larger than 8 MB.'); event.target.value = ''; return; }
    if ((farm?.photos?.length || 0) + selected.length > 12) { setError('A farm gallery can contain up to 12 photos.'); event.target.value = ''; return; }
    setError(''); setPhotos(selected);
  };
  const removeCover = async () => { try { await deleteFarmCover(); await refresh(); } catch (err) { setError(err.message); } };
  const removePhoto = async (id) => { try { await deleteFarmPhoto(id); await refresh(); } catch (err) { setError(err.message); } };
  const completion = farm ? [farm.farm_name, farm.village, farm.district, farm.description, farm.crops_grown?.length, farm.cover_image].filter(Boolean).length : 2;
  return <section className="farm-profile-editor" aria-labelledby="farm-editor-title">
    <div className="farmer-profile-banner"><div className="farmer-profile-avatar">{farm?.cover_image ? <img src={mediaUrl(farm.cover_image)} alt={`${farm.farm_name} cover`} onError={(event) => { event.currentTarget.hidden = true; }}/>: <span>{(user.name || 'F').slice(0,1).toUpperCase()}</span>}</div><div className="farmer-profile-identity"><span className="section-kicker">{user.is_demo ? 'DEMO FARM PROFILE' : 'FARMER PROFILE'}</span><h2>{farm?.farm_name || `${user.name}'s farm`}</h2><p>{farm?.location || user.location || 'Add your farm location'}{user.phone ? ` / ${user.phone}` : ''}</p><small>AgriFair member since {user.created_at ? new Date(user.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : 'today'}</small></div><div className="profile-completion"><span>PROFILE DETAILS</span><strong>{Math.round((completion / 6) * 100)}%</strong><div><i style={{ width: `${Math.round((completion / 6) * 100)}%` }}/></div></div></div>
    <div className="farm-editor-heading"><div><span className="section-kicker">YOUR FARM STORY</span><h2 id="farm-editor-title">Farm profile</h2></div><p>Share your real farm details with buyers.</p></div>
    {loading ? <p>Loading your farm profile…</p> : <form className="role-form" onSubmit={save}>
      <div className="farm-editor-fields">{[['farm_name','Farm name'],['village','Village'],['district','District'],['state','State']].map(([key,label]) => <label key={key}>{label}<input required minLength="2" maxLength="120" value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}</div>
      <label>Farm description<textarea maxLength="3000" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
      <label>Crops grown <span className="farm-field-hint">Separate crop names with commas.</span><input value={form.crops_grown} onChange={(event) => setForm({ ...form, crops_grown: event.target.value })} placeholder="Tomato, Ragi, Beans" /></label>
      <label>Farming practices (optional)<textarea maxLength="2000" value={form.farming_practices} onChange={(event) => setForm({ ...form, farming_practices: event.target.value })} /></label>
      <div className="farm-photo-controls"><label>Farm cover photograph<input type="file" accept={PHOTO_ACCEPT} onChange={chooseCover} />{cover && <span>{cover.name} selected</span>}</label>{farm?.cover_image && <div className="farm-cover-preview"><img src={mediaUrl(farm.cover_image)} alt="Current farm cover" onError={(event) => { event.currentTarget.hidden = true; }} /><button type="button" onClick={removeCover}>Remove cover photo</button></div>}</div>
      <label>Add farm gallery photographs<input type="file" accept={PHOTO_ACCEPT} multiple onChange={choosePhotos} />{photos.length > 0 && <span>{photos.length} photo(s) selected</span>}</label>
      {!!farm?.photos?.length && <div className="farm-editor-gallery">{farm.photos.map((photo) => <div key={photo.id}><img src={mediaUrl(photo.image_url)} alt="Farm gallery" onError={(event) => { event.currentTarget.hidden = true; }} /><button type="button" onClick={() => removePhoto(photo.id)}>Remove photo</button></div>)}</div>}
      {error && <p className="role-error" role="alert">{error}</p>}{notice && <p className="role-notice" role="status">{notice}</p>}<button className="yellow-button" disabled={busy}>{busy ? 'SAVING FARM PROFILE…' : farm ? 'SAVE FARM PROFILE AND PHOTOS' : 'CREATE FARM PROFILE'}</button>
    </form>}
  </section>;
}

const emptyProduct = { name: '', crop: '', category: 'Vegetables', grade: '', description: '', price_per_kg: '', quantity_kg: '', location: '', market: '' };
export function FarmerPage({ user, onNavigate, view = 'dashboard' }) {
  const [products, setProducts] = useState([]); const [orders, setOrders] = useState([]); const [summary, setSummary] = useState({}); const [marketInsights, setMarketInsights] = useState([]); const [marketError, setMarketError] = useState(''); const [form, setForm] = useState(emptyProduct); const [editing, setEditing] = useState(null); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [loading, setLoading] = useState(true);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [existingImage, setExistingImage] = useState('');
  useEffect(() => {
    if (!imageFile) { setImagePreview(''); return undefined; }
    const previewUrl = URL.createObjectURL(imageFile);
    setImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [imageFile]);
  const refresh = async ({ preserveError = false } = {}) => {
    setLoading(true);
    if (!preserveError) setError('');
    const [dashboardResult, insightResult] = await Promise.allSettled([
      view === 'products' ? getFarmerProducts() : Promise.all([getFarmerProducts(), getFarmerOrders(), getFarmerSummary()]),
      view === 'products' ? Promise.resolve({ observations: [] }) : getFarmerMarketInsights(),
    ]);
    if (dashboardResult.status === 'fulfilled') {
      if (view === 'products') setProducts(dashboardResult.value.products || []);
      else {
        const [p, o, s] = dashboardResult.value;
        setProducts(p.products || []);
        setOrders(o.orders || []);
        setSummary(s || {});
      }
    } else {
      setProducts([]);
      setOrders([]);
      setSummary({});
      if (!preserveError) setError(dashboardResult.reason.message);
    }
    if (insightResult.status === 'fulfilled') {
      setMarketInsights(insightResult.value.observations || []);
      setMarketError('');
    } else {
      setMarketInsights([]);
      setMarketError(insightResult.reason.message);
    }
    setLoading(false);
  };
  useEffect(() => { refresh(); }, []);
  const submit = async (e) => { e.preventDefault(); setError(''); try { const payload = { ...form, price_per_kg: Number(form.price_per_kg), quantity_kg: Number(form.quantity_kg) }; const product = editing ? await updateFarmerProduct(editing,payload) : await createFarmerProduct(payload); if (imageFile) await uploadProductImage(product.id, imageFile); setImageFile(null); setExistingImage(''); setForm(emptyProduct); setEditing(null); setNotice('Listing saved.'); await refresh(); } catch (err) { await refresh({ preserveError: true }); setError(err.message); } };
  const startEdit = (p) => { setEditing(p.id); setImageFile(null); setExistingImage(p.image_url || ''); setForm({ name:p.name,crop:p.crop,category:p.category,grade:p.grade||'',description:p.description,price_per_kg:p.price_per_kg,quantity_kg:p.quantity_kg,location:p.location,market:p.market||'' }); };
  const changeStatus = async (id,status) => { try { await setFarmerOrderStatus(id,status); await refresh(); } catch (err) { setError(err.message); } };
  return <section className={`inner-page dashboard-page farmer-workspace ${view === 'products' ? 'farmer-products-view' : ''}`}><div className="inner-page-intro"><span className="section-kicker">{view === 'products' ? 'FARMER WORKSPACE / INVENTORY' : 'FARMER WORKSPACE / OVERVIEW'}</span><h1>{view === 'products' ? <>Your produce.<br/><em>Your listings.</em></> : <>Your farm.<br/><em>Your future.</em></>}</h1><p>{view === 'products' ? 'Create and manage produce listings buyers can find in the marketplace.' : <>Welcome, {user.name}. Review farm activity, manage produce and orders, and browse market references.</>}</p>{view !== 'products' && <div className="farmer-dashboard-actions"><button className="yellow-button" onClick={()=>onNavigate('My Products')}>MANAGE MY PRODUCTS</button><button className="farmer-outline-button" onClick={()=>onNavigate('Fair Price Analysis')}>FAIR PRICE ANALYSIS</button><button className="farmer-outline-button" onClick={()=>onNavigate('Historical Prices')}>HISTORICAL PRICES</button></div>}</div>
    {view !== 'products' && (<div className="dashboard-stats role-stats farmer-summary-stats">{[['Active listings',summary.available_listings],['Available inventory',`${Number(summary.total_inventory_kg || 0).toLocaleString()} kg`],['Pending orders',summary.pending_orders],['Delivered sales',money(summary.completed_sales)]].map(([label,value])=><div className="stat-card" key={label}><span>{label}</span><strong>{value ?? '—'}</strong></div>)}</div>)}
    {view !== 'products' && products.length > 0 && <div className="farmer-activity-strip"><div className="farmer-activity-heading"><div><span className="section-kicker">FRESH FROM YOUR FARM</span><h2>Listing activity</h2></div><button className="text-link" onClick={()=>onNavigate('My Products')}>View all listings</button></div><div className="farmer-activity-products">{products.slice(0, 3).map((item)=><article key={item.id} data-crop={item.crop}><img src={productImage(item)} alt={item.name} loading="lazy" onError={(event)=>handleProductImageError(event,item.crop)}/><div><strong>{item.name}</strong>{item.is_demo&&<span className="demo-record-badge">DEMO DATA</span>}<small>{item.quantity_kg} kg - {money(item.price_per_kg)}/kg</small></div><span className={`farmer-activity-status${item.available?'':' is-paused'}`}>{item.available?'Listed':'Paused'}</span></article>)}</div></div>}
    {view !== 'products' && <FarmProfileEditor user={user} />}
    {error && <p className="role-error" role="alert">{error}</p>}{notice && <p className="role-notice">{notice}</p>}
    <div className="role-columns farmer-listing-layout"><div className="account-card farmer-product-editor" id="farmer-products"><div className="farmer-panel-heading"><div><span className="section-kicker">SELL ON AGRIFAIR</span><h2>{editing ? 'Edit listing' : 'Add a product'}</h2></div>{editing && <button type="button" className="text-link" onClick={()=>{setEditing(null);setImageFile(null);setExistingImage('');setForm(emptyProduct)}}>Cancel edit</button>}</div><p className="farmer-panel-intro">Add clear details so buyers can compare your harvest and order by kilogram.</p><div className="farmer-product-creator"><form className="role-form product-upload-form" onSubmit={submit}>
      <div className="product-upload-fields">
        <label className="product-field-wide">Product name<input required maxLength="120" placeholder="e.g. Fresh field tomatoes" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
        <label>Crop<input required maxLength="80" placeholder="Tomato" value={form.crop} onChange={e=>setForm({...form,crop:e.target.value})}/></label>
        <label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{['Vegetables','Fruits','Grains','Pulses','Dairy','Other'].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Grade / quality<input maxLength="100" placeholder="A - Premium" value={form.grade} onChange={e=>setForm({...form,grade:e.target.value})}/></label>
        <label>Price per kg<input required type="number" min="0.001" step="0.01" inputMode="decimal" placeholder="0.00" value={form.price_per_kg} onChange={e=>setForm({...form,price_per_kg:e.target.value})}/></label>
        <label>Available quantity (kg)<input required type="number" min="0.001" step="0.001" inputMode="decimal" placeholder="0.000" value={form.quantity_kg} onChange={e=>setForm({...form,quantity_kg:e.target.value})}/></label>
        <label>Farm location<input required maxLength="180" placeholder="Village, district" value={form.location} onChange={e=>setForm({...form,location:e.target.value})}/></label>
        <label>Market / APMC <span className="farm-field-hint">Optional</span><input maxLength="150" placeholder="Nearby market" value={form.market} onChange={e=>setForm({...form,market:e.target.value})}/></label>
        <label className="product-field-wide">Product description <span className="farm-field-hint">Optional</span><textarea maxLength="2000" placeholder="Harvest details, freshness or growing notes" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
        <label className="product-photo-upload product-field-wide">Product photograph <span className="farm-field-hint">JPG, PNG or WEBP · up to 8 MB</span><input type="file" accept={PHOTO_ACCEPT} onChange={(event)=>{const selected=event.target.files?.[0]||null;if(selected&&!validatePhoto(selected)){setError('Choose a JPG, PNG or WEBP image no larger than 8 MB.');event.target.value='';return}setImageFile(selected);setError('')}} />{imageFile&&<span className="upload-file-name">{imageFile.name} selected</span>}</label>
      </div><button className="yellow-button">{editing?'SAVE LISTING CHANGES':'PUBLISH PRODUCT LISTING'}</button>
    </form><aside className="product-live-preview" aria-live="polite"><div className="product-preview-heading"><span className="section-kicker">LISTING PREVIEW</span><span>PREVIEW ONLY</span></div><div className="product-preview-image" data-crop={form.crop || 'Produce'}><img src={imagePreview || (existingImage ? mediaUrl(existingImage) : cropImageUrl(form.crop))} alt={form.name || form.crop || 'Produce preview'} onError={(event) => handleProductImageError(event, form.crop)}/></div><div className="product-preview-copy"><span className="section-kicker">{form.category || 'Produce'}{form.grade ? ` - ${form.grade}` : ''}</span><h3>{form.name || 'Your product name'}</h3><p>{form.crop || 'Crop'}{form.market ? ` - ${form.market}` : ''}</p><p>{form.description || 'Your product description will appear here.'}</p><div className="product-preview-meta"><strong>{form.price_per_kg ? money(Number(form.price_per_kg)) : 'Price not set'} <small>/ kg</small></strong><span>{form.quantity_kg || '0'} kg available</span></div><small className="farm-field-hint">Product image and details update from this form.</small></div></aside></div>
      <div><h2>Your listings</h2>{products.map(p=><article className="role-list-row" key={p.id}><div><img className="role-list-image" src={productImage(p)} alt={p.name} loading="lazy" onError={(event)=>handleProductImageError(event,p.crop)} /><b>{p.name}</b>{p.is_demo && <span className="demo-record-badge">DEMO</span>}<p>{p.category} · {p.crop}{p.grade ? ` (Grade ${p.grade})` : ''}</p><p>{money(p.price_per_kg)}/kg · {p.quantity_kg} kg · {p.location} · {p.available?'Available':'Unavailable'}</p><p>Listed {new Date(p.created_at).toLocaleDateString()}</p></div><div className="role-row-actions"><button onClick={()=>startEdit(p)}>Edit</button><button onClick={async()=>{try{await updateFarmerProduct(p.id,{available:!p.available});await refresh()}catch(e){setError(e.message)}}}>{p.available?'Pause':'Publish'}</button><button onClick={async()=>{if(confirm('Delete this listing?')){try{await deleteFarmerProduct(p.id);await refresh()}catch(e){setError(e.message)}}}}>Delete</button></div></article>)}{!products.length&&<p>{loading ? 'Loading farmer listings…' : 'No farmer-owned listings yet. Add a listing to show it in the marketplace.'}</p>}</div></div></div>
    {view !== 'products' && <><div className="buyer-orders"><h2>Recent mandi market references</h2><p>Observed mandi modal prices, shown as market references only; they are not your inventory or sales.</p>{marketError && <p className="role-error" role="alert">{marketError}</p>}{marketInsights.map(item => <article className="role-list-row" key={item.crop}><div><b>{item.crop}</b><p>{item.market}, {item.district}</p></div><div><b>{money(item.modal_price_per_kg)} / kg</b><p>Observed {new Date(item.observation_date).toLocaleDateString()}</p></div></article>)}{!marketInsights.length && !marketError && !loading && <p>No recent mandi references are available.</p>}</div><div className="buyer-orders"><h2>Incoming orders</h2>{orders.map(order=><article className="role-order-card" key={order.id}><div><b>{order.order_code}</b><span>{order.status} · {order.buyer_name} · {new Date(order.created_at).toLocaleString()}</span><p>{order.items.map(i=>`${i.product_name} · ${i.quantity_kg} kg`).join(' / ')} · {money(order.subtotal)}</p><small>Deliver to: {order.delivery_address}</small></div><div className="role-row-actions">{order.status==='Pending'&&<><button onClick={()=>changeStatus(order.id,'Accepted')}>Accept</button><button onClick={()=>changeStatus(order.id,'Rejected')}>Reject</button></>}{order.status==='Accepted'&&<button onClick={()=>changeStatus(order.id,'Processing')}>Processing</button>}{order.status==='Processing'&&<button onClick={()=>changeStatus(order.id,'Shipped')}>Mark shipped</button>}{order.status==='Shipped'&&<button onClick={()=>changeStatus(order.id,'Delivered')}>Mark delivered</button>}</div></article>)}{!orders.length&&<p>No incoming orders yet.</p>}</div> </>}
  </section>;
}

export function BuyerCartPage({ user, onContinue, onCartChanged, cartVersion, onOrders }) {
  const [cart,setCart]=useState({items:[],subtotal:0}); const [address,setAddress]=useState(user.delivery_address||''); const [error,setError]=useState(''); const [order,setOrder]=useState(null); const [busy,setBusy]=useState(false); const [loading,setLoading]=useState(true);
  useEffect(()=>{let active=true;setLoading(true);getCart().then(data=>{if(active){setCart(data);setError('')}}).catch(e=>{if(active){setCart({items:[],subtotal:0});setError(e.message)}}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[cartVersion]);
  const run=async(fn)=>{try{await fn();onCartChanged()}catch(e){setError(e.message)}};
  const place=async(e)=>{e.preventDefault();setBusy(true);setError('');try{setOrder(await checkoutOrder(address,'COD_DEMO'));onCartChanged()}catch(err){setError(err.message)}finally{setBusy(false)}};
  if(order)return <section className="inner-page checkout-page"><div className="checkout-success"><span className="section-kicker">ORDER CONFIRMED</span><h2>Thank you for choosing local.</h2><p>Order {order.order_code} · {money(order.subtotal)} · Cash on Delivery demo</p><p>Your order is pending farmer confirmation. No payment was collected.</p><button className="yellow-button" onClick={()=>{setOrder(null);onOrders()}}>VIEW MY ORDERS</button><button className="text-link" onClick={onContinue}>Continue shopping</button></div></section>;
  return <section className="inner-page checkout-page buyer-cart-page"><div className="inner-page-intro"><span className="section-kicker">10 / YOUR AGRIFAIR BASKET</span><h1>Your basket.<br/><em>Freshly picked.</em></h1><p>Check each farmer listing, adjust the quantity and review your total.</p></div>{error&&<p className="role-error" role="alert">{error}</p>}{!cart.items.length?<div className="marketplace-empty"><h3>{loading?'Loading your basket…':'Your basket is empty.'}</h3><p>{loading?'Fetching your saved buyer cart.':'Find fresh produce from local farmers to get started.'}</p><button className="yellow-button" onClick={onContinue}>CONTINUE SHOPPING</button></div>:<div className="role-columns cart-checkout-layout"><div className="buyer-cart-items"><div className="cart-summary-heading"><div><span className="section-kicker">YOUR ITEMS</span><h2>{cart.items.length} {cart.items.length===1?'product':'products'}</h2></div><button className="text-link" onClick={onContinue}>Continue shopping</button></div>{cart.items.map(item=><article className="buyer-cart-item" key={item.product_id}><div className="buyer-cart-thumb" data-crop={item.crop}><img src={productImage(item)} alt={item.name} loading="lazy" onError={event=>handleProductImageError(event,item.crop)}/></div><div className="buyer-cart-copy"><span className="section-kicker">{item.farmer}</span>{item.is_demo && <span className="demo-record-badge">DEMO</span>}<h3>{item.name}</h3><p>{item.location}{item.grade ? ` - Grade ${item.grade}` : ''} · {money(item.price_per_kg)} / kg</p><label>Quantity <span>(up to {item.available_quantity_kg} kg)</span><input aria-label={`Quantity for ${item.name}`} type="number" min="0.001" max={item.available_quantity_kg} step="0.001" value={item.quantity_kg} onChange={e=>run(()=>updateCartItem(item.product_id,Number(e.target.value)))}/></label></div><div className="buyer-cart-line-price"><span>Line total</span><strong>{money(item.line_total)}</strong><button onClick={()=>run(()=>removeCartItem(item.product_id))}>Remove</button></div></article>)}</div><form className="account-card role-form cart-order-summary" onSubmit={place}><span className="section-kicker">ORDER SUMMARY</span><h2>Delivery details</h2><label>Delivery address<textarea required minLength="5" value={address} onChange={e=>setAddress(e.target.value)}/></label><label>Payment method<select disabled><option>Cash on Delivery (demo)</option></select></label><div className="cart-subtotal-row"><span>Items subtotal</span><strong>{money(cart.subtotal)}</strong></div><p className="role-notice">Demo checkout. No real payment is collected.</p><button className="yellow-button" disabled={busy}>{busy?'PLACING ORDER…':'PLACE ORDER'}</button></form></div>}</section>;
}

export function BuyerOrdersPage() {
  const [orders,setOrders]=useState([]); const [error,setError]=useState(''); const [loading,setLoading]=useState(true); useEffect(()=>{let active=true;getBuyerOrders().then(x=>{if(active){setOrders(x.orders);setError('')}}).catch(e=>{if(active){setOrders([]);setError(e.message)}}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
  return <section className="inner-page buyer-orders"><div className="inner-page-intro"><span className="section-kicker">YOUR PURCHASES</span><h1>Orders<br/><em>and updates.</em></h1></div>{error&&<p className="role-error">{error}</p>}{orders.map(order=><article className="role-order-card" key={order.order_code}><b>{order.order_code}</b><span>{order.status} · {new Date(order.created_at).toLocaleString()}</span><p>{money(order.subtotal)} · {order.payment_method==='COD_DEMO'?'Cash on Delivery (demo)':'Demo payment'}</p><p>{order.farmer_orders.map(part=>`${part.farmer}: ${part.status} — ${part.items.map(i=>`${i.product_name} (${i.quantity_kg} kg)`).join(', ')}`).join(' | ')}</p><small>Delivery: {order.delivery_address}</small></article>)}{!orders.length&&!error&&<p>No orders yet.</p>}</section>;
}

export function BuyerDashboardPage({ user, onNavigate }) {
  const [cart, setCart] = useState({ items: [], subtotal: 0 });
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    Promise.all([getCart(), getBuyerOrders()]).then(([nextCart, nextOrders]) => {
      if (active) { setCart(nextCart); setOrders(nextOrders.orders || []); }
    }).catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return <section className="inner-page buyer-dashboard-page"><div className="inner-page-intro"><span className="section-kicker">BUYER WORKSPACE / OVERVIEW</span><h1>Good food.<br/><em>Close to home.</em></h1><p>Welcome, {user.name}. Your basket, orders and local farmer listings in one place.</p><div className="farmer-dashboard-actions"><button className="yellow-button" onClick={() => onNavigate('Marketplace')}>BROWSE MARKETPLACE</button><button className="farmer-outline-button" onClick={() => onNavigate('Cart')}>OPEN MY CART</button><button className="farmer-outline-button" onClick={() => onNavigate('Historical Prices')}>VIEW MARKET HISTORY</button></div></div>
    {error && <p className="role-error" role="alert">{error}</p>}
    <div className="dashboard-stats role-stats farmer-summary-stats">{[['Cart products',cart.items.length],['Basket subtotal',money(cart.subtotal)],['Orders placed',orders.length],['Latest order',orders[0]?.status || '—']].map(([label,value])=><div className="stat-card" key={label}><span>{label}</span><strong>{loading ? '…' : value}</strong></div>)}</div>
    <section className="buyer-orders"><div className="farmer-panel-heading"><h2>Recent orders</h2><button className="text-link" onClick={() => onNavigate('My Orders')}>View all orders</button></div>{orders.slice(0,3).map((order) => <article className="role-order-card" key={order.order_code}><b>{order.order_code}</b><span>{order.status} · {new Date(order.created_at).toLocaleDateString()}</span><p>{money(order.subtotal)} · {order.farmer_orders.map((part) => part.farmer).join(', ')}</p></article>)}{!loading && !orders.length && <p>No orders yet. Browse the marketplace to find local produce.</p>}</section>
  </section>;
}

export function ProfilePage({ user, onUpdated }) {
  const [form, setForm] = useState({
    name: user.name || '',
    phone: user.phone || '',
    ...(user.role === 'farmer' ? { location: user.location || '' } : { delivery_address: user.delivery_address || '' }),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try { const result = await updateProfile(form); onUpdated(result.user); setNotice('Profile details saved.'); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <section className="inner-page profile-page"><div className="inner-page-intro"><span className="section-kicker">ACCOUNT / PROFILE</span><h1>Your details.<br/><em>Your AgriFair account.</em></h1><p>Keep the contact and location details used for your listings, orders and account.</p></div><div className="account-card profile-card"><span className="account-selected-label">{user.role.toUpperCase()} ACCOUNT{user.is_demo ? ' · DEMO' : ''}</span><form className="role-form" onSubmit={submit}><label>Name<input required minLength="2" maxLength="100" value={form.name} onChange={update('name')}/></label><label>Email<input value={user.email} disabled/></label><label>Phone<input required minLength="7" maxLength="24" value={form.phone} onChange={update('phone')}/></label>{user.role === 'farmer' ? <label>Farm location<input required maxLength="180" value={form.location} onChange={update('location')}/></label> : <label>Delivery address<textarea required minLength="5" maxLength="500" value={form.delivery_address} onChange={update('delivery_address')}/></label>}{error && <p className="role-error" role="alert">{error}</p>}{notice && <p className="role-notice" role="status">{notice}</p>}<button className="yellow-button" disabled={busy}>{busy ? 'SAVING…' : 'SAVE PROFILE'}</button></form></div></section>;
}
