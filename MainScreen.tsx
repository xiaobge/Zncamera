import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StatusBar } from 'react-native';
import { CompositionGuide } from './CompositionGuide';
import { ImageOverlay } from './ImageOverlay';
import { CompositionGuideType } from './types';

interface MainScreenProps {
  // 识别结果解析出的构图建议；没有时显示示例的主体位置
  analysis?: CompositionGuideType | null;
}

const THIRDS_LINES = ['thirds-v1', 'thirds-v2', 'thirds-h1', 'thirds-h2'];

// 示例区域数据
const DEFAULT_AREAS = [
  {
    x: 50,
    y: 50,
    text: '主体位置',
    width: 40,
    height: 60,
  },
];

/**
 * 构图图层：叠在 App 的相机预览上，显示网格、人形轮廓、辅助线和参考图，
 * 并在预览顶部提供它们的开关。自身不拦截触摸，只有开关和参考图可以点。
 */
const MainScreen: React.FC<MainScreenProps> = ({ analysis }) => {
  // 状态管理
  const [showGrid, setShowGrid] = useState(true);
  const [showFigure, setShowFigure] = useState(true);
  const [showSpaceLines, setShowSpaceLines] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);

  // 三分线只由“网格”开关控制，识别结果里的其他构图线跟随“人形”开关
  const suggestedLines = (analysis?.lines ?? []).filter(
    (line) => !THIRDS_LINES.includes(line),
  );
  const lines = [
    ...(showGrid ? THIRDS_LINES : []),
    ...(showFigure ? suggestedLines : []),
  ];
  const suggestedAreas = analysis?.areas ?? [];
  const figureAreas = suggestedAreas.length > 0 ? suggestedAreas : DEFAULT_AREAS;
  const areas = showFigure ? figureAreas : [];

  const toggles = [
    { key: 'grid', label: '网格', active: showGrid, onPress: () => setShowGrid(!showGrid) },
    { key: 'figure', label: '人形', active: showFigure, onPress: () => setShowFigure(!showFigure) },
    { key: 'space-lines', label: '辅助线', active: showSpaceLines, onPress: () => setShowSpaceLines(!showSpaceLines) },
    { key: 'overlay', label: '参考图', active: showOverlay, onPress: () => setShowOverlay(!showOverlay) },
  ];

  return (
    // collapsable={false} 让内部的 zIndex 只在这个图层里生效，不会盖住预览上的其他控件
    <View style={styles.container} pointerEvents="box-none" collapsable={false}>
      {/* 构图指南覆盖层 */}
      <CompositionGuide
        lines={lines}
        areas={areas}
        showSpaceLines={showSpaceLines}
      />

      {/* 人形轮廓参考图，点击画面切换下一张 */}
      <ImageOverlay visible={showOverlay} />

      {/* 顶部开关 */}
      <View style={styles.toggleRow} pointerEvents="box-none">
        {toggles.map((toggle) => (
          <TouchableOpacity
            key={toggle.key}
            style={[styles.toggle, toggle.active && styles.toggleActive]}
            onPress={toggle.onPress}
            accessibilityRole="button"
            accessibilityLabel={toggle.label}
            accessibilityState={{ selected: toggle.active }}
            testID={`guide-toggle-${toggle.key}`}
          >
            <Text style={[styles.toggleText, toggle.active && styles.toggleTextActive]}>
              {toggle.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  toggleRow: {
    position: 'absolute',
    // 预览可能延伸到状态栏下面，开关要避开它
    top: (StatusBar.currentHeight ?? 0) + 12,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    // 参考图的 zIndex 是 30，开关要在它上面
    zIndex: 40,
  },
  toggle: {
    minWidth: 56,
    height: 32,
    borderRadius: 16,
    marginHorizontal: 4,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  toggleActive: {
    backgroundColor: 'white',
  },
  toggleText: {
    color: 'white',
    fontSize: 13,
    fontWeight: '600',
  },
  toggleTextActive: {
    color: 'black',
  },
});

export default MainScreen;
