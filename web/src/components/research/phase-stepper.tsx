import { Check, Search, MousePointerClick, BookOpen, FileText, Compass } from 'lucide-react'
import type { ResearchStatus } from '@/types'

interface PhaseStepperProps {
  status: ResearchStatus
  onStepClick?: (step: number) => void
}

const STEPS = [
  {
    label: '发布任务',
    icon: FileText,
    estimate: '',
    description: '输入研究主题和目的',
  },
  {
    label: '确认方向',
    icon: Compass,
    estimate: '约 15-30 秒',
    description: 'AI 拆解搜索方向，你来把关',
  },
  {
    label: '搜索筛选',
    icon: Search,
    estimate: '约 2-3 分钟',
    description: 'AI 多源搜索并筛选',
  },
  {
    label: '深入研究',
    icon: BookOpen,
    estimate: '约 3-5 分钟',
    description: '对选中内容深入分析',
  },
  {
    label: '研究报告',
    icon: MousePointerClick,
    estimate: '约 1-2 分钟',
    description: '生成结构化报告',
  },
]

function getActiveStep(status: ResearchStatus): number {
  switch (status) {
    case 'decomposing':
    case 'prompt_decompose_ready':
    case 'awaiting_decompose_result':
      return 1
    case 'awaiting_direction':
      return 1
    case 'searching':
    case 'prompt_search_ready':
    case 'awaiting_search_result':
      return 2
    case 'awaiting_selection':
      return 2 // 搜索完成，但还在搜索阶段区域
    case 'deep_diving':
    case 'prompt_deepdive_ready':
    case 'awaiting_deepdive_result':
      return 3
    case 'reporting':
    case 'prompt_report_ready':
    case 'awaiting_report_result':
      return 4
    case 'completed':
      return 5
    case 'failed':
      return -1 // 特殊处理
    default:
      return 0
  }
}

function getCompletedSteps(status: ResearchStatus): number[] {
  switch (status) {
    case 'decomposing':
    case 'prompt_decompose_ready':
    case 'awaiting_decompose_result':
      return [0]
    case 'awaiting_direction':
      return [0, 1]
    case 'searching':
    case 'prompt_search_ready':
    case 'awaiting_search_result':
      return [0, 1]
    case 'awaiting_selection':
      return [0, 1, 2]
    case 'deep_diving':
    case 'prompt_deepdive_ready':
    case 'awaiting_deepdive_result':
      return [0, 1, 2]
    case 'reporting':
    case 'prompt_report_ready':
    case 'awaiting_report_result':
      return [0, 1, 2, 3]
    case 'completed':
      return [0, 1, 2, 3, 4]
    default:
      return [0]
  }
}

export function PhaseStepper({ status, onStepClick }: PhaseStepperProps) {
  const activeStep = getActiveStep(status)
  const completedSteps = getCompletedSteps(status)

  return (
    <div className="w-full py-4">
      <div className="flex items-center justify-between relative">
        {STEPS.map((step, index) => {
          const isCompleted = completedSteps.includes(index)
          const isActive =
            (activeStep === index + 1 && status !== 'awaiting_selection') ||
            (status === 'awaiting_selection' && index === 1)
          const isClickable = isCompleted && onStepClick
          const Icon = step.icon

          return (
            <div key={index} className="flex flex-col items-center relative z-10 flex-1">
              {/* 连接线 */}
              {index > 0 && (
                <div
                  className="absolute top-5 -left-1/2 w-full h-0.5 -z-10"
                  style={{ width: '100%', left: '-50%' }}
                >
                  <div
                    className={`h-full transition-all duration-500 ${
                      completedSteps.includes(index)
                        ? 'bg-gradient-to-r from-blue-500 to-blue-600'
                        : 'bg-gray-200'
                    }`}
                  />
                </div>
              )}

              {/* 圆形图标 */}
              <button
                type="button"
                onClick={() => isClickable && onStepClick(index)}
                className={`
                  w-10 h-10 rounded-full flex items-center justify-center
                  transition-all duration-300 relative
                  ${isCompleted && !isActive
                    ? 'bg-blue-600 text-white shadow-md cursor-pointer hover:bg-blue-700 hover:shadow-lg'
                    : isActive
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-200 ring-4 ring-blue-100'
                      : 'bg-gray-100 text-gray-400 border-2 border-gray-200'
                  }
                `}
                disabled={!isClickable}
              >
                {isCompleted && !isActive ? (
                  <Check className="w-5 h-5" />
                ) : (
                  <Icon className="w-5 h-5" />
                )}
                {/* 脉冲动画 - 仅当前激活步骤 */}
                {isActive && (
                  <span className="absolute inset-0 rounded-full animate-ping bg-blue-400 opacity-20" />
                )}
              </button>

              {/* 标签 */}
              <span
                className={`mt-2 text-xs font-medium transition-colors duration-300 ${
                  isActive || isCompleted ? 'text-gray-900' : 'text-gray-400'
                }`}
              >
                {step.label}
              </span>

              {/* 预估时间 */}
              {step.estimate && isActive && (
                <span className="mt-0.5 text-[10px] text-blue-500 font-medium animate-fade-in">
                  {step.estimate}
                </span>
              )}

              {/* 描述 */}
              <span className="mt-0.5 text-[10px] text-gray-400 hidden sm:block">
                {step.description}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
