import React from 'react';
import { View, type ViewProps } from 'react-native';

type PermissionStatus = 'granted' | 'denied' | 'not-determined';

const mockFocus = jest.fn(async () => undefined);
const mockTakePhoto = jest.fn(async () => ({ path: '/tmp/photo.jpg' }));
const mockStartRecording = jest.fn(async () => undefined);
const mockStopRecording = jest.fn(async () => undefined);

const mockDevice = {
  id: 'back-camera',
  position: 'back' as const,
  name: 'Back Camera',
  hasFlash: true,
  hasTorch: true,
  minFocusDistance: 10,
  isMultiCam: false,
  supportsFocus: true,
  supportsRawCapture: false,
  supportsLowLightBoost: false,
  supportsVideoHdr: false,
  supportsPhotoHdr: false,
  hardwareLevel: 'full' as const,
  sensorOrientation: 'portrait' as const,
  formats: [],
  physicalDevices: ['wide-angle-camera'],
};

export const useCameraDevice = jest.fn(() => mockDevice);

export const useCameraFormat = jest.fn(() => undefined);

export const Camera = Object.assign(
  React.forwardRef(function MockCamera(props: ViewProps, ref) {
    React.useImperativeHandle(ref, () => ({
      focus: mockFocus,
      takePhoto: mockTakePhoto,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
    }));

    return React.createElement(View, {
      ...props,
      testID: 'camera-preview',
    });
  }),
  {
    requestCameraPermission: jest.fn(
      async (): Promise<PermissionStatus> => 'granted',
    ),
    requestMicrophonePermission: jest.fn(
      async (): Promise<PermissionStatus> => 'granted',
    ),
  },
);

export const __mocks = {
  mockFocus,
  mockTakePhoto,
  mockStartRecording,
  mockStopRecording,
  mockDevice,
};
