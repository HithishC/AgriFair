import { useEffect, useMemo, useState } from 'react';
import { Check, ShoppingBasket, Tractor } from 'lucide-react';
import {
  addCartItem, checkoutOrder, createFarmerProduct, deleteFarmerProduct,
  getBuyerOrders, getCart, getFarmerOrders, getFarmerProducts,
  getFarmerMarketInsights, getFarmerSummary, getMarketplaceProducts, loginAccount, registerAccount,
  removeCartItem, setFarmerOrderStatus, updateCartItem, updateFarmerProduct,
  deleteFarmCover, deleteFarmPhoto, getFarm, getFarms, getFarmerFarm, mediaUrl,
  saveFarmerFarm, uploadFarmCover, uploadFarmPhoto, uploadProductImage
} from './services/api';

const money = (value) => `₹${Number(value || 0).toFixed(2)}`;

export function AccountPage({ role, onRole, mode, onMode, onLogin, onCancel }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', location: '', delivery_address: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const selectRole = (nextRole) => { if (busy || nextRole === role) return; setError(''); onRole(nextRole); };
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    const selectedRole = role;
    const common = { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), password: form.password };
    const registration = selectedRole === 'farmer'
      ? { ...common, location: form.location.trim() }
      : { ...common, delivery_address: form.delivery_address.trim() };
    try {
      const data = mode === 'register'
        ? await registerAccount(selectedRole, registration)
        : await loginAccount(selectedRole, { email: form.email.trim(), password: form.password });
      if (data.user.role !== selectedRole) throw new Error('The account role did not match the selected account type. Please try again.');
      onLogin(data.user);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const accountRoles = [
    { id: 'farmer', label: 'Farmer', description: 'Sell produce, manage listings and handle incoming orders.', Icon: Tractor },
    { id: 'buyer', label: 'Buyer', description: 'Browse fresh produce, shop, manage your cart and place orders.', Icon: ShoppingBasket }
  ];
  return <section className="inner-page account-page">
    <div className="inner-page-intro"><span className="section-kicker">AGRIFAIR / YOUR ACCOUNT</span><h1>{mode === 'register' ? 'Join the' : 'Welcome'}<br/><em>{role === 'farmer' ? 'farmers.' : 'market.'}</em></h1><p>Choose how you use AgriFair, then {mode === 'register' ? 'create your account.' : 'sign in to your account.'}</p></div>
    <div className="account-card"><div className="account-selection-heading"><span className="section-kicker">I AM HERE TO</span><span className="account-selected-label">{role === 'farmer' ? 'FARMER ACCOUNT' : 'BUYER ACCOUNT'}</span></div>
      <div className="account-role-grid" role="group" aria-label="Choose account type">
        {accountRoles.map(({ id, label, description, Icon }) => <button key={id} type="button" className={`account-role-card${role === id ? ' is-selected' : ''}`} aria-pressed={role === id} disabled={busy} onClick={() => selectRole(id)}>
          <span className="account-role-icon"><Icon size={22} strokeWidth={1.8} /></span>
          <span className="account-role-copy"><strong>{label}</strong><span>{description}</span></span>
          <span className="account-role-check" aria-hidden="true">{role === id && <Check size={15} strokeWidth={3} />}</span>
        </button>)}
      </div>
      <div className="account-mode"><button className={mode === 'login' ? 'selected' : ''} onClick={() => onMode('login')}>Sign in</button><button className={mode === 'register' ? 'selected' : ''} onClick={() => onMode('register')}>Create account</button></div>
      <form className="role-form" onSubmit={submit}>
        {mode === 'register' && <label>{role === 'farmer' ? 'Farmer' : 'Buyer'} name<input required minLength="2" maxLength="100" value={form.name} onChange={set('name')} /></label>}
        <label>Email<input type="email" required value={form.email} onChange={set('email')} autoComplete="email" /></label>
        {mode === 'register' && <label>Phone<input type="tel" required minLength="7" maxLength="24" pattern="[0-9+(). -]{7,24}" value={form.phone} onChange={set('phone')} autoComplete="tel" title="Use 7–15 digits, with optional +, spaces, parentheses, periods or hyphens." onInput={(event) => { const digits = event.currentTarget.value.replace(/\D/g, '').length; event.currentTarget.setCustomValidity(digits < 7 || digits > 15 ? 'Enter a phone number containing 7 to 15 digits.' : ''); }} /></label>}
        <label>Password<input type="password" required minLength={mode === 'register' ? 10 : 1} value={form.password} onChange={set('password')} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /></label>
        {mode === 'register' && role === 'farmer' && <label>Farm location<input required value={form.location} onChange={set('location')} /></label>}
        {mode === 'register' && role === 'buyer' && <label>Delivery address<textarea required minLength="5" value={form.delivery_address} onChange={set('delivery_address')} /></label>}
        {error && <p className="role-error" role="alert">{error}</p>}<button className="yellow-button" disabled={busy}>{busy ? 'PLEASE WAIT…' : mode === 'register' ? `CREATE ${role.toUpperCase()} ACCOUNT` : `SIGN IN AS ${role.toUpperCase()}`}</button>
      </form><button className="text-link" onClick={onCancel}>Continue browsing</button>
    </div>
  </section>;
}

