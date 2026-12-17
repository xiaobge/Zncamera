import { CompositionGuideType } from './types';

export class CompositionAnalyzer {
  static analyze(result: string): CompositionGuideType {
    const guide = {
      lines: [] as string[],
      areas: [] as { x: number; y: number; text: string; width?: number; height?: number }[]
    };

    const lowerResult = result.toLowerCase();

    // 人像位置分析
    if (lowerResult.includes('人像')) {
      // 检测人像位置描述
      if (lowerResult.includes('全身')) {
        guide.areas.push({ 
          x: 50, 
          y: 50, 
          text: '全身人像区域',
          width: 80,  // 占画面80%宽度
          height: 90  // 占画面90%高度
        });
      } else if (lowerResult.includes('半身')) {
        guide.areas.push({ 
          x: 50, 
          y: 45, 
          text: '半身人像区域',
          width: 70,  // 占画面70%宽度
          height: 70  // 占画面70%高度
        });
      } else {
        // 默认为头像/特写
        guide.areas.push({ 
          x: 50, 
          y: 45, 
          text: '人像特写区域',
          width: 60,  // 占画面60%宽度
          height: 50  // 占画面50%高度
        });
      }

      // 添加三分线
      guide.lines.push('thirds-v1', 'thirds-v2', 'thirds-h1', 'thirds-h2');
    }

    // 检测构图方式
    if (lowerResult.includes('三分法')) {
      guide.lines.push('thirds-v1', 'thirds-v2', 'thirds-h1', 'thirds-h2');
    }

    if (lowerResult.includes('黄金分割')) {
      guide.lines.push('golden');
    }

    if (lowerResult.includes('对角线')) {
      guide.lines.push('diagonal');
    }

    // 分析移动建议
    if (lowerResult.includes('向左移')) {
      guide.areas.push({ x: 30, y: 50, text: '→ 建议位置' });
    }
    if (lowerResult.includes('向右移')) {
      guide.areas.push({ x: 70, y: 50, text: '← 建议位置' });
    }
    if (lowerResult.includes('上移')) {
      guide.areas.push({ x: 50, y: 30, text: '↓ 建议位置' });
    }
    if (lowerResult.includes('下移')) {
      guide.areas.push({ x: 50, y: 70, text: '↑ 建议位置' });
    }

    return guide;
  }

  // 简化提示语，确保返回人像相关信息
  static getPrompt(): string {
    return `请分析这张照片中的人像构图，包括：
1. 拍摄类型（全身/半身/特写）
2. 人像在画面中的位置和比例
3. 构图方式（三分法/黄金分割/对角线等）
4. 拍摄建议和改进方向`;
  }
} 