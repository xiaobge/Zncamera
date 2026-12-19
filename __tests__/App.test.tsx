/**
 * @format
 */

import React from 'react';
import {AppState, Image, Text} from 'react-native';
import type {AppStateStatus} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import Svg from 'react-native-svg';
import {Camera} from 'react-native-vision-camera';
import App from '../App';
import {CompositionGuide} from '../CompositionGuide';
import {ImageOverlay} from '../ImageOverlay';

let mockDevice: {
  minZoom: number;
  maxZoom: number;
  neutralZoom: number;
  supportsFocus?: boolean;
};
const mockTakePhoto = jest.fn();
const mockFocus = jest.fn();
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
    focus = (...args: unknown[]) => mockFocus(...args);
    render() {
      return mockReact.createElement('CameraView', this.props);
    }
  }
  return {
    Camera: MockCamera,
    useCameraDevice: () => mockDevice,
    useCameraFormat: () => undefined,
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

function getGuide(root: ReactTestRenderer.ReactTestInstance) {
  return root.findByType(CompositionGuide).props;
}

async function pressToggle(
  root: ReactTestRenderer.ReactTestInstance,
  key: string,
) {
  await ReactTestRenderer.act(async () => {
    root.findAllByProps({testID: `guide-toggle-${key}`})[0].props.onPress();
  });
}

function getReferenceImage(root: ReactTestRenderer.ReactTestInstance) {
  return root.findByType(ImageOverlay).findAllByType(Image)[0]?.props.source;
}

const THIRDS = ['thirds-v1', 'thirds-v2', 'thirds-h1', 'thirds-h2'];

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  mockDevice = {minZoom: 1, maxZoom: 8, neutralZoom: 1, supportsFocus: true};
  mockFocus.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.useRealTimers();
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

describe('composition layer', () => {
  test('shows the grid and the human figure by default', async () => {
    const root = await renderApp();

    expect(getGuide(root).lines).toEqual(THIRDS);
    expect(getGuide(root).areas).toEqual([
      {x: 50, y: 50, text: '主体位置', width: 40, height: 60},
    ]);
    expect(getGuide(root).showSpaceLines).toBe(false);
    expect(root.findAllByType(Svg)).toHaveLength(1);
    expect(getReferenceImage(root)).toBeUndefined();
  });

  test('the grid, figure and space-line toggles switch their own layer', async () => {
    const root = await renderApp();

    await pressToggle(root, 'grid');
    expect(getGuide(root).lines).toEqual([]);
    expect(getGuide(root).areas).toHaveLength(1);

    await pressToggle(root, 'figure');
    expect(getGuide(root).areas).toEqual([]);
    expect(root.findAllByType(Svg)).toHaveLength(0);

    await pressToggle(root, 'space-lines');
    expect(getGuide(root).showSpaceLines).toBe(true);

    await pressToggle(root, 'grid');
    expect(getGuide(root).lines).toEqual(THIRDS);
  });

  test('the reference toggle shows a silhouette that changes when tapped', async () => {
    const root = await renderApp();

    await pressToggle(root, 'overlay');
    const first = getReferenceImage(root);
    expect(first).toBeDefined();

    await ReactTestRenderer.act(async () => {
      root
        .findByType(ImageOverlay)
        .findAll(node => typeof node.props.onPress === 'function')[0]
        .props.onPress();
    });
    expect(getReferenceImage(root)).toBeDefined();
    expect(getReferenceImage(root)).not.toEqual(first);

    await pressToggle(root, 'overlay');
    expect(getReferenceImage(root)).toBeUndefined();
  });

  test('zoom still works while the reference silhouette is shown', async () => {
    const root = await renderApp();
    await pressToggle(root, 'overlay');

    await ReactTestRenderer.act(async () => {
      findPreset(root, '2x').props.onPress();
    });
    await pinch(
      root,
      pinchEvent([100, 300], [200, 300]),
      pinchEvent([50, 300], [250, 300]),
    );

    expect(getCameraZoom(root)).toBe(4);
    expect(getReferenceImage(root)).toBeDefined();
  });

  test('a recognition result drives the figure and the suggested lines', async () => {
    mockTakePhoto.mockResolvedValue({path: '/tmp/photo.jpg'});
    mockReadFile.mockResolvedValue('BASE64');
    mockCreateCompletion.mockResolvedValue({
      choices: [
        {
          message: {
            content: '这是一张半身人像，符合三分法，可以尝试黄金分割，主体向左移一点',
          },
        },
      ],
    });
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      await findButton(root, '识别').props.onPress();
    });

    expect(getGuide(root).areas.map((area: {text: string}) => area.text)).toEqual(
      ['半身人像区域', '→ 建议位置'],
    );
    expect(getGuide(root).lines).toEqual([...THIRDS, 'golden']);

    await pressToggle(root, 'grid');
    expect(getGuide(root).lines).toEqual(['golden']);

    await pressToggle(root, 'figure');
    expect(getGuide(root).lines).toEqual([]);
    expect(getGuide(root).areas).toEqual([]);
  });

  test('a result without composition keywords keeps the default figure', async () => {
    mockTakePhoto.mockResolvedValue({path: '/tmp/photo.jpg'});
    mockReadFile.mockResolvedValue('BASE64');
    mockCreateCompletion.mockResolvedValue({
      choices: [{message: {content: '一张桌面的照片'}}],
    });
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      await findButton(root, '识别').props.onPress();
    });

    expect(getGuide(root).lines).toEqual(THIRDS);
    expect(getGuide(root).areas[0].text).toBe('主体位置');
  });
});

