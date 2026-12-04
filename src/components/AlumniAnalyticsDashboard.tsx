import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { BarChart3 } from 'lucide-react';
import type { AlumniItem } from '../types/portal';

interface AlumniAnalyticsDashboardProps {
  allAlumni: AlumniItem[];
  filteredAlumni: AlumniItem[];
  yearFilter: string;
  pathwayFilter: string;
  campusFilter: string;
  onSelectYear: (year: string) => void;
  onSelectPathway: (pathway: string) => void;
  onSelectCampus: (campus: string) => void;
  onResetFilters: () => void;
}

type DashboardScope = 'filtered' | 'all';

interface PathwaySlice {
  jalur: string;
  count: number;
  percentage: number;
  color: string;
}

interface YearDatum {
  year: string;
  total: number;
  byPathway: Record<string, number>;
}

interface CampusDatum {
  kampus: string;
  count: number;
  percentage: number;
}

const PATHWAY_COLORS: Record<string, string> = {
  SNBP: '#0F766E',
  SNBT: '#0369A1',
  'Mandiri PTN': '#D97706',
  Kedinasan: '#4338CA',
  Beasiswa: '#059669',
  'Luar Negeri': '#0E7490',
  'PTS / Swasta': '#64748B',
  Lainnya: '#78716C',
};

const FALLBACK_PALETTE = [
  '#0F766E',
  '#0369A1',
  '#D97706',
  '#4338CA',
  '#059669',
  '#0E7490',
  '#64748B',
  '#78716C',
];

function getPathwayColor(jalur: string, index = 0): string {
  return PATHWAY_COLORS[jalur] || FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];
}

