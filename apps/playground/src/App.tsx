import React, { useState, useEffect, lazy, Suspense } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '@aibyters/theme';
import { Sidebar } from './components/Sidebar';
import { SearchBar } from './components/SearchBar';
import { ThemeToggle } from './components/ThemeToggle';
const Overview = lazy(() => import('./pages/Overview'));
const DashboardShowcase = lazy(() => import('./pages/DashboardShowcase'));

// KPI Pages
const MetricCardPage = lazy(() => import('./pages/kpi/MetricCardPage'));
const DeltaCardPage = lazy(() => import('./pages/kpi/DeltaCardPage'));
const TargetCardPage = lazy(() => import('./pages/kpi/TargetCardPage'));
const SparklineCardPage = lazy(() => import('./pages/kpi/SparklineCardPage'));
const SeverityCardPage = lazy(() => import('./pages/kpi/SeverityCardPage'));
const ProgressCardPage = lazy(() => import('./pages/kpi/ProgressCardPage'));

// BI Pages
const LineChartPage = lazy(() => import('./pages/bi/LineChartPage'));
const AreaChartPage = lazy(() => import('./pages/bi/AreaChartPage'));
const BarChartPage = lazy(() => import('./pages/bi/BarChartPage'));
const ColumnChartPage = lazy(() => import('./pages/bi/ColumnChartPage'));
const ComboChartPage = lazy(() => import('./pages/bi/ComboChartPage'));
const FunnelChartPage = lazy(() => import('./pages/bi/FunnelChartPage'));
const DataTablePage = lazy(() => import('./pages/bi/DataTablePage'));
const WaterfallChartPage = lazy(() => import('./pages/bi/WaterfallChartPage'));
const MatrixTablePage = lazy(() => import('./pages/bi/MatrixTablePage'));
const PieChartPage = lazy(() => import('./pages/bi/PieChartPage'));
const DonutChartPage = lazy(() => import('./pages/bi/DonutChartPage'));
const RadarChartPage = lazy(() => import('./pages/bi/RadarChartPage'));
const ScatterChartPage = lazy(() => import('./pages/bi/ScatterChartPage'));
const BubbleChartPage = lazy(() => import('./pages/bi/BubbleChartPage'));
const TreemapChartPage = lazy(() => import('./pages/bi/TreemapChartPage'));
const SankeyChartPage = lazy(() => import('./pages/bi/SankeyChartPage'));
const RadialBarChartPage = lazy(() => import('./pages/bi/RadialBarChartPage'));
const StackedAreaChartPage = lazy(() => import('./pages/bi/StackedAreaChartPage'));
const GaugeChartPage = lazy(() => import('./pages/bi/GaugeChartPage'));
const TimelineChartPage = lazy(() => import('./pages/bi/TimelineChartPage'));
const BulletChartPage = lazy(() => import('./pages/bi/BulletChartPage'));
const PolarAreaChartPage = lazy(() => import('./pages/bi/PolarAreaChartPage'));
const CompetitivePositioningPage = lazy(() => import('./pages/bi/CompetitivePositioningPage'));
const SWOTAnalysisPage = lazy(() => import('./pages/bi/SWOTAnalysisPage'));
const RiskMatrixPage = lazy(() => import('./pages/bi/RiskMatrixPage'));
const PestleAnalysisPage = lazy(() => import('./pages/bi/PestleAnalysisPage'));

// DS Pages
const ForecastBandPage = lazy(() => import('./pages/ds/ForecastBandPage'));
const AnomalyTimelinePage = lazy(() => import('./pages/ds/AnomalyTimelinePage'));
const HistogramChartPage = lazy(() => import('./pages/ds/HistogramChartPage'));
const BoxPlotChartPage = lazy(() => import('./pages/ds/BoxPlotChartPage'));
const HeatmapChartPage = lazy(() => import('./pages/ds/HeatmapChartPage'));
const ControlChartPage = lazy(() => import('./pages/ds/ControlChartPage'));
const ViolinChartPage = lazy(() => import('./pages/ds/ViolinChartPage'));
const CandlestickChartPage = lazy(() => import('./pages/ds/CandlestickChartPage'));
const VolcanoPlotPage = lazy(() => import('./pages/ds/VolcanoPlotPage'));

