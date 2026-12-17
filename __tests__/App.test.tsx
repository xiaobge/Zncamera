/**
 * @format
 */

import React from 'react';
import {AppState, Text} from 'react-native';
import type {AppStateStatus} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import {Camera} from 'react-native-vision-camera';
import App from '../App';

let mockDevice: {minZoom: number; maxZoom: number; neutralZoom: number};
const mockTakePhoto = jest.fn();
const mockReadFile = jest.fn();
const mockCreateCompletion = jest.fn();

jest.mock('react-native-vision-camera', () => {
  const mockReact = require('react');
  class MockCamera extends mockReact.Component {
    static getCameraPermissionStatus = () => 'granted';
    static getMicrophonePermissionStatus = () => 'granted';
    static requestCameraPermission = async () => 'granted';
    static requestMicrophonePermission = async () => 'granted';
    takePhoto = (...args: unknown[]) => mockTakePhoto(...args);
    render() {
      return mockReact.createElement('CameraView', this.props);
    }
  }
  return {
    Camera: MockCamera,
    useCameraDevice: () => mockDevice,
  };
});

jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    readFile: (...args: unknown[]) => mockReadFile(...args),
  },
}));

jest.mock('openai', () => ({
  __esModule: true,
  default: class MockOpenAI {
    chat = {
      completions: {
        create: (...args: unknown[]) => mockCreateCompletion(...args),
      },
    };
  },
}));

async function renderApp() {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });
  return renderer.root;
}

function getCameraZoom(root: ReactTestRenderer.ReactTestInstance) {
  return root.findByType(Camera).props.zoom;
}

function getZoomLabel(root: ReactTestRenderer.ReactTestInstance) {
  return root.findAllByProps({testID: 'zoom-label'})[0].props.children;
}

function findPreset(root: ReactTestRenderer.ReactTestInstance, label: string) {
  return root.findAllByProps({testID: `zoom-preset-${label}`})[0];
}

function pinchEvent(...points: Array<[number, number]>) {
  return {
    nativeEvent: {touches: points.map(([pageX, pageY]) => ({pageX, pageY}))},
  };
}

function getGestureArea(root: ReactTestRenderer.ReactTestInstance) {
  return root.findAllByProps({testID: 'camera-gesture-area'})[0];
}

async function pinch(
  root: ReactTestRenderer.ReactTestInstance,
  ...events: Array<ReturnType<typeof pinchEvent>>
) {
  for (const event of events) {
    await ReactTestRenderer.act(async () => {
      getGestureArea(root).props.onResponderMove(event);
    });
  }
}

