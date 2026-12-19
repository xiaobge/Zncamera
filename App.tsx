/**
 * Sample React Native App
 * https://github.com/facebook/react-native
 *
 * @format
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Text,
  Alert,
  Linking,
  ScrollView,
  AppState,
  AppStateStatus,
  Animated,
  type LayoutChangeEvent,
} from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { Camera, useCameraDevice, useCameraFormat } from 'react-native-vision-camera';
import RNFS from 'react-native-fs';
import OpenAI from 'openai';
import MainScreen from './MainScreen';
import { CompositionAnalyzer } from './CompositionAnalyzer';
import { CompositionGuideType } from './types';
import { PersonPoseOverlay } from './PersonPoseOverlay';
import {
  clampZoom,
  formatZoom,
  getPinchDistance,
  getPinchZoom,
  getZoomPresets,
  getZoomRange,
  isPresetActive,
} from './src/zoom';
import {
  enrichPoseLabels,
  formatPersonResult,
  formatPoseResult,
  getPersonDetectPrompt,
  getPoseDetectPrompt,
  parsePersonPoseResult,
  type PersonPoseResult,
} from './src/personPose';

const FOCUS_BOX_SIZE = 72;
const TAP_MOVE_THRESHOLD = 12;

type FocusIndicator = {
  x: number;
  y: number;
  key: number;
};

type TapTracker = {
  x: number;
  y: number;
  moved: boolean;
  multiTouch: boolean;
};

export default function App() {
  // 相机引用
  const camera = useRef<Camera>(null);
  // 后置摄像头
  const device = useCameraDevice('back');
  // 优先相位检测对焦，连续自动对焦更顺畅
  const format = useCameraFormat(device, [
    { autoFocusSystem: 'phase-detection' },
    { photoResolution: 'max' },
    { videoResolution: 'max' },
  ]);
  // 权限状态
  const [hasPermission, setHasPermission] = useState(false);
  // 录制状态
  const [isRecording, setIsRecording] = useState(false);
  // 添加识别结果状态
  const [recognitionResult, setRecognitionResult] = useState<string>('');
  // 从识别结果解析出的构图建议，交给构图图层显示
  const [compositionAnalysis, setCompositionAnalysis] = useState<CompositionGuideType | null>(null);
  // 人物 / 姿势识别结果，叠在预览上显示框和骨架
  const [personPoseResult, setPersonPoseResult] = useState<PersonPoseResult | null>(null);
  const [showPeopleOverlay, setShowPeopleOverlay] = useState(false);
  const [showPoseOverlay, setShowPoseOverlay] = useState(false);
  // 添加相机激活状态
  const [isCameraActive, setIsCameraActive] = useState(true);
  // 用户选择的变焦倍数，null 表示使用设备默认的 1x
  const [selectedZoom, setSelectedZoom] = useState<number | null>(null);
  // 双指捏合开始时的指间距离和变焦倍数
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);
  const [focusIndicator, setFocusIndicator] = useState<FocusIndicator | null>(null);
  const [cameraSize, setCameraSize] = useState({ width: 0, height: 0 });
  const focusAnim = useRef(new Animated.Value(0)).current;
  const focusHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTracker = useRef<TapTracker | null>(null);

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

    return () => {
      if (focusHideTimer.current) {
        clearTimeout(focusHideTimer.current);
      }
    };
  }, []);

  const showFocusIndicator = useCallback(
    (x: number, y: number) => {
      if (focusHideTimer.current) {
        clearTimeout(focusHideTimer.current);
      }

      setFocusIndicator({ x, y, key: Date.now() });
      focusAnim.setValue(0);

      Animated.sequence([
        Animated.timing(focusAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(focusAnim, {
          toValue: 0.85,
          duration: 120,
          useNativeDriver: true,
        }),
      ]).start();

      focusHideTimer.current = setTimeout(() => {
        Animated.timing(focusAnim, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (finished) {
            setFocusIndicator(null);
          }
        });
      }, 900);
    },
    [focusAnim],
  );

  const onCameraLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setCameraSize({ width, height });
  }, []);

  const focusAtPoint = useCallback(
    async (x: number, y: number) => {
      if (!device?.supportsFocus || !camera.current) {
        return;
      }

      const clampedX = Math.max(0, Math.min(x, cameraSize.width || x));
      const clampedY = Math.max(0, Math.min(y, cameraSize.height || y));

      showFocusIndicator(clampedX, clampedY);

      try {
        await camera.current.focus({ x: clampedX, y: clampedY });
      } catch (error) {
        console.warn('对焦失败:', error);
      }
    },
    [cameraSize.height, cameraSize.width, device?.supportsFocus, showFocusIndicator],
  );

  const onPreviewTouchStart = useCallback((event: GestureResponderEvent) => {
    const touch = event.nativeEvent.touches[0];
    if (!touch) {
      return;
    }

    tapTracker.current = {
      x: touch.locationX,
      y: touch.locationY,
      moved: false,
      multiTouch: event.nativeEvent.touches.length > 1,
    };
  }, []);

  const onPreviewTouchMove = useCallback((event: GestureResponderEvent) => {
    const tracker = tapTracker.current;
    if (!tracker) {
      return;
    }

    if (event.nativeEvent.touches.length > 1) {
      tracker.multiTouch = true;
      return;
    }

    const touch = event.nativeEvent.touches[0];
    if (!touch) {
      return;
    }

    const dx = Math.abs(touch.locationX - tracker.x);
    const dy = Math.abs(touch.locationY - tracker.y);
    if (dx > TAP_MOVE_THRESHOLD || dy > TAP_MOVE_THRESHOLD) {
      tracker.moved = true;
    }
  }, []);

  const onPreviewTouchEnd = useCallback(
    (event: GestureResponderEvent) => {
      const tracker = tapTracker.current;
      tapTracker.current = null;

      if (!tracker || tracker.multiTouch || tracker.moved) {
        return;
      }

      const touch = event.nativeEvent.changedTouches[0];
      const x = touch?.locationX ?? tracker.x;
      const y = touch?.locationY ?? tracker.y;

      focusAtPoint(x, y).catch(() => {
        // Errors are already handled inside focusAtPoint.
      });
    },
    [focusAtPoint],
  );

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

  const captureFrameDataUrl = async () => {
    const photo = await camera.current?.takePhoto({
      flash: 'off',
    });
    if (!photo?.path) {
      throw new Error('无法获取图像');
    }
    const base64Image = await RNFS.readFile(photo.path, 'base64');
    return `data:image/jpeg;base64,${base64Image}`;
  };

  const askVisionModel = async (prompt: string, dataUrl: string) => {
    const response = await openai.chat.completions.create({
      model: "qwen-vl-max",
      messages: [{
        role: "user",
        content: [
          {
            type: "text",
            text: prompt,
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
    return response.choices[0]?.message?.content || '无法识别图片内容';
  };

  // 修改识别函数
  const recognizeImage = async (imagePath: string) => {
    try {
      setRecognitionResult('正在识别...');
      const base64Image = await RNFS.readFile(imagePath, 'base64');
      const dataUrl = `data:image/jpeg;base64,${base64Image}`;
      const result = await askVisionModel(
        "1. 请简要描述这张图片的内容\n2. 从摄影构图的角度，分析这张照片的优缺点\n3. 给出2-3条具体的改进建议",
        dataUrl,
      );

      // 格式化显示结果
      const formattedResult = `
📷 图片内容：
${result.split('\n').join('\n')}
`;

      setRecognitionResult(formattedResult);
      setCompositionAnalysis(CompositionAnalyzer.analyze(result));
    } catch (error) {
      console.error('识别错误:', error);
      setRecognitionResult('识别失败，请重试');
    }
  };

  const analyzePeopleOrPose = async (mode: 'person' | 'pose') => {
    try {
      setRecognitionResult(mode === 'person' ? '正在识别人物...' : '正在识别姿势...');
      const dataUrl = await captureFrameDataUrl();
      const raw = await askVisionModel(
        mode === 'person' ? getPersonDetectPrompt() : getPoseDetectPrompt(),
        dataUrl,
      );
      const parsed = enrichPoseLabels(parsePersonPoseResult(raw));
      setPersonPoseResult(parsed);
      setShowPeopleOverlay(true);
      setShowPoseOverlay(mode === 'pose' || parsed.people.some(person => person.keypoints.length > 0));
      setRecognitionResult(
        mode === 'person' ? formatPersonResult(parsed) : formatPoseResult(parsed),
      );

      const framingHint = parsed.people
        .map(person => [person.framing, person.pose].filter(Boolean).join(' '))
        .join(' ');
      if (parsed.peopleCount > 0) {
        setCompositionAnalysis(
          CompositionAnalyzer.analyze(`人像 ${framingHint}`.trim()),
        );
      }
    } catch (error) {
      console.error(mode === 'person' ? '人物识别错误:' : '姿势识别错误:', error);
      setRecognitionResult(mode === 'person' ? '人物识别失败，请重试' : '姿势识别失败，请重试');
    }
  };

  // 修改拍照配置
  const handleRecognize = async () => {
    try {
      const photo = await camera.current?.takePhoto({
        flash: 'off',
      });

      if (photo?.path) {
        await recognizeImage(photo.path);
      }
    } catch (error) {
      console.error('拍照失败:', error);
      Alert.alert('错误', '无法获取图像');
    }
  };

  const handleDetectPeople = async () => {
    await analyzePeopleOrPose('person');
  };

  const handleDetectPose = async () => {
    await analyzePeopleOrPose('pose');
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

  const focusScale = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1.35, 1],
  });

  return (
    <View style={styles.container}>
      {/* 捏合手势由 JS 处理，这样变焦倍数显示和预设按钮才能与实际变焦保持一致；
          单击对焦走 onTouch*，不抢走双指捏合的 responder */}
      <View
        style={styles.cameraContainer}
        collapsable={false}
        testID="camera-gesture-area"
        onLayout={onCameraLayout}
        onStartShouldSetResponder={isPinch}
        onMoveShouldSetResponder={isPinch}
        onResponderGrant={onPinchStart}
        onResponderMove={onPinchMove}
        onResponderRelease={onPinchEnd}
        onResponderTerminate={onPinchEnd}
        onTouchStart={device.supportsFocus ? onPreviewTouchStart : undefined}
        onTouchMove={device.supportsFocus ? onPreviewTouchMove : undefined}
        onTouchEnd={device.supportsFocus ? onPreviewTouchEnd : undefined}
        accessibilityLabel="点击对焦"
      >
        <Camera
          ref={camera}
          style={styles.camera}
          device={device}
          format={format}
          isActive={isCameraActive}
          photo={true}
          video={true}
          audio={true}
          zoom={zoom}
        />

        {/* 红圈 */}
        <View style={styles.redCircle} pointerEvents="none" />

        {focusIndicator ? (
          <Animated.View
            key={focusIndicator.key}
            pointerEvents="none"
            testID="focus-indicator"
            style={[
              styles.focusBox,
              {
                left: focusIndicator.x - FOCUS_BOX_SIZE / 2,
                top: focusIndicator.y - FOCUS_BOX_SIZE / 2,
                opacity: focusAnim,
                transform: [{ scale: focusScale }],
              },
            ]}
          />
        ) : null}

        {device.supportsFocus ? (
          <View style={styles.afHint} pointerEvents="none">
            <Text style={styles.afHintText} testID="autofocus-hint">
              连续自动对焦 · 点按画面对焦
            </Text>
          </View>
        ) : null}

        <PersonPoseOverlay
          result={personPoseResult}
          showPeople={showPeopleOverlay}
          showPose={showPoseOverlay}
        />

        {/* 构图图层：九宫格、人形轮廓、辅助线、参考图 */}
        <MainScreen analysis={compositionAnalysis} />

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
        <TouchableOpacity
          style={styles.button}
          onPress={handleDetectPeople}
          testID="detect-people-button"
        >
          <Text style={styles.buttonText}>人物</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.button}
          onPress={handleDetectPose}
          testID="detect-pose-button"
        >
          <Text style={styles.buttonText}>姿势</Text>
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
  focusBox: {
    position: 'absolute',
    width: FOCUS_BOX_SIZE,
    height: FOCUS_BOX_SIZE,
    borderWidth: 1.5,
    borderColor: '#F5D76E',
    backgroundColor: 'transparent',
  },
  afHint: {
    position: 'absolute',
    // 构图开关在状态栏下方，提示放在开关下面，避免互相挡住
    top: 100,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
    zIndex: 2,
  },
  afHintText: {
    color: '#FFFFFF',
    fontSize: 13,
    letterSpacing: 0.2,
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
