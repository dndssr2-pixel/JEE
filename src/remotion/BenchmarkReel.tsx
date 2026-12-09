import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { BenchmarkSummary, SubjectKey } from '../types/test';

export interface BenchmarkReelProps {
  summary: BenchmarkSummary;
}

const SUBJECT_BARS: {
  key: SubjectKey;
  label: string;
  color: string;
  glow: string;
}[] = [
  { key: 'maths', label: 'MATHS', color: '#22d3ee', glow: 'rgba(34,211,238,0.4)' },
  { key: 'physics', label: 'PHYSICS', color: '#a78bfa', glow: 'rgba(167,139,250,0.4)' },
  { key: 'chemistry', label: 'CHEM', color: '#34d399', glow: 'rgba(52,211,153,0.4)' },
];

const HeaderBadge = ({ examType, testCount }: { examType: string; testCount: number }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        opacity: interpolate(frame, [0, 0.4 * fps], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        }),
        translate: `0px ${interpolate(frame, [0, 0.4 * fps], [-12, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.bezier(0.16, 1, 0.3, 1),
        })}px`,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 14px',
          borderRadius: 999,
          backgroundColor:
            examType === 'WTM'
              ? 'rgba(34, 211, 238, 0.16)'
              : 'rgba(167, 139, 250, 0.18)',
          border:
            examType === 'WTM'
              ? '1px solid rgba(34, 211, 238, 0.45)'
              : '1px solid rgba(167, 139, 250, 0.45)',
          color: examType === 'WTM' ? '#a5f3fc' : '#ddd6fe',
          fontSize: 15,
          fontWeight: 700,
          letterSpacing: 1.1,
        }}
      >
        <span>{examType} BENCHMARK REEL</span>
      </div>
      <div style={{ color: '#94a3b8', fontSize: 15, fontWeight: 600 }}>
        {testCount} {testCount === 1 ? 'Test' : 'Tests'} Logged
      </div>
    </div>
  );
};

const PeakScoreHero = ({ summary }: { summary: BenchmarkSummary }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 120 },
  });

  const peak = summary.highestTotal;
  const targetPct = peak ? Math.max(0, Math.min(100, peak.percentage)) : 0;
  const animatedScore = peak ? Math.round(peak.value * progress) : 0;

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    circumference - (circumference * (targetPct / 100)) * Math.min(1, progress);

  const ringColor = summary.examType === 'WTM' ? '#22d3ee' : '#c084fc';

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.78)',
        border: '1px solid rgba(51, 65, 85, 0.7)',
        borderRadius: 24,
        padding: 18,
        scale: `${interpolate(progress, [0, 1], [0.92, 1])}`,
      }}
    >
      <div style={{ position: 'relative', width: 136, height: 136 }}>
        <svg width={136} height={136} viewBox="0 0 136 136">
          <circle
            cx={68}
            cy={68}
            r={radius}
            fill="none"
            stroke="rgba(51, 65, 85, 0.55)"
            strokeWidth={11}
          />
          <circle
            cx={68}
            cy={68}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={11}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 68 68)"
          />
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div style={{ fontSize: 32, fontWeight: 800, color: '#ffffff' }}>
            {peak ? animatedScore : '—'}
          </div>
          <div style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>
            {peak ? `/ ${peak.maxMarks}` : 'No Score'}
          </div>
        </div>
      </div>

      <div
        style={{
          marginTop: 10,
          fontSize: 13,
          fontWeight: 700,
          letterSpacing: 0.9,
          color: '#cbd5e1',
          textTransform: 'uppercase',
        }}
      >
        Peak Total Score
      </div>

      <div
        style={{
          marginTop: 10,
          padding: '6px 12px',
          borderRadius: 12,
          backgroundColor: 'rgba(245, 158, 11, 0.16)',
          border: '1px solid rgba(251, 191, 36, 0.4)',
          color: '#fde68a',
          fontSize: 14,
          fontWeight: 700,
        }}
      >
        {summary.bestOverallAir
          ? `Best Overall AIR #${summary.bestOverallAir.rank.toLocaleString('en-IN')}`
          : 'Overall AIR: —'}
      </div>
    </div>
  );
};

const SubjectBarsScene = ({ summary }: { summary: BenchmarkSummary }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div
      style={{
        flex: 1.25,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      {SUBJECT_BARS.map((sub, idx) => {
        const delayFrames = Math.round((0.18 + idx * 0.12) * fps);
        const barSpring = spring({
          frame: Math.max(0, frame - delayFrames),
          fps,
          config: { damping: 18, stiffness: 130 },
        });
        const peak = summary.subjectMarks[sub.key];
        const air = summary.subjectAirs[sub.key];
        const pct = peak ? Math.max(0, Math.min(100, peak.percentage)) : 0;

        return (
          <div
            key={sub.key}
            style={{
              borderRadius: 18,
              backgroundColor: 'rgba(15, 23, 42, 0.78)',
              border: '1px solid rgba(51, 65, 85, 0.7)',
              padding: '12px 16px',
              opacity: interpolate(barSpring, [0, 1], [0.2, 1]),
              translate: `${interpolate(barSpring, [0, 1], [24, 0])}px 0px`,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 800,
                  color: sub.color,
                  letterSpacing: 0.8,
                }}
              >
                {sub.label}
              </span>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc' }}>
                {peak ? `${peak.value} / ${peak.maxMarks}` : '—'}{' '}
                <span style={{ color: '#fcd34d', fontSize: 13, marginLeft: 6 }}>
                  {air ? `AIR #${air.rank.toLocaleString('en-IN')}` : ''}
                </span>
              </span>
            </div>

            <div
              style={{
                height: 10,
                width: '100%',
                borderRadius: 999,
                backgroundColor: 'rgba(30, 41, 59, 0.9)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${pct * barSpring}%`,
                  borderRadius: 999,
                  backgroundColor: sub.color,
                  boxShadow: `0 0 14px ${sub.glow}`,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const BenchmarkReel: React.FC<BenchmarkReelProps> = ({ summary }) => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#070b14',
        backgroundImage:
          'radial-gradient(circle at 18% 15%, rgba(34,211,238,0.18), transparent 45%), radial-gradient(circle at 85% 80%, rgba(167,139,250,0.2), transparent 50%)',
        padding: 24,
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <HeaderBadge examType={summary.examType} testCount={summary.testCount} />
      <div style={{ flex: 1, display: 'flex', gap: 16 }}>
        <PeakScoreHero summary={summary} />
        <SubjectBarsScene summary={summary} />
      </div>
    </AbsoluteFill>
  );
};
