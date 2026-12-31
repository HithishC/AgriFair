import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, BarChart3, ChevronDown, Leaf, MapPin, ShieldCheck, ShoppingBasket, Sprout, Store, Users } from 'lucide-react';
import { getHistoricalSummary, mediaUrl } from './services/api';
import { cropImageUrl, handleProductImageError } from './productImages';

const FarmScene = lazy(() => import('./FarmScene.jsx'));
const SECTIONS = ['Home', 'Marketplace', 'Fair price', 'Market insights', 'Get started'];

export default function HomeExperience({ products = [], productsLoading, productsError, onNavigate, onSignIn, user, onStart }) {
  const [active, setActive] = useState(0);
  const [sceneVisible, setSceneVisible] = useState(false);
  const [history, setHistory] = useState(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const sectionRefs = useRef([]);
  const activeProducts = useMemo(() => products.filter((item) => item.available && Number(item.quantity_kg) > 0), [products]);
  const farmerCount = useMemo(() => new Set(activeProducts.map((item) => item.farmer_id)).size, [activeProducts]);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(motion.matches);
    const update = () => setReducedMotion(motion.matches);
    motion.addEventListener?.('change', update);
    return () => motion.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    let alive = true;
    getHistoricalSummary().then((data) => { if (alive) setHistory(data); }).catch(() => { if (alive) setHistory(null); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const node = sectionRefs.current[0];
    if (!node || reducedMotion) return undefined;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSceneVisible(true); observer.disconnect(); } }, { rootMargin: '180px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [reducedMotion]);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActive(Number(visible.target.dataset.index));
    }, { threshold: [0.35, 0.55, 0.7] });
    sectionRefs.current.forEach((node) => node && observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const goTo = (index) => sectionRefs.current[index]?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  const handleKeys = (event) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'PageDown' || event.key === 'ArrowDown') { event.preventDefault(); goTo(Math.min(SECTIONS.length - 1, active + 1)); }
    if (event.key === 'PageUp' || event.key === 'ArrowUp') { event.preventDefault(); goTo(Math.max(0, active - 1)); }
  };

  const featured = activeProducts.slice(0, 4);
  const firstProduct = activeProducts[0];
  return <div className="home-experience" tabIndex={0} onKeyDown={handleKeys}>
    <div className="home-section-index" aria-label="Page sections">{SECTIONS.map((section, index) => <button key={section} className={active === index ? 'is-active' : ''} onClick={() => goTo(index)} aria-label={`Go to ${section}`} aria-current={active === index ? 'step' : undefined}><span>{String(index + 1).padStart(2, '0')}</span></button>)}</div>
    <section className="home-scene-section" ref={(node) => { sectionRefs.current[0] = node; }} data-index="0" aria-label="AgriFair introduction">
      <div className="home-scene-backdrop" />
      {sceneVisible && !reducedMotion && <Suspense fallback={null}><div className="home-scene-canvas"><FarmScene /></div></Suspense>}
      <div className="home-scene-shade" />
      <div className="home-hero-content">
        <span className="home-eyebrow"><Sprout size={15} /> FARM TO MARKET, WITH FAIRNESS</span>
        <h1>Fair Prices.<br/>Better Farming.<br/><em>Stronger Futures.</em></h1>
        <p>AgriFair brings farmers and buyers together with clear listings, direct orders and useful mandi price context.</p>
        <div className="home-hero-actions"><button className="home-primary-action" onClick={() => onNavigate('Marketplace')}>Explore Marketplace <ArrowUpRight size={18}/></button><button className="home-secondary-action" onClick={() => onStart()}>{user ? 'Open your dashboard' : 'Get Started'} <ArrowRight size={17}/></button>{!user && <button className="home-inline-signin" onClick={onSignIn}>Already a member? Sign in</button>}</div>
      </div>
      <div className="home-floating-insights" aria-label="Current AgriFair information">
        <article className="home-insight-card home-insight-farmers"><span><Users size={16}/> FARMERS WITH LIVE LISTINGS</span><strong>{productsLoading ? '…' : farmerCount}</strong><small>Based on current marketplace listings</small></article>
        <article className="home-insight-card home-insight-products"><span><Store size={16}/> AVAILABLE PRODUCE</span><strong>{productsLoading ? '…' : activeProducts.length}</strong><small>{firstProduct ? `${firstProduct.crop} from ${firstProduct.location}` : 'Live listings from local farms'}</small></article>
        <article className="home-insight-card home-insight-history"><span><BarChart3 size={16}/> HISTORICAL OBSERVATIONS</span><strong>{history?.usable_records ? Number(history.usable_records).toLocaleString() : '—'}</strong><small>{history?.earliest_date ? `${history.earliest_date} to ${history.latest_date}` : 'Mandi records available for insight'}</small></article>
      </div>
      <button className="home-scroll-cue" onClick={() => goTo(1)} aria-label="Scroll to marketplace"><span>SCROLL TO EXPLORE</span><ArrowDown size={17}/></button>
      {productsError && <span className="home-data-note">Marketplace data is temporarily unavailable.</span>}
    </section>

    <section className="home-story-section home-market-section" ref={(node) => { sectionRefs.current[1] = node; }} data-index="1">
      <div className="home-section-copy"><span className="home-eyebrow dark"><Leaf size={15}/> THE AGRIFAIR MARKET</span><h2>Fresh harvests,<br/><em>closer to home.</em></h2><p>Browse available produce shared by local growers. Every price, quantity and listing is connected to the live marketplace.</p><button className="home-dark-action" onClick={() => onNavigate('Marketplace')}>Shop the marketplace <ArrowUpRight size={18}/></button><div className="home-trust-line"><span><ShieldCheck size={16}/> Farmer-listed produce</span><span><ShoppingBasket size={16}/> Direct buyer orders</span></div></div>
      <div className="home-feature-grid">{featured.map((product) => <article className="home-feature-product" key={product.id}><div className="home-feature-image" data-crop={product.crop}><img src={product.image_url ? mediaUrl(product.image_url) : cropImageUrl(product.crop)} alt={product.name} loading="lazy" onError={(event) => handleProductImageError(event, product.crop)}/><span>{product.category}</span></div><div className="home-feature-copy"><strong>{product.name}</strong><span>{product.location}</span><b>₹{Number(product.price_per_kg).toFixed(2)} <small>/ kg</small></b></div></article>)}{!featured.length && <div className="home-products-empty">{productsLoading ? 'Loading current harvests…' : productsError || 'New farmer listings will appear here.'}</div>}</div>
      <button className="home-section-next" onClick={() => goTo(2)} aria-label="Continue to fair price section"><ChevronDown/></button>
    </section>

    <section className="home-story-section home-fair-section" ref={(node) => { sectionRefs.current[2] = node; }} data-index="2">
      <div className="home-fair-art" aria-hidden="true"><div className="home-fair-ring"><div className="home-fair-leaf"><ShieldCheck size={64}/></div><span>±10%</span></div><div className="home-fair-note home-fair-note-top">CLEAR REFERENCE</div><div className="home-fair-note home-fair-note-bottom">BETTER INFORMED</div></div>
      <div className="home-section-copy"><span className="home-eyebrow dark"><ShieldCheck size={15}/> FAIR PRICE ANALYSIS</span><h2>Know the reference.<br/><em>Choose with clarity.</em></h2><p>Farmers can compare an entered selling price with the existing backend mandi benchmark and its established ±10% fairness band.</p><div className="home-process-list"><div><i>01</i><span><b>Choose a crop and market</b><small>Use the supported crop and mandi combinations.</small></span></div><div><i>02</i><span><b>Enter your asking price</b><small>Prices are compared in INR per kilogram.</small></span></div><div><i>03</i><span><b>Review the assessment</b><small>See the reference, range and recommendation.</small></span></div></div>{user?.role === 'farmer' && <button className="home-dark-action" onClick={() => onNavigate('Fair Price Analysis')}>Open Fair Price Analysis <ArrowUpRight size={18}/></button>}</div>
      <button className="home-section-next" onClick={() => goTo(3)} aria-label="Continue to historical insights"><ChevronDown/></button>
    </section>

    <section className="home-story-section home-history-section" ref={(node) => { sectionRefs.current[3] = node; }} data-index="3">
      <div className="home-history-head"><span className="home-eyebrow dark"><BarChart3 size={15}/> HISTORICAL MARKET INSIGHTS</span><h2>See the seasons<br/><em>behind the price.</em></h2><p>Explore recorded mandi observations for context over time. Historical prices describe past records and are not live market quotes.</p></div>
      <div className="home-history-panel"><div className="home-history-metric"><span>OBSERVATIONS</span><strong>{history?.usable_records ? Number(history.usable_records).toLocaleString() : '—'}</strong><small>Processed mandi records</small></div><div className="home-history-metric"><span>CROPS TRACKED</span><strong>{history?.crops ?? '—'}</strong><small>Available in the historical dataset</small></div><div className="home-history-metric"><span>MARKETS COVERED</span><strong>{history?.markets ?? '—'}</strong><small>Recorded market names</small></div><div className="home-history-range"><span>DATA WINDOW</span><strong>{history?.earliest_date || '—'} <ArrowRight size={16}/> {history?.latest_date || '—'}</strong><button className="home-dark-action" onClick={() => onNavigate('Historical Prices')}>Explore historical prices <ArrowUpRight size={18}/></button></div></div>
      <div className="home-insight-footnote"><MapPin size={15}/> Historical mandi observations are shown separately from current farmer marketplace listings.</div><button className="home-section-next" onClick={() => goTo(4)} aria-label="Continue to get started"><ChevronDown/></button>
    </section>

    <section className="home-story-section home-start-section" ref={(node) => { sectionRefs.current[4] = node; }} data-index="4">
      <span className="home-eyebrow"><Sprout size={15}/> A BETTER MARKET STARTS TOGETHER</span><h2>Grow good things.<br/><em>Make fair connections.</em></h2><p>Sell your harvest or find fresh produce from farmers. AgriFair keeps listings, orders and price context together.</p><div className="home-start-choices"><button onClick={() => onStart('farmer')}><span className="home-start-icon"><Sprout/></span><span><b>I'm a farmer</b><small>Manage your listings, farm profile and incoming orders.</small></span><ArrowUpRight/></button><button onClick={() => onStart('buyer')}><span className="home-start-icon"><ShoppingBasket/></span><span><b>I'm a buyer</b><small>Find produce, build a basket and place an order.</small></span><ArrowUpRight/></button></div><div className="home-start-bottom"><span>AGRI FAIR / FARM TO MARKET</span><span className="home-account-actions"><button onClick={() => onNavigate('Marketplace')}>Browse all listings <ArrowRight size={16}/></button>{!user && <button onClick={onSignIn}>Sign in</button>}</span></div>
    </section>
  </div>;
}