// Geo Pages
const ChoroplethMapPage = lazy(() => import('./pages/geo/ChoroplethMapPage'));
const BubbleMapPage = lazy(() => import('./pages/geo/BubbleMapPage'));
const ConnectionMapPage = lazy(() => import('./pages/geo/ConnectionMapPage'));
const TileMapPage = lazy(() => import('./pages/geo/TileMapPage'));

// Network Pages
const NetworkGraphPage = lazy(() => import('./pages/network/NetworkGraphPage'));
const DependencyTreePage = lazy(() => import('./pages/network/DependencyTreePage'));
const ChordDiagramPage = lazy(() => import('./pages/network/ChordDiagramPage'));

// AI Pages
const InsightCardPage = lazy(() => import('./pages/ai/InsightCardPage'));
const RecommendationCardPage = lazy(() => import('./pages/ai/RecommendationCardPage'));

// Flow Pages
const FlowDiagramPage = lazy(() => import('./pages/flow/FlowDiagramPage'));


// Reconciliation dashboard additions
const RankedBarChartPage = lazy(() => import('./pages/bi/RankedBarChartPage'));
const WaffleChartPage = lazy(() => import('./pages/bi/WaffleChartPage'));
const DivergingBarChartPage = lazy(() => import('./pages/bi/DivergingBarChartPage'));
const ProgressRingGroupPage = lazy(() => import('./pages/bi/ProgressRingGroupPage'));
const CompositionBandChartPage = lazy(() => import('./pages/bi/CompositionBandChartPage'));
const DumbbellChartPage = lazy(() => import('./pages/bi/DumbbellChartPage'));
const LollipopChartPage = lazy(() => import('./pages/bi/LollipopChartPage'));
const ParetoChartPage = lazy(() => import('./pages/bi/ParetoChartPage'));
const SlopeChartPage = lazy(() => import('./pages/bi/SlopeChartPage'));
const PairedBarChartPage = lazy(() => import('./pages/bi/PairedBarChartPage'));
const StatusStripChartPage = lazy(() => import('./pages/bi/StatusStripChartPage'));
const MetricStripPage = lazy(() => import('./pages/kpi/MetricStripPage'));
const ResponsiveLab = lazy(() => import('./pages/ResponsiveLab'));
const AgentStudio = lazy(() => import('./pages/AgentStudio'));
const AgentCoverage = lazy(() => import('./pages/AgentCoverage'));
const VisualStoryPage = lazy(() => import('./pages/VisualStory'));

