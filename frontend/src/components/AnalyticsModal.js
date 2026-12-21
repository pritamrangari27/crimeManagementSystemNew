import React, { useEffect, useState } from 'react';
import { Modal, Alert, Spinner } from 'react-bootstrap';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line, Doughnut } from 'react-chartjs-2';
import { dashboardAPI } from '../api/client';

ChartJS.register(
  CategoryScale, LinearScale, LineElement,
  PointElement, ArcElement, Title, Tooltip, Legend, Filler
);

const CHART_COLORS = [
  '#1D4ED8', '#059669', '#DC2626', '#D97706', '#7C3AED',
  '#0284C7', '#EC4899', '#14B8A6', '#F97316', '#6366F1'
];

const AnalyticsModal = ({ show, onHide }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [crimesByType, setCrimesByType] = useState([]);
  const [crimesByMonth, setCrimesByMonth] = useState([]);
  const [firsByMonth, setFirsByMonth] = useState([]);
  const [firStatus, setFirStatus] = useState([]);

  useEffect(() => {
    if (!show) return;
    let active = true;
    const fetchAll = async () => {
      try {
        setLoading(true);
        const [typeRes, monthRes, firsMonthRes, firRes] = await Promise.all([
          dashboardAPI.getCrimesByType(),
          dashboardAPI.getCrimesByMonth(),
          dashboardAPI.getFIRsByMonth(),
          dashboardAPI.getFIRStatus(),
        ]);
        if (!active) return;
        if (typeRes.data?.status === 'success') setCrimesByType(typeRes.data.data || []);
        if (monthRes.data?.status === 'success') setCrimesByMonth(monthRes.data.data || []);
        if (firsMonthRes.data?.status === 'success') setFirsByMonth(firsMonthRes.data.data || []);
        if (firRes.data?.status === 'success') setFirStatus(firRes.data.data || []);
        setError('');
      } catch (err) {
        if (active) setError('Failed to load analytics data. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchAll();
    return () => { active = false; };
  }, [show]);

  const totalCrimes = crimesByType.reduce((s, c) => s + Number(c.count || 0), 0);
  const totalFIRs = firStatus.reduce((s, f) => s + Number(f.count || 0), 0);
  const approvedCount = Number(firStatus.find((f) => f.status === 'Approved')?.count || 0);
  const resolutionRate = totalFIRs > 0 ? ((approvedCount / totalFIRs) * 100).toFixed(1) : '0.0';

  const allMonths = [...new Set([
    ...crimesByMonth.map((c) => c.month),
    ...firsByMonth.map((f) => f.month),
  ])].sort();

  const avgPerMonth = allMonths.length > 0 ? (totalCrimes / allMonths.length).toFixed(1) : '0.0';

  const monthLabels = allMonths.map((m) => {
    const [y, mo] = m.split('-');
    return new Date(y, mo - 1).toLocaleString('default', { month: 'short', year: '2-digit' });
  });

  const crimeMonthMap = Object.fromEntries(crimesByMonth.map((c) => [c.month, Number(c.count)]));
  const firMonthMap = Object.fromEntries(firsByMonth.map((f) => [f.month, Number(f.count)]));

  const monthlyChart = {
    labels: monthLabels,
    datasets: [
      {
        label: 'Crimes',
        data: allMonths.map((m) => crimeMonthMap[m] || 0),
        borderColor: '#DC2626',
        backgroundColor: 'rgba(220, 38, 38, 0.08)',
        fill: true,
        tension: 0.35,
        pointRadius: 4,
      },
      {
        label: 'FIRs Filed',
        data: allMonths.map((m) => firMonthMap[m] || 0),
        borderColor: '#1D4ED8',
        backgroundColor: 'rgba(29, 78, 216, 0.08)',
        fill: true,
        tension: 0.35,
        pointRadius: 4,
      },
    ],
  };

  const topTypes = crimesByType.slice(0, 8);
  const typeChart = {
    labels: topTypes.map((c) => c.crime_type || 'Unknown'),
    datasets: [
      {
        data: topTypes.map((c) => Number(c.count || 0)),
        backgroundColor: CHART_COLORS,
        borderWidth: 1.5,
        borderColor: '#FFFFFF',
      },
    ],
  };

  return (
    <Modal show={show} onHide={onHide} size="xl" centered dialogClassName="fir-view-modal">
      <Modal.Header closeButton style={{ background: '#0F172A', color: '#FFFFFF', borderBottom: '2px solid #1D4ED8', padding: '12px 18px' }}>
        <Modal.Title style={{ fontSize: '1.02rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
          <i className="fas fa-chart-pie" style={{ color: '#60A5FA' }}></i>
          <span>Crime Analytics</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body style={{ padding: '16px', background: '#F1F5F9' }}>
        {error && <Alert variant="danger" className="mb-3">{error}</Alert>}

        {loading ? (
          <div className="bento-card cm-inline-loader" style={{ minHeight: 280 }}>
            <Spinner animation="border" role="status" />
            <span>Loading analytics...</span>
          </div>
        ) : (
          <>
            {/* Compact 4-KPI Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 14 }}>
              {[
                { label: 'Total Crimes', value: totalCrimes, color: '#DC2626', icon: 'fas fa-exclamation-triangle', bg: '#FEE2E2' },
                { label: 'Total FIRs', value: totalFIRs, color: '#1D4ED8', icon: 'fas fa-file-alt', bg: '#DBEAFE' },
                { label: 'Avg / Month', value: avgPerMonth, color: '#D97706', icon: 'fas fa-chart-line', bg: '#FEF3C7' },
                { label: 'Resolution Rate', value: `${resolutionRate}%`, color: '#059669', icon: 'fas fa-check-circle', bg: '#DCFCE7' },
              ].map((kpi) => (
                <div key={kpi.label} className="bento-card" style={{ padding: '12px 14px', borderTop: `3px solid ${kpi.color}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748B', letterSpacing: '0.04em' }}>{kpi.label}</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 800, color: kpi.color, marginTop: 2 }}>{kpi.value}</div>
                  </div>
                  <div style={{ width: 34, height: 34, borderRadius: 8, background: kpi.bg, color: kpi.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <i className={kpi.icon}></i>
                  </div>
                </div>
              ))}
            </div>

            {/* 2-Column Charts Grid */}
            <div className="am-charts-grid">
              <div className="bento-card" style={{ padding: '14px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#0F172A', marginBottom: 10 }}>
                  <i className="fas fa-chart-line me-2" style={{ color: '#DC2626' }}></i>Monthly Crime &amp; FIR Trends
                </div>
                <div style={{ height: 245 }}>
                  <Line
                    data={monthlyChart}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { position: 'top' } },
                      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                    }}
                  />
                </div>
              </div>

              <div className="bento-card" style={{ padding: '14px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#0F172A', marginBottom: 10 }}>
                  <i className="fas fa-chart-pie me-2" style={{ color: '#1D4ED8' }}></i>Crimes by Type
                </div>
                <div style={{ height: 245 }}>
                  <Doughnut
                    data={typeChart}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { position: 'right', labels: { boxWidth: 12, font: { size: 11 } } } },
                    }}
                  />
                </div>
              </div>
            </div>
          </>
        )}

        <style>{`
          .am-charts-grid {
            display: grid;
            grid-template-columns: 1.4fr 1fr;
            gap: 14px;
            align-items: stretch;
          }
          @media (max-width: 992px) {
            .am-charts-grid {
              grid-template-columns: 1fr;
            }
          }
        `}</style>
      </Modal.Body>
    </Modal>
  );
};

export default AnalyticsModal;
