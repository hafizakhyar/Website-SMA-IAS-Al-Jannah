import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { BarChart3 } from 'lucide-react';
import type {
  AcademicPeriod,
  AttendanceStatus,
  ClassRoomItem,
  PageId,
  StudentAttendanceItem,
  StudentDisciplineItem,
} from '../types/portal';

interface HomeAnalyticsDashboardProps {
  selectedPeriod: AcademicPeriod;
  attendance: StudentAttendanceItem[];
  disciplineRecords: StudentDisciplineItem[];
  classes: ClassRoomItem[];
  canAccessStaffMenus: boolean;
  onNavigate: (page: PageId) => void;
}

type ScopeMode = 'period' | 'all';
type GradeFilter = 'Semua' | '10' | '11' | '12';
type DisciplineChartMode = 'diverging' | 'net';

interface AttendanceSlice {
  status: AttendanceStatus;
  count: number;
  percentage: number;
  color: string;
}

interface ClassAnalyticsRow {
  kelas: string;
  grade: string;
  izinDays: number;
  sakitDays: number;
  alpaDays: number;
  absenceDays: number;
  positivePoints: number;
  negativePoints: number; // stored as positive magnitude for charting downward
  netPoints: number;
  positiveRecords: number;
  coachingRecords: number;
  monitoringCount: number;
}

const ATTENDANCE_STATUS_META: {
  status: AttendanceStatus;
  color: string;
  label: string;
}[] = [
  { status: 'Izin', color: '#D97706', label: 'Izin' },
  { status: 'Sakit', color: '#0369A1', label: 'Sakit' },
  { status: 'Alpa', color: '#E11D48', label: 'Alpa' },
];

function extractGrade(kelas: string): string {
  const match = kelas.trim().match(/^(10|11|12)\b/);
  return match ? match[1] : 'Lainnya';
}

