/**
 * Sample React Native App
 * https://github.com/facebook/react-native
 *
 * @format
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, TouchableOpacity, Text, Alert, Platform, Linking, ScrollView, AppState, AppStateStatus } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { Camera, useCameraDevice } from 'react-native-vision-camera';
import RNFS from 'react-native-fs';
import OpenAI from 'openai';
import {
  clampZoom,
  formatZoom,
  getPinchDistance,
  getPinchZoom,
  getZoomPresets,
  getZoomRange,
  isPresetActive,
} from './src/zoom';

export default function App() {
  // 相机引用
  const camera = useRef<Camera>(null);
  // 后置摄像头
  const device = useCameraDevice('back');
  // 权限状态
  const [hasPermission, setHasPermission] = useState(false);
  // 录制状态
  const [isRecording, setIsRecording] = useState(false);
  // 添加识别结果状态
  const [recognitionResult, setRecognitionResult] = useState<string>('');
  // 添加相机激活状态
  const [isCameraActive, setIsCameraActive] = useState(true);
  // 用户选择的变焦倍数，null 表示使用设备默认的 1x
  const [selectedZoom, setSelectedZoom] = useState<number | null>(null);
  // 双指捏合开始时的指间距离和变焦倍数
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);

  const zoomRange = useMemo(() => getZoomRange(device), [device]);
  const zoomPresets = useMemo(() => getZoomPresets(zoomRange), [zoomRange]);
  const zoom = clampZoom(selectedZoom ?? zoomRange.neutral, zoomRange);

  // 添加 OpenAI 客户端
  const openai = new OpenAI({
    apiKey: "",
    baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1"
  });

  // 检查权限状态
  const checkPermissions = async () => {
    try {
      // 检查相机权限
      let cameraStatus = await Camera.getCameraPermissionStatus();
      if (cameraStatus !== 'granted') {
        cameraStatus = await Camera.requestCameraPermission();
      }

      // 检查麦克风权限
      let microphoneStatus = await Camera.getMicrophonePermissionStatus();
      if (microphoneStatus !== 'granted') {
        microphoneStatus = await Camera.requestMicrophonePermission();
      }

      // 设置权限状态
      const hasAllPermissions = (
        cameraStatus === 'granted' && 
        microphoneStatus === 'granted'
      );

      console.log('权限状态:', {
        camera: cameraStatus,
        microphone: microphoneStatus,
        hasAll: hasAllPermissions
      });

      setHasPermission(hasAllPermissions);
    } catch (error) {
      console.error('权限检查错误:', error);
      setHasPermission(false);
    }
  };

  // 在组件挂载时检查权限
  useEffect(() => {
    checkPermissions();
  }, []);

  // 添加打开设置的功能
  const openSettings = async () => {
    try {
      await Linking.openSettings();
    } catch (error) {
      console.error('打开设置失败:', error);
    }
  };

  // 修改拍照功能
  const takePhoto = async () => {
    try {
      const photo = await camera.current?.takePhoto({
        flash: 'auto',
      });
      
      if (photo?.path) {
        // 获取相册目录
        const galleryPath = `${RNFS.PicturesDirectoryPath}/Camera`;
        
        // 确保目录存在
        await RNFS.mkdir(galleryPath);
        
        // 生成目标文件名
        const fileName = `IMG_${new Date().getTime()}.jpg`;
        const destPath = `${galleryPath}/${fileName}`;
        
        // 复制文件到相册
        await RNFS.copyFile(photo.path, destPath);
        
        // 通知媒体扫描器更新相册
        await RNFS.scanFile(destPath);
        
        Alert.alert('成功', '照片已保存到相册');
      }
    } catch (e) {
      console.error(e);
      Alert.alert('错误', '保存照片失败');
    }
  };

  // 录像功能
  const toggleRecording = async () => {
    if (isRecording) {
      await camera.current?.stopRecording();
    } else {
      try {
        await camera.current?.startRecording({
          onRecordingFinished: (video) => {
            Alert.alert('成功', `视频已保存到: ${video.path}`);
            setIsRecording(false);
          },
          onRecordingError: (error) => {
            Alert.alert('错误', '录制失败');
            setIsRecording(false);
          },
        });
        setIsRecording(true);
      } catch (e) {
        Alert.alert('错误', '无法开始录制');
      }
    }
  };

  // 修改识别函数
  const recognizeImage = async (imagePath: string) => {
    try {
      setRecognitionResult('正在识别...');
      const base64Image = await RNFS.readFile(imagePath, 'base64');
      const dataUrl = `data:image/jpeg;base64,${base64Image}`;

      const response = await openai.chat.completions.create({
        model: "qwen-vl-max",
        messages: [{
          role: "user",
          content: [
            { 
              type: "text", 
              text: "1. 请简要描述这张图片的内容\n2. 从摄影构图的角度，分析这张照片的优缺点\n3. 给出2-3条具体的改进建议" 
            },
            { 
              type: "image_url",
              image_url: {
                url: dataUrl
              }
            }
          ]
        }]
      });

      const result = response.choices[0]?.message?.content || '无法识别图片内容';
      
      // 格式化显示结果
      const formattedResult = `
📷 图片内容：
${result.split('\n').join('\n')}
`;
      
      setRecognitionResult(formattedResult);
    } catch (error) {
      console.error('识别错误:', error);
      setRecognitionResult('识别失败，请重试');
    }
  };

  // 修改拍照配置
  const handleRecognize = async () => {
    try {
      const photo = await camera.current?.takePhoto({
        flash: 'off',
        qualityPrioritization: 'quality'
      });
      
      if (photo?.path) {
        await recognizeImage(photo.path);
      }
    } catch (error) {
      console.error('拍照失败:', error);
      Alert.alert('错误', '无法获取图像');
    }
  };

  // 监听应用状态变化
  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription.remove();
    };
  }, []);

  // 处理应用状态变化
  const handleAppStateChange = async (nextAppState: AppStateStatus) => {
    if (nextAppState === 'active') {
      // 应用回到前台，重新激活相机
      setIsCameraActive(true);
      // 重新检查权限
      await checkPermissions();
    } else if (nextAppState === 'background' || nextAppState === 'inactive') {
      // 应用进入后台，停用相机
      setIsCameraActive(false);
    }
  };

  const isPinch = (event: GestureResponderEvent) =>
    event.nativeEvent.touches.length >= 2;

  const onPinchStart = (event: GestureResponderEvent) => {
    const distance = getPinchDistance(event.nativeEvent.touches);
    pinchStart.current = distance == null ? null : { distance, zoom };
  };

  const onPinchMove = (event: GestureResponderEvent) => {
    const distance = getPinchDistance(event.nativeEvent.touches);
    // 抬起一根手指后再次按下时重新记录起点，避免变焦跳变
    if (distance == null || pinchStart.current == null) {
      onPinchStart(event);
      return;
    }
    setSelectedZoom(
      getPinchZoom(
        pinchStart.current.zoom,
        pinchStart.current.distance,
        distance,
        zoomRange,
      ),
    );
  };

  const onPinchEnd = () => {
    pinchStart.current = null;
  };

  if (!hasPermission) {
    return (
      <View style={styles.container}>
        <Text style={styles.permissionText}>
          需要以下权限才能使用相机功能：{'\n\n'}
          • 相机权限 - 用于拍照和录像{'\n'}
          • 麦克风权限 - 用于录制声音{'\n'}
          • 存储权限 - 用于保存照片和视频到相册{'\n\n'}
          请在设置中开启这些权限
        </Text>
        <TouchableOpacity style={styles.settingsButton} onPress={openSettings}>
          <Text style={styles.settingsButtonText}>打开设置</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (device == null) {
    return (
      <View style={styles.container}>
        <Text>找不到相机设备</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* 捏合手势由 JS 处理，这样变焦倍数显示和预设按钮才能与实际变焦保持一致 */}
      <View
        style={styles.cameraContainer}
        collapsable={false}
        testID="camera-gesture-area"
        onStartShouldSetResponder={isPinch}
        onMoveShouldSetResponder={isPinch}
        onResponderGrant={onPinchStart}
        onResponderMove={onPinchMove}
        onResponderRelease={onPinchEnd}
        onResponderTerminate={onPinchEnd}
      >
        <Camera
          ref={camera}
          style={styles.camera}
          device={device}
          isActive={isCameraActive}
          photo={true}
          video={true}
          audio={true}
          zoom={zoom}
        />
        
        {/* 添加九宫格 */}
        <View style={styles.gridContainer}>
          {/* 垂直线 */}
          <View style={[styles.gridLine, styles.verticalLine, { left: '33.33%' }]} />
          <View style={[styles.gridLine, styles.verticalLine, { left: '66.66%' }]} />
          {/* 水平线 */}
          <View style={[styles.gridLine, styles.horizontalLine, { top: '33.33%' }]} />
          <View style={[styles.gridLine, styles.horizontalLine, { top: '66.66%' }]} />
        </View>
        
        {/* 红圈 */}
        <View style={styles.redCircle} />

        {/* 识别结果和变焦控件在预览底部自上而下排列，互不遮挡 */}
        <View style={styles.previewFooter} pointerEvents="box-none">
          {/* 添加可滚动的识别结果显示区域 */}
          {recognitionResult ? (
            <View style={styles.resultContainer}>
              <ScrollView 
                style={styles.resultScroll}
                showsVerticalScrollIndicator={true}
              >
                <Text style={styles.resultText}>{recognitionResult}</Text>
              </ScrollView>
            </View>
          ) : null}

          {zoomPresets.length > 1 && (
            <View style={styles.zoomContainer} pointerEvents="box-none">
              <Text style={styles.zoomLabel} testID="zoom-label">
                {formatZoom(zoom, zoomRange)}
              </Text>
              <View style={styles.zoomPresets}>
                {zoomPresets.map((preset) => {
                  const isActive = isPresetActive(zoom, preset, zoomRange);
                  return (
                    <TouchableOpacity
                      key={preset.label}
                      style={[styles.zoomPreset, isActive && styles.zoomPresetActive]}
                      onPress={() => setSelectedZoom(preset.zoom)}
                      accessibilityRole="button"
                      accessibilityLabel={`变焦 ${preset.label}`}
                      accessibilityState={{ selected: isActive }}
                      testID={`zoom-preset-${preset.label}`}
                    >
                      <Text
                        style={[
                          styles.zoomPresetText,
                          isActive && styles.zoomPresetTextActive,
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      </View>

      <View style={styles.buttonContainer}>
        <TouchableOpacity style={styles.button} onPress={takePhoto}>
          <Text style={styles.buttonText}>拍照</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.button, isRecording && styles.recordingButton]} 
          onPress={toggleRecording}
        >
          <Text style={styles.buttonText}>
            {isRecording ? '停止录制' : '开始录制'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.button}
          onPress={handleRecognize}
        >
          <Text style={styles.buttonText}>识别</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black', // 添加背景色
  },
  cameraContainer: {
    height: '85%', // 或者使用具体数值，如 height: 650
    width: '100%',
    backgroundColor: 'black',
  },
  camera: {
    flex: 1,
  },
  buttonContainer: {
    padding: 20,
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    backgroundColor: 'black',
    flexWrap: 'wrap', // 允许按钮换行
    gap: 10, // 按钮之间的间距
  },
  button: {
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 10,
    opacity: 0.7,
  },
  recordingButton: {
    backgroundColor: 'red',
  },
  buttonText: {
    color: 'black',
    fontSize: 16,
  },
  // 添加红圈样式
  redCircle: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: 'red',
    top: '50%',
    left: '50%',
    marginTop: -50,  // 负的高度的一半
    marginLeft: -50, // 负的宽度的一半
  },
  permissionText: {
    padding: 20,
    fontSize: 16,
    textAlign: 'center',
    color: '#666',
  },
  settingsButton: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 10,
    marginTop: 20,
    marginHorizontal: 40,
  },
  settingsButtonText: {
    color: 'white',
    fontSize: 16,
    textAlign: 'center',
  },
  gridContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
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
  previewFooter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
  },
  zoomContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  zoomLabel: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowRadius: 3,
  },
  zoomPresets: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 22,
    padding: 4,
  },
  zoomPreset: {
    minWidth: 44,
    height: 36,
    borderRadius: 18,
    marginHorizontal: 2,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomPresetActive: {
    backgroundColor: 'white',
  },
  zoomPresetText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  zoomPresetTextActive: {
    color: 'black',
  },
  resultContainer: {
    marginHorizontal: 10,
    marginBottom: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    padding: 10,
    borderRadius: 10,
    maxHeight: '30%',
  },
  resultScroll: {
    maxHeight: '100%',
  },
  resultText: {
    color: 'white',
    fontSize: 15,
    lineHeight: 22,  // 增加行高
    padding: 5,      // 添加内边距
  },
});
