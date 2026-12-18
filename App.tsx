/**
 * Sample React Native App
 * https://github.com/facebook/react-native
 *
 * @format
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Text,
  Alert,
  Animated,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
} from 'react-native-vision-camera';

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
  const camera = useRef<Camera>(null);
  const device = useCameraDevice('back');
  // Prefer phase-detection AF when available for faster continuous autofocus.
  const format = useCameraFormat(device, [
    { autoFocusSystem: 'phase-detection' },
    { photoResolution: 'max' },
    { videoResolution: 'max' },
  ]);

  const [hasPermission, setHasPermission] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [focusIndicator, setFocusIndicator] = useState<FocusIndicator | null>(
    null,
  );
  const [cameraSize, setCameraSize] = useState({ width: 0, height: 0 });

  const focusAnim = useRef(new Animated.Value(0)).current;
  const focusHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTracker = useRef<TapTracker | null>(null);

  useEffect(() => {
    (async () => {
      const cameraPermission = await Camera.requestCameraPermission();
      const microphonePermission = await Camera.requestMicrophonePermission();
      setHasPermission(
        cameraPermission === 'granted' && microphonePermission === 'granted',
      );
    })();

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

  const takePhoto = async () => {
    try {
      const photo = await camera.current?.takePhoto({
        flash: 'auto',
        enableAutoRedEyeReduction: true,
      });
      Alert.alert('成功', `照片已保存到: ${photo?.path}`);
    } catch (e) {
      Alert.alert('错误', '拍照失败');
    }
  };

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
          onRecordingError: () => {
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

  const focusScale = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1.35, 1],
  });

  return (
    <View style={styles.container}>
      <Camera
        ref={camera}
        style={styles.camera}
        device={device}
        format={format}
        isActive={true}
        photo={true}
        video={true}
        audio={true}
        enableZoomGesture={true}
        onLayout={onCameraLayout}
        onTouchStart={device.supportsFocus ? onPreviewTouchStart : undefined}
        onTouchMove={device.supportsFocus ? onPreviewTouchMove : undefined}
        onTouchEnd={device.supportsFocus ? onPreviewTouchEnd : undefined}
        accessibilityLabel="点击对焦"
      />

      {focusIndicator ? (
        <Animated.View
          key={focusIndicator.key}
          pointerEvents="none"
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
          <Text style={styles.afHintText}>连续自动对焦 · 点按画面对焦</Text>
        </View>
      ) : null}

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
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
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
    top: 56,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  afHintText: {
    color: '#FFFFFF',
    fontSize: 13,
    letterSpacing: 0.2,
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