export function HomeAnalyticsDashboard({
  selectedPeriod,
  attendance,
  disciplineRecords,
  classes,
  canAccessStaffMenus,
  onNavigate,
}: HomeAnalyticsDashboardProps) {
  const [scopeMode, setScopeMode] = useState<ScopeMode>('period');
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('Semua');
  const [disciplineMode, setDisciplineMode] = useState<DisciplineChartMode>('diverging');

  const [hoveredStatus, setHoveredStatus] = useState<AttendanceStatus | null>(null);
  const [donutTooltip, setDonutTooltip] = useState<{
    x: number;
    y: number;
    slice: AttendanceSlice;
  } | null>(null);

  const [hoveredClass, setHoveredClass] = useState<ClassAnalyticsRow | null>(null);
  const [barTooltipPos, setBarTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const donutSvgRef = useRef<SVGSVGElement | null>(null);
  const donutContainerRef = useRef<HTMLDivElement | null>(null);
  const barSvgRef = useRef<SVGSVGElement | null>(null);
  const barContainerRef = useRef<HTMLDivElement | null>(null);
  const [barWidth, setBarWidth] = useState(560);

  // Measure bar chart container width cleanly via ResizeObserver
  useEffect(() => {
    const el = barContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.max(320, Math.floor(el.clientWidth));
      setBarWidth(next);
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => updateWidth());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const scopedAttendance = useMemo(() => {
    return attendance.filter((item) => {
      if (
        scopeMode === 'period' &&
        (item.tahunAjaran !== selectedPeriod.tahunAjaran ||
          item.semester !== selectedPeriod.semester)
      ) {
        return false;
      }
      if (gradeFilter !== 'Semua' && extractGrade(item.kelas) !== gradeFilter) {
        return false;
      }
      return true;
    });
  }, [attendance, scopeMode, selectedPeriod, gradeFilter]);

  const scopedDiscipline = useMemo(() => {
    return disciplineRecords.filter((item) => {
      if (
        scopeMode === 'period' &&
        (item.tahunAjaran !== selectedPeriod.tahunAjaran ||
          item.semester !== selectedPeriod.semester)
      ) {
        return false;
      }
      if (gradeFilter !== 'Semua' && extractGrade(item.kelas) !== gradeFilter) {
        return false;
      }
      return true;
    });
  }, [disciplineRecords, scopeMode, selectedPeriod, gradeFilter]);

  // Monthly absence breakdown slices (Izin, Sakit, Alpa) for D3 Donut
  const attendanceStats = useMemo(() => {
    const counts = new Map<AttendanceStatus, number>();
    for (const meta of ATTENDANCE_STATUS_META) {
      counts.set(meta.status, 0);
    }
    let totalDays = 0;
    for (const rec of scopedAttendance) {
      const days = Math.max(1, Number(rec.jumlahHari) || 1);
      if (rec.status === 'Izin' || rec.status === 'Sakit' || rec.status === 'Alpa') {
        counts.set(rec.status, (counts.get(rec.status) || 0) + days);
        totalDays += days;
      }
    }
    const slices: AttendanceSlice[] = ATTENDANCE_STATUS_META.map((meta) => {
      const count = counts.get(meta.status) || 0;
      return {
        status: meta.status,
        count,
        percentage: totalDays > 0 ? Math.round((count / totalDays) * 1000) / 10 : 0,
        color: meta.color,
      };
    });

    return {
      totalRecords: scopedAttendance.length,
      totalDays,
      izinDays: counts.get('Izin') || 0,
      sakitDays: counts.get('Sakit') || 0,
      alpaDays: counts.get('Alpa') || 0,
      slices,
    };
  }, [scopedAttendance]);

  // Per-class aggregation for monthly absence & discipline comparison
  const classRows: ClassAnalyticsRow[] = useMemo(() => {
    const classSet = new Set<string>();
    for (const cls of classes) {
      if (gradeFilter === 'Semua' || extractGrade(cls.namaKelas) === gradeFilter) {
        classSet.add(cls.namaKelas);
      }
    }
    for (const att of scopedAttendance) {
      classSet.add(att.kelas);
    }
    for (const dsc of scopedDiscipline) {
      classSet.add(dsc.kelas);
    }

    const rows: ClassAnalyticsRow[] = [];
    for (const kelas of classSet) {
      const attItems = scopedAttendance.filter((a) => a.kelas === kelas);
      const dscItems = scopedDiscipline.filter((d) => d.kelas === kelas);

      let izinDays = 0;
      let sakitDays = 0;
      let alpaDays = 0;
      for (const a of attItems) {
        const days = Math.max(1, Number(a.jumlahHari) || 1);
        if (a.status === 'Izin') izinDays += days;
        else if (a.status === 'Sakit') sakitDays += days;
        else if (a.status === 'Alpa') alpaDays += days;
      }
      const absenceDays = izinDays + sakitDays + alpaDays;

      let positivePoints = 0;
      let negativePoints = 0;
      let positiveRecords = 0;
      let coachingRecords = 0;
      let monitoringCount = 0;

      for (const d of dscItems) {
        if (d.poin >= 0) {
          positivePoints += d.poin;
          positiveRecords += 1;
        } else {
          negativePoints += Math.abs(d.poin);
          coachingRecords += 1;
        }
        if (d.status === 'Dalam Pemantauan') {
          monitoringCount += 1;
        }
      }

      const netPoints = positivePoints - negativePoints;

      rows.push({
        kelas,
        grade: extractGrade(kelas),
        izinDays,
        sakitDays,
        alpaDays,
        absenceDays,
        positivePoints,
        negativePoints,
        netPoints,
        positiveRecords,
        coachingRecords,
        monitoringCount,
      });
    }

    return rows.sort((a, b) => a.kelas.localeCompare(b.kelas, 'id', { numeric: true }));
  }, [classes, scopedAttendance, scopedDiscipline, gradeFilter]);

  const maxClassAbsence = useMemo(
    () => Math.max(1, ...classRows.map((r) => r.absenceDays)),
    [classRows]
  );

  const disciplineSummary = useMemo(() => {
    let totalPos = 0;
    let totalNeg = 0;
    let monitoring = 0;
    for (const r of scopedDiscipline) {
      if (r.poin >= 0) totalPos += r.poin;
      else totalNeg += Math.abs(r.poin);
      if (r.status === 'Dalam Pemantauan') monitoring += 1;
    }
    return {
      totalRecords: scopedDiscipline.length,
      totalPos,
      totalNeg,
      netScore: totalPos - totalNeg,
      monitoring,
    };
  }, [scopedDiscipline]);

  // Render D3.js Attendance Donut Chart
  useEffect(() => {
    const svgEl = donutSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const size = 216;
    const radius = size / 2 - 12;
    const innerRadius = radius * 0.62;

    svg.attr('viewBox', `0 0 ${size} ${size}`);

    const g = svg
      .append('g')
      .attr('transform', `translate(${size / 2}, ${size / 2})`);

    const activeSlices = attendanceStats.slices.filter((s) => s.count > 0);

    if (activeSlices.length === 0) {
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
        .text('Belum ada data');
      return;
    }

    const pie = d3
      .pie<AttendanceSlice>()
      .value((d) => d.count)
      .sort(null)
      .padAngle(0.025);

    const arc = d3
      .arc<d3.PieArcDatum<AttendanceSlice>>()
      .innerRadius(innerRadius)
      .outerRadius(radius)
      .cornerRadius(3);

    const hoverArc = d3
      .arc<d3.PieArcDatum<AttendanceSlice>>()
      .innerRadius(innerRadius - 2)
      .outerRadius(radius + 5)
      .cornerRadius(4);

    const arcs = g
      .selectAll<SVGPathElement, d3.PieArcDatum<AttendanceSlice>>('path.slice')
      .data(pie(activeSlices))
      .enter()
      .append('path')
      .attr('class', 'slice')
      .attr('fill', (d) => d.data.color)
      .attr('d', (d) =>
        hoveredStatus === d.data.status ? hoverArc(d) || '' : arc(d) || ''
      )
      .attr('opacity', (d) =>
        hoveredStatus && hoveredStatus !== d.data.status ? 0.35 : 1
      )
      .style('cursor', 'pointer')
      .style('transition', 'opacity 150ms ease')
      .on('mouseenter', function (event, d) {
        d3.select(this).attr('d', hoverArc(d) || '');
        setHoveredStatus(d.data.status);
        const containerRect = donutContainerRef.current?.getBoundingClientRect();
        if (containerRect) {
          setDonutTooltip({
            x: event.clientX - containerRect.left,
            y: event.clientY - containerRect.top,
            slice: d.data,
          });
        }
      })
      .on('mousemove', function (event, d) {
        const containerRect = donutContainerRef.current?.getBoundingClientRect();
        if (containerRect) {
          setDonutTooltip({
            x: event.clientX - containerRect.left,
            y: event.clientY - containerRect.top,
            slice: d.data,
          });
        }
      })
      .on('mouseleave', function (_event, d) {
        d3.select(this).attr('d', arc(d) || '');
        setHoveredStatus(null);
        setDonutTooltip(null);
      });

    void arcs;

    const highlightedSlice = hoveredStatus
      ? attendanceStats.slices.find((s) => s.status === hoveredStatus)
      : null;

    const centerPrimary = highlightedSlice
      ? `${highlightedSlice.count} hr`
      : `${attendanceStats.totalDays} Hari`;
    const centerSecondary = highlightedSlice
      ? `${highlightedSlice.status} (${highlightedSlice.percentage}%)`
      : 'Izin · Sakit · Alpa';

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', -4)
      .attr('fill', 'var(--chart-ink)')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '22px')
      .style('font-weight', '700')
      .text(centerPrimary);

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', 16)
      .attr('fill', 'var(--chart-muted)')
      .style('font-size', '11px')
      .style('font-weight', '500')
      .text(centerSecondary);
  }, [attendanceStats, hoveredStatus]);

  // Render D3.js Per-Class Discipline Comparison Bar Chart
  useEffect(() => {
    const svgEl = barSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const width = Math.max(360, barWidth);
    const height = 276;
    const margin = { top: 20, right: 16, bottom: 44, left: 42 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    svg.attr('viewBox', `0 0 ${width} ${height}`);

    if (classRows.length === 0) {
      svg
        .append('text')
        .attr('x', width / 2)
        .attr('y', height / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--chart-muted)')
        .style('font-size', '12px')
        .text('Belum ada data perbandingan disiplin kelas pada filter ini.');
      return;
    }

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    const x = d3
      .scaleBand<string>()
      .domain(classRows.map((r) => r.kelas))
      .range([0, innerWidth])
      .padding(0.32);

    let yMin = 0;
    let yMax = 20;

    if (disciplineMode === 'diverging') {
      const maxPos = d3.max(classRows, (d) => d.positivePoints) || 0;
      const maxNeg = d3.max(classRows, (d) => d.negativePoints) || 0;
      yMax = Math.max(15, Math.ceil((maxPos + 5) / 5) * 5);
      yMin = -Math.max(10, Math.ceil((maxNeg + 5) / 5) * 5);
    } else {
      const minNet = d3.min(classRows, (d) => d.netPoints) || 0;
      const maxNet = d3.max(classRows, (d) => d.netPoints) || 0;
      yMax = Math.max(15, Math.ceil((maxNet + 5) / 5) * 5);
      yMin = minNet < 0 ? Math.floor((minNet - 5) / 5) * 5 : 0;
    }

    const y = d3.scaleLinear().domain([yMin, yMax]).nice().range([innerHeight, 0]);

    // Subtle horizontal gridlines
    const yTicks = y.ticks(5);
    g.append('g')
      .selectAll('line.grid')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('class', 'grid')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => y(d))
      .attr('y2', (d) => y(d))
      .attr('stroke', (d) => (d === 0 ? 'var(--chart-muted)' : 'var(--chart-grid-soft)'))
      .attr('stroke-width', (d) => (d === 0 ? 1.25 : 1))
      .attr('stroke-dasharray', (d) => (d === 0 ? 'none' : '2,2'));

    // Y axis
    const yAxis = d3
      .axisLeft(y)
      .ticks(5)
      .tickSize(0)
      .tickFormat((d) => `${Number(d) > 0 ? `+${d}` : d}`);

    const yAxisGroup = g.append('g').call(yAxis);
    yAxisGroup.select('.domain').remove();
    yAxisGroup
      .selectAll('text')
      .attr('fill', 'var(--chart-muted)')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '10.5px');

    const zeroY = y(0);

    // Draw interactive class columns
    const colGroups = g
      .selectAll<SVGGElement, ClassAnalyticsRow>('g.class-col')
      .data(classRows)
      .enter()
      .append('g')
      .attr('class', 'class-col')
      .style('cursor', 'pointer');

    // Invisible full-height hover column target for effortless hover precision
    colGroups
      .append('rect')
      .attr('x', (d) => (x(d.kelas) || 0) - 4)
      .attr('y', 0)
      .attr('width', x.bandwidth() + 8)
      .attr('height', innerHeight)
      .attr('fill', (d) =>
        hoveredClass?.kelas === d.kelas ? 'rgba(28, 27, 24, 0.04)' : 'transparent'
      )
      .attr('rx', 4);

    if (disciplineMode === 'diverging') {
      // Upward Positive Appreciation Bars
      colGroups
        .append('rect')
        .attr('x', (d) => x(d.kelas) || 0)
        .attr('y', (d) => y(d.positivePoints))
        .attr('width', x.bandwidth())
        .attr('height', (d) => Math.max(0, zeroY - y(d.positivePoints)))
        .attr('rx', 3)
        .attr('fill', '#0F766E')
        .attr('opacity', (d) =>
          hoveredClass && hoveredClass.kelas !== d.kelas ? 0.45 : 0.92
        );

      // Value labels above positive bars
      colGroups
        .filter((d) => d.positivePoints > 0)
        .append('text')
        .attr('x', (d) => (x(d.kelas) || 0) + x.bandwidth() / 2)
        .attr('y', (d) => y(d.positivePoints) - 5)
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--chart-pos-text)')
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '10px')
        .style('font-weight', '600')
        .text((d) => `+${d.positivePoints}`);

      // Downward Coaching/Violation Bars
      colGroups
        .append('rect')
        .attr('x', (d) => x(d.kelas) || 0)
        .attr('y', zeroY)
        .attr('width', x.bandwidth())
        .attr('height', (d) => Math.max(0, y(-d.negativePoints) - zeroY))
        .attr('rx', 3)
        .attr('fill', '#E11D48')
        .attr('opacity', (d) =>
          hoveredClass && hoveredClass.kelas !== d.kelas ? 0.45 : 0.88
        );

      // Value labels below negative bars
      colGroups
        .filter((d) => d.negativePoints > 0)
        .append('text')
        .attr('x', (d) => (x(d.kelas) || 0) + x.bandwidth() / 2)
        .attr('y', (d) => y(-d.negativePoints) + 12)
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--chart-neg-text)')
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '10px')
        .style('font-weight', '600')
        .text((d) => `-${d.negativePoints}`);
    } else {
      // Net Score Bars
      colGroups
        .append('rect')
        .attr('x', (d) => x(d.kelas) || 0)
        .attr('y', (d) => (d.netPoints >= 0 ? y(d.netPoints) : zeroY))
        .attr('width', x.bandwidth())
        .attr('height', (d) => Math.abs(y(d.netPoints) - zeroY))
        .attr('rx', 3)
        .attr('fill', (d) =>
          d.netPoints > 0 ? '#0F766E' : d.netPoints < 0 ? '#E11D48' : '#A8A29E'
        )
        .attr('opacity', (d) =>
          hoveredClass && hoveredClass.kelas !== d.kelas ? 0.45 : 0.92
        );

      colGroups
        .filter((d) => d.netPoints !== 0)
        .append('text')
        .attr('x', (d) => (x(d.kelas) || 0) + x.bandwidth() / 2)
        .attr('y', (d) => (d.netPoints >= 0 ? y(d.netPoints) - 5 : y(d.netPoints) + 12))
        .attr('text-anchor', 'middle')
        .attr('fill', (d) => (d.netPoints >= 0 ? 'var(--chart-pos-text)' : 'var(--chart-neg-text)'))
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '10px')
        .style('font-weight', '600')
        .text((d) => (d.netPoints > 0 ? `+${d.netPoints}` : `${d.netPoints}`));
    }

    // X Axis
    const xAxis = d3.axisBottom(x).tickSize(0);
    const xAxisGroup = g
      .append('g')
      .attr('transform', `translate(0, ${innerHeight})`)
      .call(xAxis);
    xAxisGroup.select('.domain').attr('stroke', 'var(--chart-grid)');
    xAxisGroup
      .selectAll<SVGTextElement, string>('text')
      .attr('dy', '1.1em')
      .attr('fill', 'var(--chart-ink)')
      .style('font-size', classRows.length > 7 ? '10px' : '11px')
      .style('font-weight', '600');

    colGroups
      .on('mouseenter', function (event, d) {
        setHoveredClass(d);
        const rect = barContainerRef.current?.getBoundingClientRect();
        if (rect) {
          setBarTooltipPos({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
        }
      })
      .on('mousemove', function (event) {
        const rect = barContainerRef.current?.getBoundingClientRect();
        if (rect) {
          setBarTooltipPos({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
        }
      })
      .on('mouseleave', function () {
        setHoveredClass(null);
        setBarTooltipPos(null);
      });
  }, [classRows, barWidth, disciplineMode, hoveredClass]);

  const isEmpty = scopedAttendance.length === 0 && scopedDiscipline.length === 0;

  return (
    <section
      aria-labelledby="home-d3-dashboard-heading"
      className="mt-6 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]"
    >
      {/* Header & Interactive Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] p-5 sm:flex-row sm:items-center sm:px-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <BarChart3 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            <span>
              Visualisasi D3.js ·{' '}
              {scopeMode === 'period'
                ? `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`
                : 'Seluruh Periode Akademik'}
            </span>
          </div>
          <h2
            id="home-d3-dashboard-heading"
            className="mt-1 font-serif text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-xl"
          >
            Statistik Kehadiran Siswa &amp; Perbandingan Disiplin per Kelas
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Scope Switch */}
          <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            <button
              type="button"
              onClick={() => setScopeMode('period')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                scopeMode === 'period'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Periode Ini
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('all')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                scopeMode === 'all'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Semua Periode
            </button>
          </div>

          {/* Grade Level Filter */}
          <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {(['Semua', '10', '11', '12'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGradeFilter(g)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  gradeFilter === g
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {g === 'Semua' ? 'Semua Kelas' : `Kelas ${g}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Top Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] border-b border-[#E7E5E0] dark:border-[#2C2B27] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Ketidakhadiran Bulanan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {attendanceStats.totalDays} Hari
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92] font-mono tabular-nums">
            Izin {attendanceStats.izinDays} · Sakit {attendanceStats.sakitDays} · Alpa{' '}
            {attendanceStats.alpaDays}
          </p>
        </div>

        <div className="px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Total Poin Apresiasi</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            +{disciplineSummary.totalPos}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92] font-mono tabular-nums">
            {scopedDiscipline.filter((d) => d.poin >= 0).length} catatan teladan
          </p>
        </div>

        <div className="px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Poin Pembinaan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            -{disciplineSummary.totalNeg}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92] font-mono tabular-nums">
            {disciplineSummary.monitoring} kasus dalam pemantauan
          </p>
        </div>

        <div className="px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Skor Disiplin Bersih</p>
          <p
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              disciplineSummary.netScore >= 0 ? 'text-[#1C1B18] dark:text-[#F3F2EE]' : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {disciplineSummary.netScore > 0
              ? `+${disciplineSummary.netScore}`
              : disciplineSummary.netScore}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92] font-mono tabular-nums">
            {classRows.length} kelas terpantau
          </p>
        </div>
      </div>

      {isEmpty ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
            Belum ada catatan kehadiran maupun kedisiplinan pada filter yang dipilih.
          </p>
          <button
            type="button"
            onClick={() => {
              setScopeMode('all');
              setGradeFilter('Semua');
            }}
            className="mt-3 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3.5 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
          >
            Tampilkan Semua Periode &amp; Kelas
          </button>
        </div>
      ) : (
        <div className="grid divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          {/* Left Panel: D3 Attendance Donut & Breakdown */}
          <div className="p-5 sm:p-6 lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Rekap Ketidakhadiran Bulanan
                </h3>
                <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Proporsi hari ketidakhadiran: Izin, Sakit &amp; Alpa
                </p>
              </div>
              {canAccessStaffMenus && (
                <button
                  type="button"
                  onClick={() => onNavigate('kehadiran-siswa')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Data Kehadiran →
                </button>
              )}
            </div>

            <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
              <div ref={donutContainerRef} className="relative h-[216px] w-[216px] shrink-0">
                <svg
                  ref={donutSvgRef}
                  className="h-full w-full"
                  role="img"
                  aria-label="Diagram donat D3 statistik ketidakhadiran bulanan siswa"
                />
                {donutTooltip && (
                  <div
                    className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#1C1B18] dark:bg-[#252420] px-2.5 py-1.5 text-[11px] text-white shadow-md whitespace-nowrap"
                    style={{ left: donutTooltip.x, top: Math.max(24, donutTooltip.y - 8) }}
                  >
                    <span className="font-semibold">{donutTooltip.slice.status}:</span>{' '}
                    <span className="font-mono tabular-nums">
                      {donutTooltip.slice.count} hari ({donutTooltip.slice.percentage}%)
                    </span>
                  </div>
                )}
              </div>

              <div className="w-full flex-1 space-y-2">
                {attendanceStats.slices.map((slice) => {
                  const isActive = hoveredStatus === slice.status;
                  return (
                    <button
                      key={slice.status}
                      type="button"
                      onMouseEnter={() => setHoveredStatus(slice.status)}
                      onMouseLeave={() => setHoveredStatus(null)}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                        isActive ? 'bg-[#FAF9F7] dark:bg-[#171714]' : 'hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-xs"
                          style={{ backgroundColor: slice.color }}
                        />
                        {slice.status}
                      </span>
                      <span className="font-mono tabular-nums text-[#4A4740] dark:text-[#D5D2CA]">
                        <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{slice.count} hr</span>{' '}
                        <span className="text-[#6B675F] dark:text-[#A09C92]">({slice.percentage}%)</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Per-Class Monthly Absence Breakdown */}
            {classRows.length > 0 && (
              <div className="border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
                <p className="mb-2 text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Ketidakhadiran Bulanan per Kelas (Izin · Sakit · Alpa)
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                  {classRows.map((row) => (
                    <div key={row.kelas} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{row.kelas}</span>
                        <span className="font-mono text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                          {row.absenceDays > 0 ? `${row.absenceDays} hr` : '0 hr'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECE9E2] dark:bg-[#252420]">
                        <div
                          className="h-full bg-amber-600 transition-all"
                          style={{
                            width: `${
                              row.absenceDays > 0
                                ? Math.round((row.absenceDays / maxClassAbsence) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: D3 Per-Class Discipline Comparison Bar Chart */}
          <div className="p-5 sm:p-6 lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Perbandingan Disiplin per Kelas
                </h3>
                <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Perbandingan poin apresiasi (+) dan poin pembinaan (-) antar kelas
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-0.5">
                  <button
                    type="button"
                    onClick={() => setDisciplineMode('diverging')}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      disciplineMode === 'diverging'
                        ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                        : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                    }`}
                  >
                    Positif vs Pembinaan
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisciplineMode('net')}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      disciplineMode === 'net'
                        ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                        : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                    }`}
                  >
                    Skor Bersih
                  </button>
                </div>

                {canAccessStaffMenus && (
                  <button
                    type="button"
                    onClick={() => onNavigate('catatan-kedisiplinan')}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    Kedisiplinan →
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0F766E]" />
                Poin Apresiasi (+)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#E11D48]" />
                Poin Pembinaan (-)
              </span>
              <span className="text-[#6B675F] dark:text-[#A09C92]">
                Arahkan kursor ke batang kelas untuk rincian poin dan kehadiran.
              </span>
            </div>

            <div ref={barContainerRef} className="relative w-full">
              <svg
                ref={barSvgRef}
                className="h-[276px] w-full"
                role="img"
                aria-label="Grafik batang D3 perbandingan disiplin per kelas"
              />
              {hoveredClass && barTooltipPos && (
                <div
                  className="pointer-events-none absolute z-20 w-52 rounded-lg border border-[#D6D3CB] dark:border-[#3A3833] bg-[#1C1B18] dark:bg-[#252420] p-2.5 text-[11px] text-white shadow-lg"
                  style={{
                    left: Math.min(Math.max(8, barTooltipPos.x - 104), Math.max(8, barWidth - 216)),
                    top: Math.max(8, barTooltipPos.y - 96),
                  }}
                >
                  <p className="font-semibold text-white">
                    Kelas {hoveredClass.kelas}
                  </p>
                  <div className="mt-1 space-y-0.5 font-mono tabular-nums text-[#E7E5E0]">
                    <p>
                      Apresiasi: +{hoveredClass.positivePoints} ({hoveredClass.positiveRecords}x)
                    </p>
                    <p>
                      Pembinaan: -{hoveredClass.negativePoints} ({hoveredClass.coachingRecords}x)
                    </p>
                    <p>
                      Skor Bersih:{' '}
                      {hoveredClass.netPoints > 0
                        ? `+${hoveredClass.netPoints}`
                        : hoveredClass.netPoints}
                    </p>
                    <p>
                      Ketidakhadiran:{' '}
                      {hoveredClass.absenceDays > 0
                        ? `${hoveredClass.absenceDays} hr (I:${hoveredClass.izinDays} S:${hoveredClass.sakitDays} A:${hoveredClass.alpaDays})`
                        : 'Nihil (0 hr)'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