export default function App() {
  const [search, setSearch] = useState('');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [isShowcase, setIsShowcase] = useState(() => window.location.hash.split('?')[0] === '#/showcase');
  useEffect(() => { const update = () => setIsShowcase(window.location.hash.split('?')[0] === '#/showcase'); window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update); }, []);

  if (isShowcase) return <ThemeProvider theme="dark"><Suspense fallback={<p role="status">Loading dashboard…</p>}><DashboardShowcase /></Suspense></ThemeProvider>;

  return (
    <ThemeProvider theme={theme}>
    <HashRouter>
      <div className="app-layout">
        <Sidebar searchQuery={search} />

        <main className="app-main">
          <header className="app-topbar">
            <SearchBar value={search} onChange={setSearch} />
            <ThemeToggle theme={theme} onToggle={() => setTheme(t => t === 'dark' ? 'light' : 'dark')} />
          </header>

          <div className="app-content">
            <Suspense fallback={<p role="status">Loading visualization…</p>}><Routes>
              <Route path="/" element={<Overview />} />
              <Route path="/ai/coverage" element={<AgentCoverage />} />
              <Route path="/ai/story" element={<VisualStoryPage />} />

              {/* KPI */}
              <Route path="/kpi/metric" element={<MetricCardPage />} />
              <Route path="/kpi/delta" element={<DeltaCardPage />} />
              <Route path="/kpi/target" element={<TargetCardPage />} />
              <Route path="/kpi/sparkline" element={<SparklineCardPage />} />
              <Route path="/kpi/severity" element={<SeverityCardPage />} />
              <Route path="/kpi/progress" element={<ProgressCardPage />} />

              {/* BI */}
              <Route path="/bi/line" element={<LineChartPage />} />
              <Route path="/bi/area" element={<AreaChartPage />} />
              <Route path="/bi/bar" element={<BarChartPage />} />
              <Route path="/bi/column" element={<ColumnChartPage />} />
              <Route path="/bi/combo" element={<ComboChartPage />} />
              <Route path="/bi/funnel" element={<FunnelChartPage />} />
              <Route path="/bi/table" element={<DataTablePage />} />
              <Route path="/bi/waterfall" element={<WaterfallChartPage />} />
              <Route path="/bi/matrix" element={<MatrixTablePage />} />
              <Route path="/bi/pie" element={<PieChartPage />} />
              <Route path="/bi/donut" element={<DonutChartPage />} />
              <Route path="/bi/radar" element={<RadarChartPage />} />
              <Route path="/bi/scatter" element={<ScatterChartPage />} />
              <Route path="/bi/bubble" element={<BubbleChartPage />} />
              <Route path="/bi/treemap" element={<TreemapChartPage />} />
              <Route path="/bi/sankey" element={<SankeyChartPage />} />
              <Route path="/bi/radialbar" element={<RadialBarChartPage />} />
              <Route path="/bi/stackedarea" element={<StackedAreaChartPage />} />
              <Route path="/bi/gauge" element={<GaugeChartPage />} />
              <Route path="/bi/timeline" element={<TimelineChartPage />} />
              <Route path="/bi/bullet" element={<BulletChartPage />} />
              <Route path="/bi/polararea" element={<PolarAreaChartPage />} />
              <Route path="/bi/competitive" element={<CompetitivePositioningPage />} />
              <Route path="/bi/swot" element={<SWOTAnalysisPage />} />
              <Route path="/bi/risk" element={<RiskMatrixPage />} />
              <Route path="/bi/pestle" element={<PestleAnalysisPage />} />

              {/* Data Science */}
              <Route path="/ds/forecast" element={<ForecastBandPage />} />
              <Route path="/ds/anomaly" element={<AnomalyTimelinePage />} />
              <Route path="/ds/histogram" element={<HistogramChartPage />} />
              <Route path="/ds/boxplot" element={<BoxPlotChartPage />} />
              <Route path="/ds/heatmap" element={<HeatmapChartPage />} />
              <Route path="/ds/control" element={<ControlChartPage />} />
              <Route path="/ds/violin" element={<ViolinChartPage />} />
              <Route path="/ds/candlestick" element={<CandlestickChartPage />} />
              <Route path="/ds/volcano" element={<VolcanoPlotPage />} />

              {/* Geo */}
              <Route path="/geo/choropleth" element={<ChoroplethMapPage />} />
              <Route path="/geo/bubblemap" element={<BubbleMapPage />} />
              <Route path="/geo/connectionmap" element={<ConnectionMapPage />} />
              <Route path="/geo/tilemap" element={<TileMapPage />} />

              {/* Network */}
              <Route path="/network/graph" element={<NetworkGraphPage />} />
              <Route path="/network/tree" element={<DependencyTreePage />} />
              <Route path="/network/chord" element={<ChordDiagramPage />} />

              {/* AI */}
              <Route path="/ai/insight" element={<InsightCardPage />} />
              <Route path="/ai/recommendation" element={<RecommendationCardPage />} />

              {/* Flow */}
              <Route path="/flow/diagram" element={<FlowDiagramPage />} />


              {/* Reconciliation dashboard additions */}
              <Route path="/bi/rankedbar" element={<RankedBarChartPage />} />
              <Route path="/bi/waffle" element={<WaffleChartPage />} />
              <Route path="/bi/divergingbar" element={<DivergingBarChartPage />} />
              <Route path="/bi/progressrings" element={<ProgressRingGroupPage />} />
              <Route path="/bi/compositionband" element={<CompositionBandChartPage />} />
              <Route path="/bi/dumbbell" element={<DumbbellChartPage />} />
              <Route path="/bi/lollipop" element={<LollipopChartPage />} />
              <Route path="/bi/pareto" element={<ParetoChartPage />} />
              <Route path="/bi/slope" element={<SlopeChartPage />} />
              <Route path="/bi/pairedbar" element={<PairedBarChartPage />} />
              <Route path="/bi/statusstrip" element={<StatusStripChartPage />} />
              <Route path="/kpi/metricstrip" element={<MetricStripPage />} />
              <Route path="/lab/responsive" element={<ResponsiveLab />} />
              <Route path="/ai/studio" element={<AgentStudio />} />
            </Routes></Suspense>
          </div>
        </main>
      </div>
    </HashRouter>
    </ThemeProvider>
  );
}