export function MarketplacePage({ user, onNeedBuyer, onCartChanged }) {
  const [products, setProducts] = useState([]); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [loading, setLoading] = useState(true); const [detail, setDetail] = useState(null); const [qty, setQty] = useState('1'); const [recentlyAdded, setRecentlyAdded] = useState(null); const [search, setSearch] = useState(''); const [category, setCategory] = useState('All');
  useEffect(() => {
    let active = true;
    setLoading(true);
    getMarketplaceProducts()
      .then((data) => { if (active) { setProducts(data.products || []); setError(''); } })
      .catch((err) => { if (active) { setProducts([]); setError(err.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const visibleProducts = useMemo(() => products.filter((product) => {
    const query = search.trim().toLowerCase();
    return (category === 'All' || product.category === category)
      && (!query || [product.name, product.crop, product.farmer, product.location].join(' ').toLowerCase().includes(query));
  }), [products, search, category]);
  const add = async (product, quantity = Number(qty)) => { if (!user) return onNeedBuyer(); if (user.role !== 'buyer') return setError('Shopping cart is available to buyer accounts.'); if (!Number.isFinite(quantity) || quantity <= 0 || quantity > Number(product.quantity_kg)) return setError(`Choose a quantity above 0 and up to ${product.quantity_kg} kg.`); setError(''); setNotice(''); try { await addCartItem(product.id, quantity); setDetail(null); setQty('1'); setRecentlyAdded(product.id); setNotice(`${product.name} added to your basket.`); onCartChanged(); window.setTimeout(() => setRecentlyAdded(null), 1400); } catch (err) { setError(err.message); } };
  return <section className="inner-page marketplace-page"><div className="inner-page-intro"><span className="section-kicker">07 / THE AGRIFAIR MARKET</span><h1>Fresh from<br/><em>the source.</em></h1><p>Browse produce listed by AgriFair farmers. Guest visitors can explore; buyers can add available produce to their basket.</p></div>

    {error && <p className="role-error" role="alert">{error}</p>}{notice && <p className="role-notice" role="status">{notice}</p>}
    <div className="marketplace-toolbar role-marketplace-toolbar"><input className="marketplace-search" type="search" placeholder="Search produce, farm or location" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search marketplace"/><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">{['All','Vegetables','Fruits','Grains','Pulses','Dairy','Other'].map((item) => <option key={item}>{item}</option>)}</select><div className="marketplace-count-line"><span>{visibleProducts.length} LISTINGS</span><span>LIVE FARMER INVENTORY</span></div></div>
    {!visibleProducts.length ? <div className="marketplace-empty"><h3>{loading ? 'Loading fresh produce…' : error ? 'Marketplace could not be loaded.' : products.length ? 'No listings match those filters.' : 'No farmer listings are available yet.'}</h3><p>{loading ? 'Please wait while current listings load.' : error || (products.length ? 'Try another search or category.' : 'Check back after a farmer adds produce to the marketplace.')}</p></div> : <div className="product-grid">{visibleProducts.map(p => <article className="product-card" key={p.id}><button className="role-product-image product-image" onClick={() => { setDetail(p); setQty(String(Math.min(1, Number(p.quantity_kg)))); }} aria-label={`View ${p.name}`}>{p.image_url ? <><img src={mediaUrl(p.image_url)} alt={p.name} loading="lazy" onError={(event) => { event.currentTarget.hidden = true; event.currentTarget.nextElementSibling.hidden = false; }} /><span className="role-product-fallback" hidden>🌱</span></> : <span>🌱</span>}</button><div className="product-card-content product-info"><span className="section-kicker">{p.category}</span><h3>{p.name}</h3><p>{p.crop} · {p.quantity_kg} kg available</p><p>{p.farmer} · {p.location}{p.market ? ` / ${p.market}` : ''}</p><strong>{money(p.price_per_kg)} <small>/ kg</small></strong><button className={`add-button${recentlyAdded === p.id ? ' added' : ''}`} onClick={() => add(p, Math.min(1, Number(p.quantity_kg)))}>{recentlyAdded === p.id ? 'ADDED' : 'ADD TO CART'}</button></div></article>)}</div>}
    <FarmDiscoverySection onAdd={(product) => add(product, Math.min(1, Number(product.quantity_kg)))} />
    {detail && <div className="role-modal-backdrop" role="presentation" onClick={() => setDetail(null)}><section className="role-modal" role="dialog" aria-modal="true" aria-label="Product details" onClick={(e) => e.stopPropagation()}><button className="role-modal-close" onClick={() => setDetail(null)}>×</button><span className="section-kicker">PRODUCT DETAILS</span><h2>{detail.name}</h2><p>{detail.description || detail.crop}</p><p>{detail.farmer} · {detail.location}</p><p>{money(detail.price_per_kg)} / kg · {detail.quantity_kg} kg available</p><label>Quantity (kg)<input type="number" min="0.001" max={detail.quantity_kg} step="0.001" value={qty} onChange={(e) => setQty(e.target.value)} /></label><button className="yellow-button" onClick={() => add(detail)}>ADD TO BASKET</button></section></div>}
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

function FarmProfileEditor() {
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
  return <section className="farm-profile-editor" aria-labelledby="farm-editor-title"><div className="farm-editor-heading"><div><span className="section-kicker">YOUR FARM STORY</span><h2 id="farm-editor-title">Farm profile</h2></div><p>Share your real farm details with buyers.</p></div>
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

const emptyProduct = { name: '', crop: '', category: 'Vegetables', description: '', price_per_kg: '', quantity_kg: '', location: '', market: '' };
export function FarmerPage({ user }) {
  const [products, setProducts] = useState([]); const [orders, setOrders] = useState([]); const [summary, setSummary] = useState({}); const [marketInsights, setMarketInsights] = useState([]); const [marketError, setMarketError] = useState(''); const [form, setForm] = useState(emptyProduct); const [editing, setEditing] = useState(null); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [loading, setLoading] = useState(true);
  const [imageFile, setImageFile] = useState(null);
  const refresh = async ({ preserveError = false } = {}) => { setLoading(true); if (!preserveError) setError(''); try { const [p,o,s] = await Promise.all([getFarmerProducts(),getFarmerOrders(),getFarmerSummary()]); setProducts(p.products || []); setOrders(o.orders || []); setSummary(s || {}); } catch (err) { setProducts([]); setOrders([]); setSummary({}); if (!preserveError) setError(err.message); } try { const insightData = await getFarmerMarketInsights(); setMarketInsights(insightData.observations || []); setMarketError(''); } catch (err) { setMarketInsights([]); setMarketError(err.message); } finally { setLoading(false); } };
  useEffect(() => { refresh(); }, []);
  const submit = async (e) => { e.preventDefault(); setError(''); try { const payload = { ...form, price_per_kg: Number(form.price_per_kg), quantity_kg: Number(form.quantity_kg) }; const product = editing ? await updateFarmerProduct(editing,payload) : await createFarmerProduct(payload); setEditing(product.id); setForm(payload); if (imageFile) await uploadProductImage(product.id, imageFile); setImageFile(null); setForm(emptyProduct); setEditing(null); setNotice('Listing saved.'); await refresh(); } catch (err) { await refresh({ preserveError: true }); setError(err.message); } };
  const startEdit = (p) => { setEditing(p.id); setImageFile(null); setForm({ name:p.name,crop:p.crop,category:p.category,description:p.description,price_per_kg:p.price_per_kg,quantity_kg:p.quantity_kg,location:p.location,market:p.market||'' }); };
  const changeStatus = async (id,status) => { try { await setFarmerOrderStatus(id,status); await refresh(); } catch (err) { setError(err.message); } };
  return <section className="inner-page dashboard-page farmer-workspace"><div className="inner-page-intro"><span className="section-kicker">09 / THE FARMER CENTRE</span><h1>Your farm.<br/><em>Your future.</em></h1><p>Welcome, {user.name}. Manage your own listings and incoming orders.</p></div>
    <div className="dashboard-stats role-stats farmer-summary-stats">{[['Active listings',summary.available_listings],['Available inventory',`${Number(summary.total_inventory_kg || 0).toLocaleString()} kg`],['Pending orders',summary.pending_orders],['Delivered sales',money(summary.completed_sales)]].map(([label,value])=><div className="stat-card" key={label}><span>{label}</span><strong>{value ?? '—'}</strong></div>)}</div>
    <FarmProfileEditor />
    {error && <p className="role-error" role="alert">{error}</p>}{notice && <p className="role-notice">{notice}</p>}
    <div className="role-columns farmer-listing-layout"><div className="account-card farmer-product-editor"><div className="farmer-panel-heading"><div><span className="section-kicker">SELL ON AGRIFAIR</span><h2>{editing ? 'Edit listing' : 'Add a product'}</h2></div>{editing && <button type="button" className="text-link" onClick={()=>{setEditing(null);setImageFile(null);setForm(emptyProduct)}}>Cancel edit</button>}</div><p className="farmer-panel-intro">Add clear details so buyers can compare your harvest and order by kilogram.</p><form className="role-form" onSubmit={submit}>
      <div className="product-upload-fields">
        <label className="product-field-wide">Product name<input required maxLength="120" placeholder="e.g. Fresh field tomatoes" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
        <label>Crop<input required maxLength="80" placeholder="Tomato" value={form.crop} onChange={e=>setForm({...form,crop:e.target.value})}/></label>
        <label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{['Vegetables','Fruits','Grains','Pulses','Dairy','Other'].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Price per kg<input required type="number" min="0.001" step="0.01" inputMode="decimal" placeholder="0.00" value={form.price_per_kg} onChange={e=>setForm({...form,price_per_kg:e.target.value})}/></label>
        <label>Available quantity (kg)<input required type="number" min="0.001" step="0.001" inputMode="decimal" placeholder="0.000" value={form.quantity_kg} onChange={e=>setForm({...form,quantity_kg:e.target.value})}/></label>
        <label>Farm location<input required maxLength="180" placeholder="Village, district" value={form.location} onChange={e=>setForm({...form,location:e.target.value})}/></label>
        <label>Market / APMC <span className="farm-field-hint">Optional</span><input maxLength="150" placeholder="Nearby market" value={form.market} onChange={e=>setForm({...form,market:e.target.value})}/></label>
        <label className="product-field-wide">Product description <span className="farm-field-hint">Optional</span><textarea maxLength="2000" placeholder="Harvest details, freshness or growing notes" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
        <label className="product-photo-upload product-field-wide">Product photograph <span className="farm-field-hint">JPG, PNG or WEBP · up to 8 MB</span><input type="file" accept={PHOTO_ACCEPT} onChange={(event)=>{const selected=event.target.files?.[0]||null;if(selected&&!validatePhoto(selected)){setError('Choose a JPG, PNG or WEBP image no larger than 8 MB.');event.target.value='';return}setImageFile(selected);setError('')}} />{imageFile&&<span className="upload-file-name">{imageFile.name} selected</span>}</label>
      </div><button className="yellow-button">{editing?'SAVE LISTING CHANGES':'PUBLISH PRODUCT LISTING'}</button>
    </form></div>
      <div><h2>Your listings</h2>{products.map(p=><article className="role-list-row" key={p.id}><div>{p.image_url && <img className="role-list-image" src={mediaUrl(p.image_url)} alt={p.name} loading="lazy" onError={(event)=>{event.currentTarget.hidden=true}} />}<b>{p.name}</b><p>{p.category} · {p.crop}</p><p>{money(p.price_per_kg)}/kg · {p.quantity_kg} kg · {p.location} · {p.available?'Available':'Unavailable'}</p><p>Listed {new Date(p.created_at).toLocaleDateString()}</p></div><div className="role-row-actions"><button onClick={()=>startEdit(p)}>Edit</button><button onClick={async()=>{try{await updateFarmerProduct(p.id,{available:!p.available});await refresh()}catch(e){setError(e.message)}}}>{p.available?'Pause':'Publish'}</button><button onClick={async()=>{if(confirm('Delete this listing?')){try{await deleteFarmerProduct(p.id);await refresh()}catch(e){setError(e.message)}}}}>Delete</button></div></article>)}{!products.length&&<p>{loading ? 'Loading farmer listings…' : 'No farmer-owned listings yet. Add a listing to show it in the marketplace.'}</p>}</div></div>
    <div className="buyer-orders"><h2>Recent mandi market references</h2><p>Observed mandi modal prices, shown as market references only; they are not your inventory or sales.</p>{marketError && <p className="role-error" role="alert">{marketError}</p>}{marketInsights.map(item => <article className="role-list-row" key={item.crop}><div><b>{item.crop}</b><p>{item.market}, {item.district}</p></div><div><b>{money(item.modal_price_per_kg)} / kg</b><p>Observed {new Date(item.observation_date).toLocaleDateString()}</p></div></article>)}{!marketInsights.length && !marketError && !loading && <p>No recent mandi references are available.</p>}</div><div className="buyer-orders"><h2>Incoming orders</h2>{orders.map(order=><article className="role-order-card" key={order.id}><div><b>{order.order_code}</b><span>{order.status} · {order.buyer_name} · {new Date(order.created_at).toLocaleString()}</span><p>{order.items.map(i=>`${i.product_name} · ${i.quantity_kg} kg`).join(' / ')} · {money(order.subtotal)}</p><small>Deliver to: {order.delivery_address}</small></div><div className="role-row-actions">{order.status==='Pending'&&<><button onClick={()=>changeStatus(order.id,'Accepted')}>Accept</button><button onClick={()=>changeStatus(order.id,'Rejected')}>Reject</button></>}{order.status==='Accepted'&&<button onClick={()=>changeStatus(order.id,'Processing')}>Processing</button>}{order.status==='Processing'&&<button onClick={()=>changeStatus(order.id,'Shipped')}>Mark shipped</button>}{order.status==='Shipped'&&<button onClick={()=>changeStatus(order.id,'Delivered')}>Mark delivered</button>}</div></article>)}{!orders.length&&<p>No incoming orders yet.</p>}</div>
  </section>;
}

export function BuyerCartPage({ user, onContinue, onCartChanged, cartVersion, onOrders }) {
  const [cart,setCart]=useState({items:[],subtotal:0}); const [address,setAddress]=useState(user.delivery_address||''); const [error,setError]=useState(''); const [order,setOrder]=useState(null); const [busy,setBusy]=useState(false); const [loading,setLoading]=useState(true);
  useEffect(()=>{let active=true;setLoading(true);getCart().then(data=>{if(active){setCart(data);setError('')}}).catch(e=>{if(active){setCart({items:[],subtotal:0});setError(e.message)}}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[cartVersion]);
  const run=async(fn)=>{try{await fn();onCartChanged()}catch(e){setError(e.message)}};
  const place=async(e)=>{e.preventDefault();setBusy(true);setError('');try{setOrder(await checkoutOrder(address,'COD_DEMO'));onCartChanged()}catch(err){setError(err.message)}finally{setBusy(false)}};
  if(order)return <section className="inner-page checkout-page"><div className="checkout-success"><span className="section-kicker">ORDER CONFIRMED</span><h2>Thank you for choosing local.</h2><p>Order {order.order_code} · {money(order.subtotal)} · Cash on Delivery demo</p><p>Your order is pending farmer confirmation. No payment was collected.</p><button className="yellow-button" onClick={()=>{setOrder(null);onOrders()}}>VIEW MY ORDERS</button><button className="text-link" onClick={onContinue}>Continue shopping</button></div></section>;
  return <section className="inner-page checkout-page buyer-cart-page"><div className="inner-page-intro"><span className="section-kicker">10 / YOUR AGRIFAIR BASKET</span><h1>Your basket.<br/><em>Freshly picked.</em></h1><p>Check each farmer listing, adjust the quantity and review your total.</p></div>{error&&<p className="role-error" role="alert">{error}</p>}{!cart.items.length?<div className="marketplace-empty"><h3>{loading?'Loading your basket…':'Your basket is empty.'}</h3><p>{loading?'Fetching your saved buyer cart.':'Find fresh produce from local farmers to get started.'}</p><button className="yellow-button" onClick={onContinue}>CONTINUE SHOPPING</button></div>:<div className="role-columns cart-checkout-layout"><div className="buyer-cart-items"><div className="cart-summary-heading"><div><span className="section-kicker">YOUR ITEMS</span><h2>{cart.items.length} {cart.items.length===1?'product':'products'}</h2></div><button className="text-link" onClick={onContinue}>Continue shopping</button></div>{cart.items.map(item=><article className="buyer-cart-item" key={item.product_id}><div className="buyer-cart-thumb">{item.image?<img src={mediaUrl(item.image)} alt={item.name} onError={e=>{e.currentTarget.hidden=true}}/>:<span aria-hidden="true">🌱</span>}</div><div className="buyer-cart-copy"><span className="section-kicker">{item.farmer}</span><h3>{item.name}</h3><p>{item.location} · {money(item.price_per_kg)} / kg</p><label>Quantity <span>(up to {item.available_quantity_kg} kg)</span><input aria-label={`Quantity for ${item.name}`} type="number" min="0.001" max={item.available_quantity_kg} step="0.001" value={item.quantity_kg} onChange={e=>run(()=>updateCartItem(item.product_id,Number(e.target.value)))}/></label></div><div className="buyer-cart-line-price"><span>Line total</span><strong>{money(item.line_total)}</strong><button onClick={()=>run(()=>removeCartItem(item.product_id))}>Remove</button></div></article>)}</div><form className="account-card role-form cart-order-summary" onSubmit={place}><span className="section-kicker">ORDER SUMMARY</span><h2>Delivery details</h2><label>Delivery address<textarea required minLength="5" value={address} onChange={e=>setAddress(e.target.value)}/></label><label>Payment method<select disabled><option>Cash on Delivery (demo)</option></select></label><div className="cart-subtotal-row"><span>Items subtotal</span><strong>{money(cart.subtotal)}</strong></div><p className="role-notice">Demo checkout. No real payment is collected.</p><button className="yellow-button" disabled={busy}>{busy?'PLACING ORDER…':'PLACE ORDER'}</button></form></div>}</section>;
}

export function BuyerOrdersPage() {
  const [orders,setOrders]=useState([]); const [error,setError]=useState(''); const [loading,setLoading]=useState(true); useEffect(()=>{let active=true;getBuyerOrders().then(x=>{if(active){setOrders(x.orders);setError('')}}).catch(e=>{if(active){setOrders([]);setError(e.message)}}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
  return <section className="inner-page buyer-orders"><div className="inner-page-intro"><span className="section-kicker">YOUR PURCHASES</span><h1>Orders<br/><em>and updates.</em></h1></div>{error&&<p className="role-error">{error}</p>}{orders.map(order=><article className="role-order-card" key={order.order_code}><b>{order.order_code}</b><span>{order.status} · {new Date(order.created_at).toLocaleString()}</span><p>{money(order.subtotal)} · {order.payment_method==='COD_DEMO'?'Cash on Delivery (demo)':'Demo payment'}</p><p>{order.farmer_orders.map(part=>`${part.farmer}: ${part.status} — ${part.items.map(i=>`${i.product_name} (${i.quantity_kg} kg)`).join(', ')}`).join(' | ')}</p><small>Delivery: {order.delivery_address}</small></article>)}{!orders.length&&!error&&<p>No orders yet.</p>}</section>;
}
