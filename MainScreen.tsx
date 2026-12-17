import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from 'react-native';
import { CompositionGuide } from './CompositionGuide';

const MainScreen: React.FC = () => {
  // 状态管理
  const [showOverlay1, setShowOverlay1] = useState(false);
  const [showOverlay2, setShowOverlay2] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showSpaceLines, setShowSpaceLines] = useState(false);

  // 示例区域数据
  const areas = [
    {
      x: 50,
      y: 50,
      text: '主体位置',
      width: 40,
      height: 60
    }
  ];

  // 示例线条数据
  const lines = ['thirds-v1', 'thirds-v2', 'thirds-h1', 'thirds-h2'];

  // 切换覆盖图片1显示状态
  const toggleOverlay1 = () => {
    setShowOverlay1(!showOverlay1);
  };

  // 切换覆盖图片2显示状态
  const toggleOverlay2 = () => {
    setShowOverlay2(!showOverlay2);
  };

  // 切换网格显示状态
  const toggleGrid = () => {
    setShowGrid(!showGrid);
  };

  // 切换空间线显示状态
  const toggleSpaceLines = () => {
    setShowSpaceLines(!showSpaceLines);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* 相机预览区域 - 这里应该是您的相机组件 */}
      <View style={styles.cameraPreview}>
        {/* 在这里放置您的相机组件 */}
        
        {/* 构图指南覆盖层 */}
        {showGrid && (
          <CompositionGuide 
            lines={lines} 
            areas={areas} 
            showSpaceLines={showSpaceLines}
            showOverlay={showOverlay1}
            showOverlay2={showOverlay2}
          />
        )}
      </View>
      
      {/* 底部控制区域 */}
      <View style={styles.controlsContainer}>
        {/* 左侧按钮组 */}
        <View style={styles.leftButtons}>
          <TouchableOpacity 
            style={styles.controlButton}
            onPress={toggleGrid}
          >
            <Text style={styles.buttonText}>{showGrid ? '隐藏网格' : '显示网格'}</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.controlButton}
            onPress={toggleSpaceLines}
          >
            <Text style={styles.buttonText}>{showSpaceLines ? '隐藏辅助线' : '显示辅助线'}</Text>
          </TouchableOpacity>
        </View>
        
        {/* 右侧按钮组 - 参考图按钮 */}
        <View style={styles.rightButtons}>
          <TouchableOpacity 
            style={styles.overlayButton}
            onPress={toggleOverlay1}
          >
            <Text style={styles.overlayButtonText}>{showOverlay1 ? '隐藏参考1' : '显示参考1'}</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.overlayButton, { marginTop: 10 }]}
            onPress={toggleOverlay2}
          >
            <Text style={styles.overlayButtonText}>{showOverlay2 ? '隐藏参考2' : '显示参考2'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  cameraPreview: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#333', // 临时背景色，实际应该是相机预览
  },
  controlsContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
  },
  leftButtons: {
    flexDirection: 'column',
  },
  rightButtons: {
    flexDirection: 'column',
  },
  controlButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#fff',
  },
  buttonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  overlayButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: '#00ff00',
    width: 120,
    alignItems: 'center',
  },
  overlayButtonText: {
    color: '#00ff00',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },
});

export default MainScreen; 