function findButton(root: ReactTestRenderer.ReactTestInstance, label: string) {
  return root.findAll(
    node =>
      typeof node.props.onPress === 'function' &&
      node.findAllByType(Text).some(text => text.props.children === label),
  )[0];
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  mockDevice = {minZoom: 1, maxZoom: 8, neutralZoom: 1};
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('renders correctly', async () => {
  await renderApp();
});

describe('zoom', () => {
  test('starts at the neutral zoom and leaves the gesture to JS', async () => {
    mockDevice = {minZoom: 1, maxZoom: 128, neutralZoom: 2};
    const root = await renderApp();

    expect(getCameraZoom(root)).toBe(2);
    expect(getZoomLabel(root)).toBe('1x');
    expect(root.findByType(Camera).props.enableZoomGesture).toBeUndefined();
    expect(findPreset(root, '1x').props.accessibilityState.selected).toBe(true);
  });

  test('pressing a preset zooms the camera', async () => {
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      findPreset(root, '5x').props.onPress();
    });

    expect(getCameraZoom(root)).toBe(5);
    expect(getZoomLabel(root)).toBe('5x');
    expect(findPreset(root, '5x').props.accessibilityState.selected).toBe(true);
    expect(findPreset(root, '1x').props.accessibilityState.selected).toBe(
      false,
    );
  });

  test('hides presets the device cannot reach', async () => {
    const root = await renderApp();

    expect(root.findAllByProps({testID: 'zoom-preset-5x'})).not.toHaveLength(0);
    expect(root.findAllByProps({testID: 'zoom-preset-10x'})).toHaveLength(0);
    expect(root.findAllByProps({testID: 'zoom-preset-0.5x'})).toHaveLength(0);
  });

  test('offers the ultra-wide preset on devices that can zoom out', async () => {
    mockDevice = {minZoom: 1, maxZoom: 128, neutralZoom: 2};
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      findPreset(root, '0.5x').props.onPress();
    });

    expect(getCameraZoom(root)).toBe(1);
    expect(getZoomLabel(root)).toBe('0.5x');
  });

  test('hides the zoom controls on devices without zoom', async () => {
    mockDevice = {minZoom: 1, maxZoom: 1, neutralZoom: 1};
    const root = await renderApp();

    expect(root.findAllByProps({testID: 'zoom-label'})).toHaveLength(0);
    expect(getCameraZoom(root)).toBe(1);
  });

  test('only claims the gesture for two or more fingers', async () => {
    const root = await renderApp();
    const area = getGestureArea(root);

    expect(area.props.onStartShouldSetResponder(pinchEvent([0, 0]))).toBe(
      false,
    );
    expect(
      area.props.onStartShouldSetResponder(pinchEvent([0, 0], [100, 0])),
    ).toBe(true);
    expect(
      area.props.onMoveShouldSetResponder(pinchEvent([0, 0], [100, 0])),
    ).toBe(true);
  });

  test('pinching scales the zoom relative to where the pinch started', async () => {
    const root = await renderApp();

    await pinch(
      root,
      pinchEvent([100, 300], [200, 300]),
      pinchEvent([75, 300], [225, 300]),
    );
    expect(getCameraZoom(root)).toBe(1.5);
    expect(getZoomLabel(root)).toBe('1.5x');

    await pinch(root, pinchEvent([0, 300], [300, 300]));
    expect(getCameraZoom(root)).toBe(3);
  });

  test('measures the pinch from where the gesture was granted', async () => {
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      getGestureArea(root).props.onResponderGrant(
        pinchEvent([100, 300], [200, 300]),
      );
    });
    await pinch(root, pinchEvent([50, 300], [250, 300]));

    expect(getCameraZoom(root)).toBe(2);
  });

  test('pinching clamps to the device zoom range', async () => {
    const root = await renderApp();

    await pinch(
      root,
      pinchEvent([190, 300], [200, 300]),
      pinchEvent([0, 300], [400, 300]),
    );
    expect(getCameraZoom(root)).toBe(8);

    await pinch(root, pinchEvent([199, 300], [200, 300]));
    expect(getCameraZoom(root)).toBe(1);
  });

  test('a new pinch continues from the current zoom', async () => {
    const root = await renderApp();

    await pinch(
      root,
      pinchEvent([100, 300], [200, 300]),
      pinchEvent([50, 300], [250, 300]),
    );
    expect(getCameraZoom(root)).toBe(2);

    await ReactTestRenderer.act(async () => {
      getGestureArea(root).props.onResponderRelease();
    });
    await pinch(
      root,
      pinchEvent([100, 300], [200, 300]),
      pinchEvent([50, 300], [250, 300]),
    );
    expect(getCameraZoom(root)).toBe(4);
  });

  test('lifting a finger mid-pinch does not make the zoom jump', async () => {
    const root = await renderApp();

    await pinch(
      root,
      pinchEvent([100, 300], [200, 300]),
      pinchEvent([50, 300], [250, 300]),
      pinchEvent([50, 300]),
      pinchEvent([50, 300], [350, 300]),
    );
    expect(getCameraZoom(root)).toBe(2);

    await pinch(root, pinchEvent([50, 300], [200, 300]));
    expect(getCameraZoom(root)).toBe(1);
  });
});

describe('zoom alongside the other camera features', () => {
  test('recognition still works and its result shows with the zoom controls', async () => {
    mockTakePhoto.mockResolvedValue({path: '/tmp/photo.jpg'});
    mockReadFile.mockResolvedValue('BASE64');
    mockCreateCompletion.mockResolvedValue({
      choices: [{message: {content: '一张桌面的照片'}}],
    });
    const root = await renderApp();
    await ReactTestRenderer.act(async () => {
      findPreset(root, '2x').props.onPress();
    });

    await ReactTestRenderer.act(async () => {
      await findButton(root, '识别').props.onPress();
    });

    expect(mockTakePhoto).toHaveBeenCalledWith(
      expect.objectContaining({flash: 'off'}),
    );
    const request = mockCreateCompletion.mock.calls[0][0];
    expect(request.model).toBe('qwen-vl-max');
    expect(request.messages[0].content[1].image_url.url).toBe(
      'data:image/jpeg;base64,BASE64',
    );
    const texts = root.findAllByType(Text).map(text => text.props.children);
    expect(texts.some(t => String(t).includes('一张桌面的照片'))).toBe(true);
    expect(getZoomLabel(root)).toBe('2x');
    expect(getCameraZoom(root)).toBe(2);
  });

  test('the camera still pauses in the background and keeps its zoom', async () => {
    let onAppStateChange!: (state: AppStateStatus) => void;
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, listener) => {
        onAppStateChange = listener as typeof onAppStateChange;
        return {remove: jest.fn()} as never;
      });
    const root = await renderApp();
    await ReactTestRenderer.act(async () => {
      findPreset(root, '5x').props.onPress();
    });
    expect(root.findByType(Camera).props.isActive).toBe(true);

    await ReactTestRenderer.act(async () => {
      onAppStateChange('background');
    });
    expect(root.findByType(Camera).props.isActive).toBe(false);

    await ReactTestRenderer.act(async () => {
      onAppStateChange('active');
    });
    expect(root.findByType(Camera).props.isActive).toBe(true);
    expect(getCameraZoom(root)).toBe(5);
  });
});
