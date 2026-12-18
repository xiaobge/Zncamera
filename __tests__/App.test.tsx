/**
 * @format
 */

import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('react-native-vision-camera');

import App from '../App';

type VisionCameraMock = {
  __mocks: {
    mockFocus: jest.Mock;
    mockDevice: {
      supportsFocus: boolean;
      [key: string]: unknown;
    };
  };
  useCameraDevice: jest.Mock;
};

const {
  __mocks,
  useCameraDevice: mockedUseCameraDevice,
} = jest.requireMock('react-native-vision-camera') as VisionCameraMock;

async function renderApp() {
  let tree!: ReactTestRenderer.ReactTestRenderer;

  await act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });

  await act(async () => {
    await Promise.resolve();
  });

  return tree;
}

function tapPreview(
  tree: ReactTestRenderer.ReactTestRenderer,
  x: number,
  y: number,
) {
  const camera = tree.root.findByProps({ testID: 'camera-preview' });

  camera.props.onTouchStart({
    nativeEvent: {
      touches: [{ locationX: x, locationY: y }],
    },
  });
  camera.props.onTouchEnd({
    nativeEvent: {
      touches: [],
      changedTouches: [{ locationX: x, locationY: y }],
    },
  });
}

describe('App autofocus', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockedUseCameraDevice.mockReturnValue(__mocks.mockDevice);
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  test('renders camera with autofocus hint when focus is supported', async () => {
    const tree = await renderApp();

    const texts = tree.root.findAllByType(Text).map(node => node.props.children);
    expect(texts).toContain('连续自动对焦 · 点按画面对焦');
    expect(texts).toContain('拍照');
    expect(texts).toContain('开始录制');

    act(() => {
      tree.unmount();
    });
  });

  test('tapping preview triggers camera focus at tap point', async () => {
    const tree = await renderApp();

    await act(async () => {
      tapPreview(tree, 120, 240);
      await Promise.resolve();
    });

    expect(__mocks.mockFocus).toHaveBeenCalledWith({ x: 120, y: 240 });

    act(() => {
      jest.advanceTimersByTime(1500);
      tree.unmount();
    });
  });

  test('pinch or drag does not trigger focus', async () => {
    const tree = await renderApp();
    const camera = tree.root.findByProps({ testID: 'camera-preview' });

    await act(async () => {
      camera.props.onTouchStart({
        nativeEvent: {
          touches: [{ locationX: 100, locationY: 100 }],
        },
      });
      camera.props.onTouchMove({
        nativeEvent: {
          touches: [
            { locationX: 100, locationY: 100 },
            { locationX: 180, locationY: 180 },
          ],
        },
      });
      camera.props.onTouchEnd({
        nativeEvent: {
          touches: [],
          changedTouches: [{ locationX: 100, locationY: 100 }],
        },
      });
      await Promise.resolve();
    });

    expect(__mocks.mockFocus).not.toHaveBeenCalled();

    act(() => {
      tree.unmount();
    });
  });

  test('hides autofocus UI when device does not support focus', async () => {
    mockedUseCameraDevice.mockReturnValue({
      ...__mocks.mockDevice,
      supportsFocus: false,
    });

    const tree = await renderApp();
    const camera = tree.root.findByProps({ testID: 'camera-preview' });

    const texts = tree.root.findAllByType(Text).map(node => node.props.children);
    expect(texts).not.toContain('连续自动对焦 · 点按画面对焦');
    expect(camera.props.onTouchEnd).toBeUndefined();

    act(() => {
      tree.unmount();
    });
  });
});