export function AlumniAnalyticsDashboard({
  allAlumni,
  filteredAlumni,
  yearFilter,
  pathwayFilter,
  campusFilter,
  onSelectYear,
  onSelectPathway,
  onSelectCampus,
  onResetFilters,
}: AlumniAnalyticsDashboardProps) {
  const [scope, setScope] = useState<DashboardScope>('filtered');
  const [hoveredPathway, setHoveredPathway] = useState<string | null>(null);
  const [donutTooltip, setDonutTooltip] = useState<{
    x: number;
    y: number;
    slice: PathwaySlice;
  } | null>(null);

  const [hoveredYear, setHoveredYear] = useState<YearDatum | null>(null);
  const [yearTooltipPos, setYearTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredCampus, setHoveredCampus] = useState<string | null>(null);

  const donutSvgRef = useRef<SVGSVGElement | null>(null);
  const donutContainerRef = useRef<HTMLDivElement | null>(null);
  const yearSvgRef = useRef<SVGSVGElement | null>(null);
  const yearContainerRef = useRef<HTMLDivElement | null>(null);
  const campusSvgRef = useRef<SVGSVGElement | null>(null);
  const campusContainerRef = useRef<HTMLDivElement | null>(null);

  const [yearChartWidth, setYearChartWidth] = useState(520);
  const [campusChartWidth, setCampusChartWidth] = useState(860);

  useEffect(() => {
    const yearEl = yearContainerRef.current;
    const campusEl = campusContainerRef.current;
    const measure = () => {
      if (yearEl) setYearChartWidth(Math.max(300, Math.floor(yearEl.clientWidth)));
      if (campusEl) setCampusChartWidth(Math.max(320, Math.floor(campusEl.clientWidth)));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      if (yearEl) ro.observe(yearEl);
      if (campusEl) ro.observe(campusEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const dataset = scope === 'filtered' ? filteredAlumni : allAlumni;

  const summary = useMemo(() => {
    const total = dataset.length;
    const campuses = new Set(dataset.map((a) => a.kampus)).size;
    const majors = new Set(dataset.map((a) => a.jurusan)).size;
    const ptnKedinasanCount = dataset.filter((a) =>
      ['SNBP', 'SNBT', 'Mandiri PTN', 'Kedinasan'].includes(a.jalur)
    ).length;
    const ptnPct = total > 0 ? Math.round((ptnKedinasanCount / total) * 1000) / 10 : 0;

    const yearCounts = new Map<string, number>();
    for (const a of dataset) {
      yearCounts.set(a.tahunLulusan, (yearCounts.get(a.tahunLulusan) || 0) + 1);
    }
    let topYear = '-';
    let topYearCount = 0;
    for (const [yr, cnt] of yearCounts.entries()) {
      if (cnt > topYearCount || (cnt === topYearCount && yr > topYear)) {
        topYear = yr;
        topYearCount = cnt;
      }
    }

    return {
      total,
      campuses,
      majors,
      ptnKedinasanCount,
      ptnPct,
      topYear,
      topYearCount,
    };
  }, [dataset]);

  const pathwaySlices: PathwaySlice[] = useMemo(() => {
    const total = dataset.length;
    const counts = new Map<string, number>();
    for (const item of dataset) {
      const key = item.jalur || 'Lainnya';
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id'))
      .map(([jalur, count], idx) => ({
        jalur,
        count,
        percentage: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
        color: getPathwayColor(jalur, idx),
      }));
  }, [dataset]);

  const activePathwayKeys = useMemo(
    () => pathwaySlices.map((s) => s.jalur),
    [pathwaySlices]
  );

  const yearData: YearDatum[] = useMemo(() => {
    const grouped = new Map<string, Record<string, number>>();
    for (const item of dataset) {
      const yr = item.tahunLulusan || 'Lainnya';
      const entry = grouped.get(yr) || {};
      const jalur = item.jalur || 'Lainnya';
      entry[jalur] = (entry[jalur] || 0) + 1;
      grouped.set(yr, entry);
    }
    return Array.from(grouped.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true }))
      .map(([year, byPathway]) => ({
        year,
        total: Object.values(byPathway).reduce((sum, n) => sum + n, 0),
        byPathway,
      }));
  }, [dataset]);

  const campusData: CampusDatum[] = useMemo(() => {
    const total = dataset.length;
    const counts = new Map<string, number>();
    for (const item of dataset) {
      counts.set(item.kampus, (counts.get(item.kampus) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id'))
      .slice(0, 8)
      .map(([kampus, count]) => ({
        kampus,
        count,
        percentage: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
      }));
  }, [dataset]);

  // 1. D3 Donut Chart: Sebaran Jalur Masuk
  useEffect(() => {
    const svgEl = donutSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const size = 204;
    const radius = size / 2 - 10;
    const innerRadius = radius * 0.62;
    svg.attr('viewBox', `0 0 ${size} ${size}`);

    const g = svg.append('g').attr('transform', `translate(${size / 2}, ${size / 2})`);

    if (pathwaySlices.length === 0) {
      g.append('circle')
        .attr('r', (radius + innerRadius) / 2)
        .attr('fill', 'none')
        .attr('stroke', 'var(--chart-grid)')
        .attr('stroke-width', radius - innerRadius);
      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('dy', '0.35em')
        .attr('fill', 'var(--chart-muted)')
        .style('font-size', '12px')
        .text('Tidak ada data');
      return;
    }

    const pie = d3
      .pie<PathwaySlice>()
      .value((d) => d.count)
      .sort(null)
      .padAngle(0.025);

    const arc = d3
      .arc<d3.PieArcDatum<PathwaySlice>>()
      .innerRadius(innerRadius)
      .outerRadius(radius)
      .cornerRadius(3);

    const hoverArc = d3
      .arc<d3.PieArcDatum<PathwaySlice>>()
      .innerRadius(innerRadius - 2)
      .outerRadius(radius + 4)
      .cornerRadius(4);

    g.selectAll<SVGPathElement, d3.PieArcDatum<PathwaySlice>>('path.slice')
      .data(pie(pathwaySlices))
      .enter()
      .append('path')
      .attr('class', 'slice')
      .attr('fill', (d) => d.data.color)
      .attr('d', (d) =>
        hoveredPathway === d.data.jalur || pathwayFilter === d.data.jalur
          ? hoverArc(d) || ''
          : arc(d) || ''
      )
      .attr('opacity', (d) => {
        if (hoveredPathway && hoveredPathway !== d.data.jalur) return 0.35;
        if (pathwayFilter !== 'Semua' && pathwayFilter !== d.data.jalur) return 0.4;
        return 1;
      })
      .style('cursor', 'pointer')
      .on('mouseenter', function (event, d) {
        d3.select(this).attr('d', hoverArc(d) || '');
        setHoveredPathway(d.data.jalur);
        const rect = donutContainerRef.current?.getBoundingClientRect();
        if (rect) {
          setDonutTooltip({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            slice: d.data,
          });
        }
      })
      .on('mousemove', function (event, d) {
        const rect = donutContainerRef.current?.getBoundingClientRect();
        if (rect) {
          setDonutTooltip({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            slice: d.data,
          });
        }
      })
      .on('mouseleave', function (_event, d) {
        d3.select(this).attr('d', arc(d) || '');
        setHoveredPathway(null);
        setDonutTooltip(null);
      })
      .on('click', function (_event, d) {
        onSelectPathway(pathwayFilter === d.data.jalur ? 'Semua' : d.data.jalur);
      });

    const activeSlice = hoveredPathway
      ? pathwaySlices.find((s) => s.jalur === hoveredPathway)
      : pathwayFilter !== 'Semua'
      ? pathwaySlices.find((s) => s.jalur === pathwayFilter)
      : null;

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', -4)
      .attr('fill', 'var(--chart-ink)')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '22px')
      .style('font-weight', '700')
      .text(activeSlice ? `${activeSlice.percentage}%` : String(summary.total));

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', 16)
      .attr('fill', 'var(--chart-muted)')
      .style('font-size', '11px')
      .style('font-weight', '500')
      .text(
        activeSlice ? `${activeSlice.jalur} (${activeSlice.count})` : 'Total Alumni'
      );
  }, [pathwaySlices, hoveredPathway, pathwayFilter, summary.total, onSelectPathway]);

  // 2. D3 Stacked Bar Chart: Sebaran Angkatan per Jalur Masuk
  useEffect(() => {
    const svgEl = yearSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const width = Math.max(300, yearChartWidth);
    const height = 236;
    const margin = { top: 22, right: 16, bottom: 36, left: 36 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    svg.attr('viewBox', `0 0 ${width} ${height}`);

    if (yearData.length === 0) {
      svg
        .append('text')
        .attr('x', width / 2)
        .attr('y', height / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--chart-muted)')
        .style('font-size', '12px')
        .text('Belum ada data angkatan pada filter ini.');
      return;
    }

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    const x = d3
      .scaleBand<string>()
      .domain(yearData.map((d) => d.year))
      .range([0, innerWidth])
      .padding(0.38);

    const maxTotal = d3.max(yearData, (d) => d.total) || 1;
    const y = d3.scaleLinear().domain([0, Math.max(3, maxTotal + 1)]).nice().range([innerHeight, 0]);

    const yTicks = y.ticks(4).filter((t) => Number.isInteger(t));
    g.append('g')
      .selectAll('line.grid')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => y(d))
      .attr('y2', (d) => y(d))
      .attr('stroke', 'var(--chart-grid-soft)')
      .attr('stroke-dasharray', '2,2');

    const yAxis = d3
      .axisLeft(y)
      .tickValues(yTicks)
      .tickSize(0)
      .tickFormat((d) => String(d));

    const yAxisGroup = g.append('g').call(yAxis);
    yAxisGroup.select('.domain').remove();
    yAxisGroup
      .selectAll('text')
      .attr('fill', 'var(--chart-muted)')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '10.5px');

    const stackGen = d3
      .stack<YearDatum, string>()
      .keys(activePathwayKeys)
      .value((d, key) => d.byPathway[key] || 0);

    const stackedSeries = stackGen(yearData);

    // Interactive column backgrounds
    const colBg = g
      .selectAll<SVGGElement, YearDatum>('g.yr-col')
      .data(yearData)
      .enter()
      .append('g')
      .attr('class', 'yr-col')
      .style('cursor', 'pointer')
      .on('mouseenter', function (event, d) {
        setHoveredYear(d);
        const rect = yearContainerRef.current?.getBoundingClientRect();
        if (rect) {
          setYearTooltipPos({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
        }
      })
      .on('mousemove', function (event) {
        const rect = yearContainerRef.current?.getBoundingClientRect();
        if (rect) {
          setYearTooltipPos({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
        }
      })
      .on('mouseleave', () => {
        setHoveredYear(null);
        setYearTooltipPos(null);
      })
      .on('click', (_event, d) => {
        onSelectYear(yearFilter === d.year ? 'Semua' : d.year);
      });

    colBg
      .append('rect')
      .attr('x', (d) => (x(d.year) || 0) - 6)
      .attr('y', 0)
      .attr('width', x.bandwidth() + 12)
      .attr('height', innerHeight)
      .attr('rx', 4)
      .attr('fill', (d) =>
        hoveredYear?.year === d.year || yearFilter === d.year
          ? 'rgba(28, 27, 24, 0.04)'
          : 'transparent'
      );

    // Stacked bars
    for (const series of stackedSeries) {
      const color = getPathwayColor(series.key);
      g.selectAll<SVGRectElement, d3.SeriesPoint<YearDatum>>(`rect.seg-${series.key.replace(/[^a-zA-Z0-9]/g, '')}`)
        .data(series)
        .enter()
        .append('rect')
        .attr('x', (d) => x(d.data.year) || 0)
        .attr('y', (d) => y(d[1]))
        .attr('width', x.bandwidth())
        .attr('height', (d) => Math.max(0, y(d[0]) - y(d[1])))
        .attr('fill', color)
        .attr('opacity', (d) => {
          if (hoveredYear && hoveredYear.year !== d.data.year) return 0.42;
          if (yearFilter !== 'Semua' && yearFilter !== d.data.year) return 0.45;
          return 0.92;
        })
        .style('pointer-events', 'none');
    }

    // Total counts on top of each year column
    g.selectAll<SVGTextElement, YearDatum>('text.yr-total')
      .data(yearData)
      .enter()
      .append('text')
      .attr('x', (d) => (x(d.year) || 0) + x.bandwidth() / 2)
      .attr('y', (d) => y(d.total) - 6)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--chart-ink)')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '11px')
      .style('font-weight', '700')
      .text((d) => `${d.total} alumni`);

    const xAxis = d3
      .axisBottom(x)
      .tickSize(0)
      .tickFormat((d) => `Angkatan ${d}`);
    const xAxisGroup = g
      .append('g')
      .attr('transform', `translate(0, ${innerHeight})`)
      .call(xAxis);
    xAxisGroup.select('.domain').attr('stroke', 'var(--chart-grid)');
    xAxisGroup
      .selectAll('text')
      .attr('dy', '1.2em')
      .attr('fill', 'var(--chart-ink)')
      .style('font-size', '11px')
      .style('font-weight', '600');
  }, [yearData, activePathwayKeys, yearChartWidth, hoveredYear, yearFilter, onSelectYear]);

  // 3. D3 Horizontal Bar Chart: Top Perguruan Tinggi Tujuan
  useEffect(() => {
    const svgEl = campusSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const width = Math.max(320, campusChartWidth);
    const barHeight = 26;
    const gap = 8;
    const margin = {
      top: 8,
      right: 76,
      bottom: 12,
      left: width < 520 ? 150 : 230,
    };
    const innerHeight = Math.max(barHeight, campusData.length * (barHeight + gap) - gap);
    const height = innerHeight + margin.top + margin.bottom;
    const innerWidth = Math.max(80, width - margin.left - margin.right);

    svg.attr('viewBox', `0 0 ${width} ${height}`);

    if (campusData.length === 0) {
      svg
        .append('text')
        .attr('x', width / 2)
        .attr('y', height / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--chart-muted)')
        .style('font-size', '12px')
        .text('Belum ada data kampus tujuan.');
      return;
    }

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    const y = d3
      .scaleBand<string>()
      .domain(campusData.map((d) => d.kampus))
      .range([0, innerHeight])
      .padding(0.2);

    const maxCount = d3.max(campusData, (d) => d.count) || 1;
    const x = d3.scaleLinear().domain([0, maxCount]).range([0, innerWidth]);

    const rows = g
      .selectAll<SVGGElement, CampusDatum>('g.campus-row')
      .data(campusData)
      .enter()
      .append('g')
      .attr('class', 'campus-row')
      .style('cursor', 'pointer')
      .on('mouseenter', (_event, d) => setHoveredCampus(d.kampus))
      .on('mouseleave', () => setHoveredCampus(null))
      .on('click', (_event, d) => {
        onSelectCampus(campusFilter === d.kampus ? 'Semua' : d.kampus);
      });

    // Subtle track background
    rows
      .append('rect')
      .attr('x', 0)
      .attr('y', (d) => y(d.kampus) || 0)
      .attr('width', innerWidth)
      .attr('height', y.bandwidth())
      .attr('rx', 4)
      .attr('fill', 'var(--chart-track)');

    // Data fill bar
    rows
      .append('rect')
      .attr('x', 0)
      .attr('y', (d) => y(d.kampus) || 0)
      .attr('width', (d) => Math.max(6, x(d.count)))
      .attr('height', y.bandwidth())
      .attr('rx', 4)
      .attr('fill', (d) =>
        campusFilter === d.kampus || hoveredCampus === d.kampus ? 'var(--chart-ink)' : '#0F766E'
      )
      .attr('opacity', (d) =>
        campusFilter !== 'Semua' && campusFilter !== d.kampus ? 0.4 : 0.92
      );

    // Campus name labels on left
    rows
      .append('text')
      .attr('x', -10)
      .attr('y', (d) => (y(d.kampus) || 0) + y.bandwidth() / 2 + 4)
      .attr('text-anchor', 'end')
      .attr('fill', 'var(--chart-ink)')
      .style('font-size', '11.5px')
      .style('font-weight', '600')
      .text((d) => {
        const limit = width < 520 ? 22 : 34;
        return d.kampus.length > limit ? `${d.kampus.slice(0, limit - 1)}…` : d.kampus;
      });

    // Count & percentage label on right
    rows
      .append('text')
      .attr('x', innerWidth + 8)
      .attr('y', (d) => (y(d.kampus) || 0) + y.bandwidth() / 2 + 4)
      .attr('text-anchor', 'start')
      .attr('fill', 'var(--chart-secondary)')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '11px')
      .style('font-weight', '600')
      .text((d) => `${d.count} (${d.percentage}%)`);
  }, [campusData, campusChartWidth, campusFilter, hoveredCampus, onSelectCampus]);

  const campusSvgHeight = Math.max(64, campusData.length * 34 + 16);

  return (
    <section
      aria-labelledby="alumni-analytics-heading"
      className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:hidden"
    >
      {/* Dashboard Top Bar */}
      <div className="flex flex-col justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] p-5 sm:flex-row sm:items-center sm:px-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <BarChart3 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            <span>Dashboard Analitik Alumni · Khusus Guru &amp; Admin</span>
          </div>
          <h2
            id="alumni-analytics-heading"
            className="mt-1 font-serif text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-xl"
          >
            Visualisasi Sebaran Lulusan, Jalur Masuk &amp; Perguruan Tinggi
          </h2>
        </div>

        <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setScope('filtered')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              scope === 'filtered'
                ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
            }`}
          >
            Sesuai Filter ({filteredAlumni.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              scope === 'all'
                ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
            }`}
          >
            Semua Angkatan ({allAlumni.length})
          </button>
        </div>
      </div>

      {/* 4-Metric Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] border-b border-[#E7E5E0] dark:border-[#2C2B27] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Total Alumni Tercatat</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.total}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92] font-mono tabular-nums">
            {summary.majors} variasi program studi
          </p>
        </div>

        <div className="px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Sebaran Perguruan Tinggi</p>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-800 dark:text-teal-300 tabular-nums">
            {summary.campuses}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            kampus dalam &amp; luar negeri
          </p>
        </div>

        <div className="px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Diterima di PTN &amp; Kedinasan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {summary.ptnPct}%
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92] font-mono tabular-nums">
            {summary.ptnKedinasanCount} dari {summary.total} lulusan
          </p>
        </div>

        <div className="px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Angkatan Dominan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.topYear}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92] font-mono tabular-nums">
            {summary.topYearCount} alumni terdata
          </p>
        </div>
      </div>

      {dataset.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
            Belum ada data alumni pada kombinasi filter saat ini.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-3 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3.5 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
          >
            Reset Filter Alumni
          </button>
        </div>
      ) : (
        <>
          {/* Row 1: Pathway Donut + Cohort Stacked Bar */}
          <div className="grid divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] border-b border-[#E7E5E0] dark:border-[#2C2B27] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Left: D3 Donut Jalur Masuk */}
            <div className="p-5 sm:p-6 lg:col-span-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Proporsi Jalur Penerimaan
                </h3>
                <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Klik segmen atau legenda untuk menyaring tabel alumni berdasarkan jalur.
                </p>
              </div>

              <div className="flex flex-col items-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
                <div ref={donutContainerRef} className="relative h-[204px] w-[204px] shrink-0">
                  <svg
                    ref={donutSvgRef}
                    className="h-full w-full"
                    role="img"
                    aria-label="Diagram donat sebaran jalur masuk alumni"
                  />
                  {donutTooltip && (
                    <div
                      className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#1C1B18] dark:bg-[#252420] px-2.5 py-1.5 text-[11px] text-white shadow-md whitespace-nowrap"
                      style={{ left: donutTooltip.x, top: Math.max(24, donutTooltip.y - 8) }}
                    >
                      <span className="font-semibold">{donutTooltip.slice.jalur}:</span>{' '}
                      <span className="font-mono tabular-nums">
                        {donutTooltip.slice.count} ({donutTooltip.slice.percentage}%)
                      </span>
                    </div>
                  )}
                </div>

                <div className="w-full flex-1 space-y-1.5">
                  {pathwaySlices.map((slice) => {
                    const isSelected = pathwayFilter === slice.jalur;
                    return (
                      <button
                        key={slice.jalur}
                        type="button"
                        onMouseEnter={() => setHoveredPathway(slice.jalur)}
                        onMouseLeave={() => setHoveredPathway(null)}
                        onClick={() =>
                          onSelectPathway(isSelected ? 'Semua' : slice.jalur)
                        }
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                          isSelected
                            ? 'bg-[#F4F3F0] dark:bg-[#252420] font-semibold'
                            : 'hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate text-[#1C1B18] dark:text-[#F3F2EE]">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{ backgroundColor: slice.color }}
                          />
                          <span className="truncate">{slice.jalur}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[#4A4740] dark:text-[#D5D2CA] shrink-0">
                          <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{slice.count}</span>{' '}
                          <span className="text-[#6B675F] dark:text-[#A09C92]">({slice.percentage}%)</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: D3 Stacked Bar Angkatan */}
            <div className="p-5 sm:p-6 lg:col-span-7 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Tren Lulusan per Angkatan &amp; Jalur
                </h3>
                <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Klik batang angkatan untuk menyaring tabel alumni berdasarkan tahun lulusan.
                </p>
              </div>

              <div ref={yearContainerRef} className="relative w-full">
                <svg
                  ref={yearSvgRef}
                  className="h-[236px] w-full"
                  role="img"
                  aria-label="Grafik batang tren lulusan alumni per tahun dan jalur"
                />
                {hoveredYear && yearTooltipPos && (
                  <div
                    className="pointer-events-none absolute z-20 w-52 rounded-lg border border-[#D6D3CB] dark:border-[#3A3833] bg-[#1C1B18] dark:bg-[#252420] p-2.5 text-[11px] text-white shadow-lg"
                    style={{
                      left: Math.min(
                        Math.max(8, yearTooltipPos.x - 104),
                        Math.max(8, yearChartWidth - 216)
                      ),
                      top: Math.max(8, yearTooltipPos.y - 96),
                    }}
                  >
                    <p className="font-semibold text-white">
                      Angkatan {hoveredYear.year} · {hoveredYear.total} alumni
                    </p>
                    <div className="mt-1 space-y-0.5 font-mono tabular-nums text-[#E7E5E0]">
                      {Object.entries(hoveredYear.byPathway)
                        .sort((a, b) => b[1] - a[1])
                        .map(([j, cnt]) => (
                          <p key={j}>
                            {j}: {cnt}
                          </p>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Top Campuses Horizontal Bar */}
          <div className="p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Kampus / Perguruan Tinggi Tujuan Teratas
                </h3>
                <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Klik nama atau batang kampus untuk menampilkan daftar alumni dari kampus tersebut.
                </p>
              </div>
              {campusFilter !== 'Semua' && (
                <button
                  type="button"
                  onClick={() => onSelectCampus('Semua')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Tampilkan Semua Kampus →
                </button>
              )}
            </div>

            <div ref={campusContainerRef} className="w-full">
              <svg
                ref={campusSvgRef}
                style={{ height: `${campusSvgHeight}px` }}
                className="w-full"
                role="img"
                aria-label="Grafik horizontal kampus tujuan terbanyak alumni"
              />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
