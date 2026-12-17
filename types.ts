export interface CompositionGuideType {
  lines: string[];
  areas: Array<{
    x: number;
    y: number;
    text: string;
    width?: number;
    height?: number;
  }>;
  showSpaceLines?: boolean;
} 