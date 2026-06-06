import { CFOP_STAGES } from '../../utils/cfopSolver';

interface StageBadgeProps {
  stageIndex: number;     // 0-6
  completed: boolean;
  isCurrent: boolean;
}

export default function StageBadge({ stageIndex, completed, isCurrent }: StageBadgeProps) {
  if (stageIndex < 0 || stageIndex >= 7) return null;

  const meta = CFOP_STAGES[stageIndex];
  const stageColor = meta?.color ?? '#666';

  return (
    <div
      className={`px-3 py-2 rounded-lg border transition-all duration-300
        ${isCurrent
          ? 'border-opacity-80 shadow-lg'
          : completed
            ? 'border-opacity-30'
            : 'border-opacity-10 opacity-60'
        }`}
      style={{
        borderColor: stageColor,
        backgroundColor: isCurrent ? `${stageColor}25` : `${stageColor}10`,
      }}
    >
      <div className="flex items-center gap-2">
        {/* 状态图标 */}
        <span className="text-sm">
          {completed ? '✅' : isCurrent ? '▶️' : '⏳'}
        </span>

        {/* 阶段信息 */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-white">
              {meta?.icon} 阶段 {meta?.order}/7
            </span>
            {isCurrent && (
              <span
                className="text-xs px-1.5 py-0.5 rounded-full font-medium"
                style={{ backgroundColor: stageColor, color: '#fff' }}
              >
                进行中
              </span>
            )}
          </div>
          <div
            className="text-xs mt-0.5"
            style={{ color: stageColor }}
          >
            {meta?.label} — {meta?.description}
          </div>
        </div>
      </div>
    </div>
  );
}