describe('person and pose recognition', () => {
  const personJson = JSON.stringify({
    peopleCount: 1,
    people: [
      {
        id: 1,
        box: {x: 50, y: 52, width: 36, height: 78},
        framing: '全身',
        facing: '正面',
      },
    ],
    summary: '画面中有1人，全身入镜',
  });

  const poseJson = JSON.stringify({
    peopleCount: 1,
    people: [
      {
        id: 1,
        box: {x: 50, y: 52, width: 36, height: 78},
        pose: '站立',
        poseDetail: '双手自然下垂',
        keypoints: [
          {name: 'nose', x: 50, y: 14},
          {name: 'left_shoulder', x: 40, y: 28},
          {name: 'right_shoulder', x: 60, y: 28},
          {name: 'left_elbow', x: 34, y: 42},
          {name: 'right_elbow', x: 66, y: 42},
          {name: 'left_wrist', x: 32, y: 56},
          {name: 'right_wrist', x: 68, y: 56},
          {name: 'left_hip', x: 44, y: 58},
          {name: 'right_hip', x: 56, y: 58},
          {name: 'left_knee', x: 43, y: 76},
          {name: 'right_knee', x: 57, y: 76},
          {name: 'left_ankle', x: 42, y: 94},
          {name: 'right_ankle', x: 58, y: 94},
        ],
      },
    ],
    summary: '1人站立',
  });

  test('detects people and draws a person box', async () => {
    mockTakePhoto.mockResolvedValue({path: '/tmp/photo.jpg'});
    mockReadFile.mockResolvedValue('BASE64');
    mockCreateCompletion.mockResolvedValue({
      choices: [{message: {content: personJson}}],
    });
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      await findButton(root, '人物').props.onPress();
    });

    const request = mockCreateCompletion.mock.calls[0][0];
    expect(request.messages[0].content[0].text).toContain('人物');
    expect(root.findAllByProps({testID: 'person-box-1'})).not.toHaveLength(0);
    const texts = root.findAllByType(Text).map(text => text.props.children);
    expect(texts.some(t => String(t).includes('检测到 1 人'))).toBe(true);
    expect(getGuide(root).areas[0].text).toBe('全身人像区域');
  });

  test('detects pose and draws the skeleton', async () => {
    mockTakePhoto.mockResolvedValue({path: '/tmp/photo.jpg'});
    mockReadFile.mockResolvedValue('BASE64');
    mockCreateCompletion.mockResolvedValue({
      choices: [{message: {content: poseJson}}],
    });
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      await findButton(root, '姿势').props.onPress();
    });

    const request = mockCreateCompletion.mock.calls[0][0];
    expect(request.messages[0].content[0].text).toContain('姿势');
    expect(root.findAllByProps({testID: 'pose-skeleton-1'})).not.toHaveLength(0);
    expect(root.findAllByProps({testID: 'pose-label-1'})).not.toHaveLength(0);
    const texts = root.findAllByType(Text).map(text => text.props.children);
    expect(texts.some(t => String(t).includes('站立'))).toBe(true);
  });

  test('person detection still works with zoom and composition overlays', async () => {
    mockTakePhoto.mockResolvedValue({path: '/tmp/photo.jpg'});
    mockReadFile.mockResolvedValue('BASE64');
    mockCreateCompletion.mockResolvedValue({
      choices: [{message: {content: personJson}}],
    });
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      findPreset(root, '2x').props.onPress();
    });
    await ReactTestRenderer.act(async () => {
      await findButton(root, '人物').props.onPress();
    });

    expect(getCameraZoom(root)).toBe(2);
    expect(getGuide(root).lines).toEqual(THIRDS);
    expect(root.findAllByProps({testID: 'person-pose-overlay'})).not.toHaveLength(
      0,
    );
  });
});

