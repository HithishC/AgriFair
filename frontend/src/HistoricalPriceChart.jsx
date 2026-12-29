import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  const money = (value) => value == null ? 'Unavailable' : `INR ${Number(value).toFixed(2)}/kg`;
  return <div className="historical-chart-tooltip"><strong>{label}</strong><div>Actual: {money(point.actual_price_per_kg)}</div><div>Actual change: {money(point.actual_change_per_kg)}</div><div>Predicted: {money(point.predicted_price_per_kg)}</div><div>Predicted change: {money(point.predicted_change_per_kg)}</div></div>;
}

export default function HistoricalPriceChart({ data }) {
  return <ResponsiveContainer width="100%" height="100%">
    <LineChart data={data} margin={{ top: 8, right: 18, left: 8, bottom: 8 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#d9ddcf" />
      <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
      <YAxis tick={{ fontSize: 11 }} width={64} tickFormatter={(value) => `INR ${value}`} label={{ value: 'Price (INR/kg)', angle: -90, position: 'insideLeft' }} />
      <Tooltip content={<ChartTooltip />} />
      <Legend />
      <Line type="monotone" dataKey="actual_price_per_kg" name="Actual mandi price (INR/kg)" stroke="#4d7353" strokeWidth={2} dot={false} connectNulls={false} />
      <Line type="monotone" dataKey="predicted_price_per_kg" name="Model prediction (INR/kg)" stroke="#d19a32" strokeWidth={2} dot={false} connectNulls={false} />
    </LineChart>
  </ResponsiveContainer>;
}
