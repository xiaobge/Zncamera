/**
 * Sample React Native App
 * https://github.com/facebook/react-native
 *
 * @format
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, TouchableOpacity, Text, Alert } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { Camera, useCameraDevice } from 'react-native-vision-camera';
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
  // 用户选择的变焦倍数，null 表示使用设备默认的 1x
  const [selectedZoom, setSelectedZoom] = useState<number | null>(null);
  // 双指捏合开始时的指间距离和变焦倍数
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);

  const zoomRange = useMemo(() => getZoomRange(device), [device]);
  const zoomPresets = useMemo(() => getZoomPresets(zoomRange), [zoomRange]);
  const zoom = clampZoom(selectedZoom ?? zoomRange.neutral, zoomRange);

  // 请求权限
  useEffect(() => {
    (async () => {
      const cameraPermission = await Camera.requestCameraPermission();
      const microphonePermission = await Camera.requestMicrophonePermission();
      setHasPermission(
        cameraPermission === 'granted' && microphonePermission === 'granted'
      );
    })();
  }, []);

  // 拍照功能
  const takePhoto = async () => {
    try {
      const photo = await camera.current?.takePhoto({
        qualityPrioritization: 'quality',
        flash: 'auto',
        enableAutoRedEyeReduction: true,
      });
      Alert.alert('成功', `照片已保存到: ${photo?.path}`);
    } catch (e) {
      Alert.alert('错误', '拍照失败');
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

  // 添加视频帧回调
  const onFrameCapture = (frame: any) => {
    try {
      // 这里可以处理视频帧数据
      console.log('收到视频帧:', {
        width: frame.width,
        height: frame.height,
        timestamp: frame.timestamp
      });
    } catch (error) {
      console.error('处理视频帧出错:', error);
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
        <Text>需要相机和麦克风权限</Text>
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
        style={styles.camera}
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
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={true}
          photo={true}
          video={true}
          audio={true}
          zoom={zoom}
          onFrameProcessed={onFrameCapture}  // 添加帧处理回调
        />
      </View>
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
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  camera: {
    flex: 1,
  },
  zoomContainer: {
    position: 'absolute',
    bottom: 110,
    width: '100%',
    alignItems: 'center',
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
  buttonContainer: {
    position: 'absolute',
    bottom: 40,
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-evenly',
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
});