describe('autofocus on master', () => {
  function tapPreview(
    root: ReactTestRenderer.ReactTestInstance,
    x: number,
    y: number,
  ) {
    const area = getGestureArea(root);
    area.props.onTouchStart({
      nativeEvent: {
        touches: [{locationX: x, locationY: y}],
      },
    });
    area.props.onTouchEnd({
      nativeEvent: {
        touches: [],
        changedTouches: [{locationX: x, locationY: y}],
      },
    });
  }

  test('shows the autofocus hint when focus is supported', async () => {
    const root = await renderApp();
    const hint = root.findAllByProps({testID: 'autofocus-hint'})[0];
    expect(hint.props.children).toBe('连续自动对焦 · 点按画面对焦');
  });

  test('tapping the preview focuses the camera and keeps zoom/composition', async () => {
    jest.useFakeTimers();
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      findPreset(root, '2x').props.onPress();
    });

    await ReactTestRenderer.act(async () => {
      tapPreview(root, 120, 240);
      await Promise.resolve();
    });

    expect(mockFocus).toHaveBeenCalledWith({x: 120, y: 240});
    expect(root.findAllByProps({testID: 'focus-indicator'})).not.toHaveLength(0);
    expect(getCameraZoom(root)).toBe(2);
    expect(getGuide(root).lines).toEqual(THIRDS);

    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(1500);
    });
  });

  test('pinch still zooms and does not trigger focus', async () => {
    const root = await renderApp();

    await ReactTestRenderer.act(async () => {
      getGestureArea(root).props.onTouchStart({
        nativeEvent: {
          touches: [
            {locationX: 100, locationY: 100},
            {locationX: 200, locationY: 100},
          ],
        },
      });
      getGestureArea(root).props.onTouchMove({
        nativeEvent: {
          touches: [
            {locationX: 100, locationY: 100},
            {locationX: 200, locationY: 100},
          ],
        },
      });
      getGestureArea(root).props.onTouchEnd({
        nativeEvent: {
          touches: [],
          changedTouches: [{locationX: 100, locationY: 100}],
        },
      });
      await Promise.resolve();
    });

    expect(mockFocus).not.toHaveBeenCalled();

    await pinch(
      root,
      pinchEvent([100, 300], [200, 300]),
      pinchEvent([50, 300], [250, 300]),
    );
    expect(getCameraZoom(root)).toBe(2);
  });

  test('hides autofocus UI when the device cannot focus', async () => {
    mockDevice = {minZoom: 1, maxZoom: 8, neutralZoom: 1, supportsFocus: false};
    const root = await renderApp();

    expect(root.findAllByProps({testID: 'autofocus-hint'})).toHaveLength(0);
    expect(getGestureArea(root).props.onTouchEnd).toBeUndefined();
  });
});
