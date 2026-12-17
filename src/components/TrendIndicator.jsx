
import {
    TrendingUp,
    TrendingDown,
    Minus,
    Clock
  } from 'lucide-react';
  
  import { calculateTrend } from '../lib/trendAnalysis';
  
  export default function TrendIndicator({
    readings = [],
    parameter,
    unit = ''
  }) {
    const trend = calculateTrend(readings, parameter);
  
    if (!trend) {
      return (
        <div className="mt-3 text-xs text-slate-500">
          Insufficient data for trend analysis.
        </div>
      );
    }
  
    const Icon =
      trend.direction === 'Increasing'
        ? TrendingUp
        : trend.direction === 'Decreasing'
        ? TrendingDown
        : Minus;
  
    const formatSigned = (value) =>
      `${value > 0 ? '+' : ''}${value.toFixed(3)}`;
  
    return (
      <div className="mt-3 border-t border-slate-200 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            Recent trend
          </span>
  
          <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
            <Icon size={14} />
            {trend.direction}
          </span>
        </div>
  
        <div className="mt-2 text-lg font-semibold">
          {formatSigned(trend.rate)}
          <span className="ml-1 text-xs font-normal text-slate-500">
            {unit ? `${unit}/min` : '/min'}
          </span>
        </div>
  
        <div className="mt-1 text-xs text-slate-500">
          Change: {formatSigned(trend.change)} {unit}
        </div>
  
        <div className="mt-2 flex items-center gap-1 text-xs text-slate-500">
          <Clock size={12} />
          Over {Number(trend.minutes.toFixed(2))} minutes
        </div>
      </div>
    );
  }
  
