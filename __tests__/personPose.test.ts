/**
 * @format
 */

import {
  classifyPoseFromKeypoints,
  enrichPoseLabels,
  formatPersonResult,
  formatPoseResult,
  parsePersonPoseResult,
} from '../src/personPose';

const standingKeypoints = [
  {name: 'nose', x: 50, y: 12},
  {name: 'left_shoulder', x: 40, y: 28},
  {name: 'right_shoulder', x: 60, y: 28},
  {name: 'left_wrist', x: 34, y: 56},
  {name: 'right_wrist', x: 66, y: 56},
  {name: 'left_hip', x: 44, y: 58},
  {name: 'right_hip', x: 56, y: 58},
  {name: 'left_knee', x: 43, y: 76},
  {name: 'right_knee', x: 57, y: 76},
  {name: 'left_ankle', x: 42, y: 94},
  {name: 'right_ankle', x: 58, y: 94},
];

describe('parsePersonPoseResult', () => {
  test('parses fenced JSON person boxes', () => {
    const raw = `\`\`\`json
{
  "peopleCount": 1,
  "people": [
    {
      "id": 1,
      "box": { "x": 48, "y": 50, "width": 30, "height": 70 },
      "framing": "全身",
      "facing": "正面"
    }
  ],
  "summary": "画面中有1人"
}
\`\`\``;

    const result = parsePersonPoseResult(raw);
    expect(result.peopleCount).toBe(1);
    expect(result.people[0].framing).toBe('全身');
    expect(result.people[0].box).toEqual({
      x: 48,
      y: 50,
      width: 30,
      height: 70,
    });
  });

  test('accepts Chinese keypoint names and clamps coordinates', () => {
    const result = parsePersonPoseResult(
      JSON.stringify({
        peopleCount: 1,
        people: [
          {
            id: 1,
            pose: '站立',
            keypoints: [
              {name: '鼻子', x: -4, y: 12},
              {name: '左肩', x: 40, y: 28},
              {name: '右肩', x: 140, y: 28},
            ],
          },
        ],
        summary: '站立',
      }),
    );

    expect(result.people[0].keypoints).toEqual([
      {name: 'nose', x: 0, y: 12},
      {name: 'left_shoulder', x: 40, y: 28},
      {name: 'right_shoulder', x: 100, y: 28},
    ]);
  });

  test('falls back to keywords when the model returns plain text', () => {
    const result = parsePersonPoseResult('画面中有一位半身人像，侧身站立');
    expect(result.peopleCount).toBe(1);
    expect(result.people[0].framing).toBe('半身');
    expect(result.people[0].pose).toBe('侧身');
  });

  test('treats empty scenes as no people', () => {
    const result = parsePersonPoseResult('这是一张桌面，画面中没有人');
    expect(result.peopleCount).toBe(0);
    expect(result.people).toEqual([]);
  });
});

describe('pose helpers', () => {
  test('classifies a standing pose from keypoints', () => {
    expect(classifyPoseFromKeypoints(standingKeypoints)).toBe('站立');
  });

  test('classifies a raised arm', () => {
    expect(
      classifyPoseFromKeypoints([
        ...standingKeypoints.filter(point => point.name !== 'right_wrist'),
        {name: 'right_wrist', x: 70, y: 10},
      ]),
    ).toBe('举手');
  });

  test('fills missing pose labels from keypoints', () => {
    const enriched = enrichPoseLabels({
      peopleCount: 1,
      people: [{id: 1, keypoints: standingKeypoints}],
      summary: '',
      raw: '',
    });
    expect(enriched.people[0].pose).toBe('站立');
  });

  test('formats person and pose summaries', () => {
    const result = parsePersonPoseResult(
      JSON.stringify({
        peopleCount: 1,
        people: [
          {
            id: 1,
            box: {x: 50, y: 50, width: 30, height: 70},
            framing: '全身',
            facing: '正面',
            pose: '站立',
            poseDetail: '双手自然下垂',
            keypoints: standingKeypoints,
          },
        ],
        summary: '适合拍全身人像',
      }),
    );

    expect(formatPersonResult(result)).toContain('检测到 1 人');
    expect(formatPoseResult(result)).toContain('站立');
    expect(formatPoseResult(result)).toContain('关节点');
  });
});
