import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { BarChart3, Database, FileUp, RotateCcw } from 'lucide-react';
import { getHistoricalOptions, getHistoricalPrices, getHistoricalSummary, uploadHistoricalCsv } from './services/api';

const HistoricalPriceChart = lazy(() => import('./HistoricalPriceChart.jsx'));
const blankOptions = { crops: [], districts: [], markets: [] };

class HistoricalChartErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <div className="historical-loading" role="status">
        The chart could not be loaded. Historical observations are still available below.
      </div>;
    }
    return this.props.children;
  }
}

export default function HistoricalPricesPage({ user }) {
  const [summary, setSummary] = useState(null);
  const [options, setOptions] = useState(blankOptions);
  const [filters, setFilters] = useState({ crop: '', district: '', market: '', from_date: '', to_date: '' });
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [file, setFile] = useState(null);
  const [priceUnit, setPriceUnit] = useState('INR_PER_QUINTAL');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    getHistoricalSummary().then((nextSummary) => {
      if (!active) return;
      setSummary(nextSummary);
      setOptions({ ...blankOptions, ...(nextSummary.options || {}) });
      if (nextSummary.latest_date) {
        const end = new Date(`${nextSummary.latest_date}T00:00:00`);
        const start = new Date(end);
        start.setDate(start.getDate() - 365);
        setFilters((current) => ({ ...current, from_date: current.from_date || start.toISOString().slice(0, 10), to_date: current.to_date || nextSummary.latest_date }));
      }
    }).catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!filters.to_date) return undefined;
    let active = true;
    setLoading(true);
    setError('');
    getHistoricalPrices(filters).then((data) => { if (active) setRecords(data.records || []); })
      .catch((err) => { if (active) { setRecords([]); setError(err.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters]);

  const optionsForDistrict = useMemo(() => options.districts || [], [options]);
  const trend = useMemo(() => records.map((row, index) => ({
    date: row.date,
    actual_price_per_kg: row.actual_price_per_kg,
    actual_change_per_kg: index ? Number((row.actual_price_per_kg - records[index - 1].actual_price_per_kg).toFixed(2)) : null,
    predicted_price_per_kg: null,
    predicted_change_per_kg: null,
    low_price_per_kg: row.low_price_per_kg,
    high_price_per_kg: row.high_price_per_kg,
    observations: row.observations,
  })), [records]);

  const onFilter = async (key, value) => {
    const next = { ...filters, [key]: value };
    if (key === 'crop') { next.district = ''; next.market = ''; }
    if (key === 'district') next.market = '';
    setFilters(next);
    try { setOptions({ ...blankOptions, ...(await getHistoricalOptions({ crop: next.crop, district: next.district })) }); }
    catch (err) { setError(err.message); }
  };
  const clearFilters = () => {
    if (!summary?.latest_date) return setFilters({ crop: '', district: '', market: '', from_date: '', to_date: '' });
    const end = new Date(`${summary.latest_date}T00:00:00`);
    const start = new Date(end);
    start.setDate(start.getDate() - 365);
    setFilters({ crop: '', district: '', market: '', from_date: start.toISOString().slice(0, 10), to_date: summary.latest_date });
  };

  const upload = async (event) => {
    event.preventDefault();
    if (!file) return setError('Choose a CSV file to upload.');
    setUploadBusy(true); setProgress(0); setError(''); setNotice('');
    try {
      const result = await uploadHistoricalCsv(file, priceUnit, setProgress);
      setNotice(result.message);
      setFile(null);
      event.currentTarget.reset();
      const nextSummary = await getHistoricalSummary();
      setSummary(nextSummary);
      setOptions({ ...blankOptions, ...(nextSummary.options || {}) });
      const nextFilters = { crop: '', district: '', market: '', from_date: result.first_record_date, to_date: result.last_record_date };
      setFilters(nextFilters);
      const data = await getHistoricalPrices(nextFilters);
      setRecords(data.records || []);
    } catch (err) { setError(err.message); }
    finally { setUploadBusy(false); setProgress(0); }
  };

  return <section className="inner-page historical-page">
    <div className="historical-page-heading"><div className="inner-page-intro"><span className="section-kicker">MARKET DATA / HISTORICAL VIEW</span><h1>See the market<br/><em>over time.</em></h1><p>Review recorded mandi modal prices by crop, district, APMC and date. These are historical references, not live quotes.</p></div><div className="historical-stat-strip"><div><Database size={18}/><span>Usable records</span><strong>{summary?.usable_records?.toLocaleString() ?? '—'}</strong></div><div><span>Crops</span><strong>{summary?.crops ?? '—'}</strong></div><div><span>Markets</span><strong>{summary?.markets ?? '—'}</strong></div></div></div>
    {error && <p className="role-error" role="alert">{error}</p>}{notice && <p className="role-notice" role="status">{notice}</p>}
    <section className="historical-filter-card" aria-label="Historical price filters">
      <label>Crop<select value={filters.crop} onChange={(event) => onFilter('crop', event.target.value)}><option value="">All crops</option>{options.crops.map((crop) => <option key={crop}>{crop}</option>)}</select></label>
      <label>District<select value={filters.district} onChange={(event) => onFilter('district', event.target.value)} disabled={!filters.crop}><option value="">All districts</option>{optionsForDistrict.map((district) => <option key={district}>{district}</option>)}</select></label>
      <label>Market / APMC<select value={filters.market} onChange={(event) => onFilter('market', event.target.value)} disabled={!filters.district}><option value="">All markets</option>{(options.markets || []).map((market) => <option key={market}>{market}</option>)}</select></label>
      <label>From<input type="date" value={filters.from_date} max={filters.to_date || undefined} onChange={(event) => setFilters((current) => ({ ...current, from_date: event.target.value }))}/></label>
      <label>To<input type="date" value={filters.to_date} min={filters.from_date || undefined} onChange={(event) => setFilters((current) => ({ ...current, to_date: event.target.value }))}/></label>
      <button type="button" className="historical-clear-button" onClick={clearFilters}><RotateCcw size={15}/> Clear filters</button>
    </section>
    <section className="historical-chart-card"><div className="historical-section-heading"><div><span className="section-kicker">RECORDED MODAL PRICES</span><h2><BarChart3 size={20}/> Historical trend</h2></div><span>{records.length} daily observations · INR/kg</span></div>
      {loading ? <div className="historical-loading" role="status">Loading historical observations…</div> : records.length ? <div className="historical-main-chart"><HistoricalChartErrorBoundary><Suspense fallback={<div className="historical-loading" role="status">Loading chart…</div>}><HistoricalPriceChart data={trend}/></Suspense></HistoricalChartErrorBoundary></div> : <div className="marketplace-empty"><h3>No matching observations</h3><p>Choose another crop, market or date range.</p></div>}
      {!!records.length && <div className="historical-data-table"><div className="historical-table-heading"><span>Date</span><span>Average modal</span><span>Range</span><span>Market rows</span></div>{records.slice(-8).reverse().map((row) => <div key={row.date}><span>{row.date}</span><strong>₹{row.actual_price_per_kg.toFixed(2)}/kg</strong><span>₹{row.low_price_per_kg.toFixed(2)} – ₹{row.high_price_per_kg.toFixed(2)}</span><span>{row.observations}</span></div>)}</div>}
      <p className="historical-source-note">Historical source prices are stored in INR per quintal and shown as INR per kilogram. When no single APMC is selected, daily values aggregate matching market rows.</p>
    </section>
    {user?.role === 'farmer' && <section className="historical-upload-card"><div><span className="section-kicker">APPEND VERIFIED OBSERVATIONS</span><h2><FileUp size={20}/> Upload a historical CSV</h2><p>Imports are append-only, validated before writing and deduplicated against shipped history and prior uploads.</p></div><form onSubmit={upload}><label>CSV file<input type="file" accept=".csv,text/csv" onChange={(event) => setFile(event.target.files?.[0] || null)} required/></label><label>Modal price unit<select value={priceUnit} onChange={(event) => setPriceUnit(event.target.value)}><option value="INR_PER_QUINTAL">INR per quintal</option><option value="INR_PER_KG">INR per kg</option></select></label><p className="historical-csv-hint">Required columns: crop/commodity, district, market, arrival_date/date, modal_price. State, variety and grade are optional.</p>{uploadBusy && <div className="historical-upload-progress" role="status"><progress max="100" value={progress}/><span>{progress ? `${progress}% uploaded; validating records…` : 'Preparing upload…'}</span></div>}<button className="yellow-button" disabled={uploadBusy}>{uploadBusy ? 'IMPORTING…' : 'VALIDATE AND IMPORT CSV'}</button></form></section>}
  </section>;
}
