import React from 'react';
import { View, Text, StyleSheet, Image, Platform } from 'react-native';
import Svg, { Path, Image as SvgImage } from 'react-native-svg';

interface CompositionGuideProps {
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

// 修改人形轮廓路径数据
const HUMAN_OUTLINE = {
  full: {
    width: 300,
    height: 600,
    // 保留原始SVG路径作为备选
    path: `
      M60 40 L60 90
      M45 90 L75 90
      M60 90 L60 160
      M45 90 L25 130
      M75 90 L95 130
      M60 160 L45 220
      M60 160 L75 220
      M45 220 L45 280
      M75 220 L75 280
      M45 280 L45 310
      M75 280 L75 310
    `,
    // 根据assets文件夹的位置调整路径
    // 如果assets在根目录: require('../../assets/pose_outline.png')
    // 如果assets在src目录: require('../assets/pose_outline.png')
    // 如果assets在当前目录同级: require('./assets/pose_outline.png')
    image: require('./assets/quanshen/1.png'), // 使用存在的图片
  },
  half: {
    width: 160,
    height: 200,
    path: `
      M80 40 L80 100
      M60 100 L100 100
      M80 100 L80 150
      M60 100 L40 140
      M100 100 L120 140
      M80 150 L65 190
      M80 150 L95 190
    `,
    // 各部位说明：
    // M80 40 - 头部开始
    // C... - 头部曲线
    // M80 100 - 脖子
    // M50 130 - 肩膀和手臂
    // M50 130 - 左手
    // M110 130 - 右手
    // M80 120 - 上半身
  },
  portrait: {
    width: 200,
    height: 240,
    path: `
      M100 60 L100 160
      M70 110 L130 110
      M85 100 L95 100
      M105 100 L115 100
      M100 120 L100 130
      M85 140 C85 145, 100 150, 115 145
      M70 160 L70 200
      M130 160 L130 200
    `,
    // 各部位说明：
    // M100 60 - 头部开始
    // C... - 头部轮廓
    // M85 120 - 左眼位置
    // M95 120 - 左眼位置
    // M105 120 - 右眼位置
    // M115 120 - 右眼位置
    // M100 130 - 鼻子位置
    // M90 145 - 嘴部
    // M100 160 - 脖子
  }
};

export const CompositionGuide: React.FC<CompositionGuideProps> = ({ 
  lines, 
  areas,
  showSpaceLines
}) => {
  // 添加一个状态来跟踪图片加载错误
  const [imageError, setImageError] = React.useState(false);

  if (lines.length === 0 && areas.length === 0 && !showSpaceLines) return null;

  return (
    <>
      {/* 主要内容区域 */}
      <View style={styles.container} pointerEvents="none">
        {/* 空间辅助线 */}
        {showSpaceLines && (
          <>
            {/* 中心点 */}
            <View style={styles.centerPoint} />
            {/* 水平消失线 */}
            <View style={styles.horizonLine} />
            {/* 垂直参考线 */}
            <View style={[styles.verticalSpaceLine, { left: '25%' }]} />
            <View style={[styles.verticalSpaceLine, { left: '75%' }]} />
            {/* 对角线 */}
            <View style={[styles.diagonalSpaceLine, { transform: [{ rotate: '45deg' }] }]} />
            <View style={[styles.diagonalSpaceLine, { transform: [{ rotate: '-45deg' }] }]} />
            {/* 深度参考线 */}
            <View style={[styles.depthLine, { transform: [{ rotate: '30deg' }] }]} />
            <View style={[styles.depthLine, { transform: [{ rotate: '-30deg' }] }]} />
          </>
        )}
        
        {/* 三分线 */}
        {lines.includes('thirds-v1') && (
          <View style={[styles.gridLine, styles.verticalLine, { left: '33.33%' }]} />
        )}
        {lines.includes('thirds-v2') && (
          <View style={[styles.gridLine, styles.verticalLine, { left: '66.66%' }]} />
        )}
        {lines.includes('thirds-h1') && (
          <View style={[styles.gridLine, styles.horizontalLine, { top: '33.33%' }]} />
        )}
        {lines.includes('thirds-h2') && (
          <View style={[styles.gridLine, styles.horizontalLine, { top: '66.66%' }]} />
        )}
        
        {/* 黄金分割线 */}
        {lines.includes('golden') && (
          <View style={styles.goldenRatio} />
        )}

        {/* 对角线 */}
        {lines.includes('diagonal') && (
          <View style={styles.diagonalLine} />
        )}
        
        {/* 合并区域标注和人形标注 */}
        {areas.map((area: { x: number; y: number; text: string; width?: number; height?: number }, index) => (
          <React.Fragment key={index}>
            {/* 区域框 */}
            {area.width && area.height && (
              <>
                <View 
                  style={[
                    styles.areaFrame,
                    {
                      left: `${area.x - area.width/2}%`,
                      top: `${area.y - area.height/2}%`,
                      width: `${area.width}%`,
                      height: `${area.height}%`,
                    }
                  ]}
                />
                {/* 人形轮廓 - 使用OpenPose风格的骨骼点连接 */}
                <View 
                  style={{
                    position: 'absolute',
                    left: `${area.x}%`,
                    top: `${area.y}%`,
                    width: 300,
                    height: 600,
                    marginLeft: -150,
                    marginTop: -300,
                    zIndex: 20,
                  }}
                >
                  <Svg width="100%" height="100%">
                    {/* 使用OpenPose风格的骨骼点连接 */}
                    {/* 头部 */}
                    <Path d="M150 50 L150 100" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    
                    {/* 躯干 */}
                    <Path d="M150 100 L150 250" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    
                    {/* 肩膀 */}
                    <Path d="M100 120 L200 120" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    
                    {/* 左臂 */}
                    <Path d="M100 120 L70 200" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    <Path d="M70 200 L50 280" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    
                    {/* 右臂 */}
                    <Path d="M200 120 L230 200" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    <Path d="M230 200 L250 280" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    
                    {/* 左腿 */}
                    <Path d="M150 250 L120 350" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    <Path d="M120 350 L100 450" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    
                    {/* 右腿 */}
                    <Path d="M150 250 L180 350" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    <Path d="M180 350 L200 450" stroke="#00ff00" strokeWidth="3" strokeLinecap="round" />
                    
                    {/* 关节点 */}
                    <Path d="M150 50" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M150 100" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M150 250" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M100 120" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M200 120" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M70 200" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M230 200" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M50 280" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M250 280" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M120 350" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M180 350" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M100 450" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                    <Path d="M200 450" stroke="#00ff00" strokeWidth="8" strokeLinecap="round" />
                  </Svg>
                </View>
              </>
            )}
            {/* 文本标签 */}
            <View 
              style={[
                styles.guideArea,
                {
                  left: `${area.x}%`,
                  top: area.height 
                    ? `${area.y - area.height/2 - 5}%` 
                    : `${area.y}%`,
                }
              ]}
            >
              <Text style={styles.guideText}>{area.text}</Text>
            </View>
          </React.Fragment>
        ))}
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
    overflow: 'hidden',
  },
  gridLine: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  verticalLine: {
    width: 1,
    height: '100%',
  },
  horizontalLine: {
    height: 1,
    width: '100%',
  },
  goldenRatio: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    borderColor: 'rgba(255, 215, 0, 0.7)',
    borderWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    left: '38.2%',
    top: '38.2%',
  },
  diagonalLine: {
    position: 'absolute',
    width: '141.4%',
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    top: '50%',
    left: '-20.7%',
    transform: [{ rotate: '45deg' }],
    transformOrigin: 'center',
  },
  areaFrame: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(255, 215, 0, 0.5)',
    borderStyle: 'dashed',
    borderRadius: 10,
  },
  guideArea: {
    position: 'absolute',
    width: 100,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    transform: [{ translateX: -50 }, { translateY: -20 }],
  },
  guideText: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: 'bold',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    padding: 6,
    borderRadius: 6,
    overflow: 'hidden',
  },
  centerPoint: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'yellow',
    top: '50%',
    left: '50%',
    marginTop: -5,
    marginLeft: -5,
    zIndex: 2,
  },
  horizonLine: {
    position: 'absolute',
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 0, 0.5)',
    top: '50%',
    maxWidth: '100%',
  },
  verticalSpaceLine: {
    position: 'absolute',
    width: 1,
    height: '100%',
    backgroundColor: 'rgba(255, 255, 0, 0.5)',
    maxHeight: '100%',
  },
  diagonalSpaceLine: {
    position: 'absolute',
    width: '141.4%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 0, 0.5)',
    top: '50%',
    left: '-20.7%',
    transformOrigin: 'center',
    maxWidth: '141.4%',
  },
  depthLine: {
    position: 'absolute',
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 0, 0.3)',
    top: '50%',
    transformOrigin: 'center',
    maxWidth: '100%',
  },
  humanOutlineContainer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
}); 